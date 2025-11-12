# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Scanna x402** is a production-ready payment facilitator enabling AI agents (Claude Desktop, GPTs) to autonomously pay for paywalled APIs using the x402 payment protocol on Solana. It consists of:

1. **Next.js Facilitator** - Custom x402 payment facilitator with verify/settle endpoints
2. **MCP Server** - Model Context Protocol server enabling Claude Desktop integration
3. **Three-Wallet Architecture** - Required for x402 protocol compliance (facilitator, receiver, MCP client)

## Development Commands

### Setup
```bash
# Install dependencies (includes mcp-server workspace)
pnpm install

# Build MCP server
pnpm --dir mcp-server build

# Interactive wallet setup script
pnpm wallet:setup
# or manually:
solana-keygen new --outfile wallets/facilitator.json --no-bip39-passphrase
solana-keygen new --outfile wallets/receiver.json --no-bip39-passphrase
solana-keygen new --outfile wallets/mcp-client.json --no-bip39-passphrase
```

### Running
```bash
# Start dev server (runs on port 3001 to avoid Surfpool Studio conflict on 3000)
pnpm dev

# Build for production
pnpm build

# Start production server
pnpm start
```

### Testing
```bash
# Test Supabase connection (optional - only if using Supabase)
pnpm test:db

# Manual API testing
curl http://localhost:3001/api/health
curl http://localhost:3001/api/analytics?limit=5
curl http://localhost:3001/api/intent  # Will return 402 Payment Required (intent API with mock data)
curl http://localhost:3001/api/intent-gateway/intent  # Will return 402 Payment Required (Gateway proxy)

# Check wallet balances
spl-token balance 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner $(solana-keygen pubkey wallets/mcp-client.json) \
  --url https://api.devnet.solana.com
```

### MCP Server
```bash
# Build MCP server after changes
pnpm --dir mcp-server build

# The MCP server is run by Claude Desktop, not directly
# Configuration: ~/Library/Application Support/Claude/claude_desktop_config.json
```

## Architecture Overview

### Three-Wallet System (CRITICAL)

The x402 protocol requires: **Fee payer address MUST NOT appear in instruction accounts**

1. **Facilitator Wallet** (`wallets/facilitator.json`)
   - Role: Transaction fee payer (pays SOL gas fees)
   - Used by: Next.js facilitator (verify/settle endpoints)
   - Funded with: SOL only
   - Config: `WALLET_PATH` env var

2. **Receiver Wallet** (`wallets/receiver.json`)
   - Role: USDC payment recipient
   - Used by: Next.js facilitator (payment destination)
   - Funded with: Receives USDC from payments
   - Config: `NEXT_PUBLIC_RECEIVER_ADDRESS` env var

3. **MCP Client Wallet** (`wallets/mcp-client.json`)
   - Role: AI agent's payment wallet (USDC sender)
   - Used by: MCP server via x402-fetch
   - Funded with: SOL (for fees) + USDC (for payments)
   - Config: Claude Desktop `claude_desktop_config.json` → `WALLET_PATH`

**Why three wallets?** If MCP client = facilitator, the address appears in both fee payer field AND instruction accounts, violating x402 protocol and causing validation errors.

### Payment Flow

```
User asks Claude Desktop for consumer intent insights
  ↓
MCP Server invokes get_intent tool
  ↓
x402-fetch wraps fetch() with payment handling
  ↓
GET /api/intent → 402 Payment Required ($0.05 USDC)
  ↓
GET /api/supported → Returns facilitator capabilities
  ↓
Create partially-signed transaction (MCP client signs USDC transfer)
  ↓
POST /api/verify → Simulate transaction (NO blockchain submission)
  ↓
POST /api/settle → Facilitator signs + submits to Solana
  ↓
Transaction confirmed on-chain
  ↓
Intent insights data returned with X-PAYMENT-RESPONSE header
  ↓
Claude shows intent analysis + payment receipt to user
```

### Network Configuration

**Canonical Solana identifiers** are used for consistency:
- `solana-devnet` - Devnet (recommended for development)
- `solana-mainnet-beta` - Mainnet (production)

**x402 format mapping** (internal conversion only):
- `solana-devnet` → `solana-devnet` (same)
- `solana-mainnet-beta` → `solana` (x402 expects "solana" not "solana-mainnet-beta")

**Network mapping happens at boundaries:**
- `middleware.ts:18-26` - Converts canonical → x402 for paymentMiddleware
- `mcp-server/src/index.ts:33-41` - Converts canonical → x402 for createSigner
- `lib/network-config.ts` - Uses canonical identifiers throughout

**SURFPOOL_MODE (server-side only):**
- When `true`: Server uses `http://127.0.0.1:8899` for RPC
- When `false`: Uses public Solana RPC
- Browser always uses public RPC (x402-next v0.7.1 hardcodes public endpoints)

### Key Files

**Core Payment Logic:**
- `app/api/supported/route.ts` - Returns payment schemes facilitator accepts
- `app/api/verify/route.ts` - Simulates transactions (verify phase, NO blockchain submission)
- `app/api/settle/route.ts` - Signs and submits to Solana (settlement phase)
- `lib/x402-signer.ts` - Creates @solana/signers KeyPairSigner for x402 compatibility
- `lib/payment-store.ts` - Payment persistence (filesystem or Supabase)

**Configuration:**
- `middleware.ts` - x402-next middleware config (defines paid routes and prices)
- `lib/network-config.ts` - Network selection and RPC URL resolution
- `.env.local` - Environment config (see `.env.example` for template)

**MCP Integration:**
- `mcp-server/src/index.ts` - MCP server with x402-fetch payment wrapper
- `mcp-server/package.json` - Separate workspace with MCP dependencies

**Protected APIs:**
- `app/api/intent/route.ts` - Scanna Consumer Intent API ($0.05 USDC, mock data with smart fallback)
- `app/api/intent-gateway/[...path]/route.ts` - Scanna Intent Gateway proxy ($0.03 USDC, routes to external Gateway)
- `app/api/analytics/route.ts` - Free analytics API

## Critical Implementation Details

### Signer Compatibility

**DO NOT** use `@solana/web3.js` v1.x `Keypair` directly with x402. x402 requires `TransactionPartialSigner` interface from `@solana/signers`.

**Correct approach:**
```typescript
import { createKeyPairSignerFromBytes } from '@solana/signers';
import { Keypair } from '@solana/web3.js';

const keypair = Keypair.fromSecretKey(secretKeyBytes);
const signer = await createKeyPairSignerFromBytes(keypair.secretKey);
// signer now implements TransactionPartialSigner interface
```

See `lib/x402-signer.ts` for reference implementation.

### x402 Protocol Functions

**Always use x402 package functions** for verify/settle:
```typescript
import { exact } from 'x402/schemes';

// Verify (simulate, NO blockchain submission)
const verifyResult = await exact.svm.verify({
  signer,
  paymentPayload,
  paymentRequirements,
});

// Settle (sign and submit to blockchain)
const settleResult = await exact.svm.settle({
  signer,
  paymentPayload,
  paymentRequirements,
});
```

**Never implement custom transaction parsing/signing** - x402 handles all protocol compliance.

### Payment Persistence

The codebase supports dual storage backends (auto-detected):

**Filesystem (default - local dev):**
- Storage: `data/payments.json`
- Auto-detected: When `SUPABASE_URL` is NOT set
- Auto-saves: On process exit
- Suitable for: Local development, demos, testing

**Supabase (production):**
- Storage: PostgreSQL via Supabase
- Auto-detected: When `SUPABASE_URL` is set
- Schema: `supabase/migrations/`
- Suitable for: Vercel deployments, production

**Usage (same API for both):**
```typescript
import { paymentStore } from '@/lib/payment-store';

await paymentStore.add(payment);
await paymentStore.get(id);
await paymentStore.update(id, { status: 'settled' });
await paymentStore.getStats();
```

### Network Identifier Conversion

**Internal:** Always use canonical Solana identifiers (`solana-devnet`, `solana-mainnet-beta`)

**At boundaries:** Convert to x402 format only when:
1. Calling `paymentMiddleware()` in middleware.ts
2. Calling `createSigner()` in MCP server
3. Calling x402 package functions

**Helper function pattern:**
```typescript
function toX402Network(canonical: string): 'solana' | 'solana-devnet' {
  return canonical === 'solana-mainnet-beta' ? 'solana' : 'solana-devnet';
}
```

## Common Development Tasks

### Adding a New Paid API Endpoint

1. Create API route in `app/api/your-endpoint/route.ts`:
```typescript
export async function GET(request: Request) {
  return Response.json({ data: 'Your response' });
}
```

2. Add route to middleware.ts:
```typescript
const x402PaymentMiddleware = paymentMiddleware(
  address,
  {
    '/api/your-endpoint': {
      price: '$0.05',
      config: { description: 'Your API description' },
      network,
    },
    // ... existing routes
  },
  // ... rest of config
);
```

3. Test with MCP server or browser paywall

### Adding a New MCP Tool

1. Add tool definition in `mcp-server/src/index.ts` ListToolsRequestSchema handler:
```typescript
{
  name: 'your_tool',
  description: 'Tool description (mention if paid/free)',
  inputSchema: {
    type: 'object',
    properties: {
      param: { type: 'string', description: 'Parameter description' },
    },
    required: ['param'],
  },
}
```

2. Add tool handler in CallToolRequestSchema:
```typescript
case 'your_tool': {
  const url = `${SCANNA_BASE_URL}/api/your-endpoint`;
  const response = await fetchWithPayment(url, { method: 'GET', headers: {} });
  // ... handle response
}
```

3. Rebuild MCP server:
```bash
pnpm --dir mcp-server build
```

4. Restart Claude Desktop to load new tool

### Switching Networks

1. Update `.env.local`:
```bash
# For devnet
NEXT_PUBLIC_NETWORK=solana-devnet

# For mainnet
NEXT_PUBLIC_NETWORK=solana-mainnet-beta
SOLANA_RPC_URL=https://your-paid-rpc.com  # Recommended for mainnet
```

2. Fund wallets on new network:
```bash
# Devnet: Use faucets
solana airdrop 5 $(solana-keygen pubkey wallets/facilitator.json) --url devnet
# USDC: https://faucet.circle.com/ (select "Solana Devnet")

# Mainnet: Transfer real SOL/USDC
```

3. Create token accounts if needed:
```bash
# USDC token mint varies by network (auto-selected in lib/network-config.ts)
# Devnet: 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU
# Mainnet: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v

spl-token create-account <MINT_ADDRESS> \
  --owner wallets/receiver.json \
  --url <NETWORK_URL>
```

4. Update MCP server config in Claude Desktop's `claude_desktop_config.json`:
```json
{
  "env": {
    "NEXT_PUBLIC_NETWORK": "solana-mainnet-beta",
    "SOLANA_RPC_URL": "https://api.mainnet-beta.solana.com"
  }
}
```

### Debugging Payment Failures

1. **Check facilitator logs** (dev server terminal):
   - Look for verification/settlement errors
   - Check wallet balance warnings
   - Verify RPC connection status

2. **Check MCP server logs** (Claude Desktop → View → Developer → Toggle Developer Tools → Console):
   - Payment attempt messages
   - x402-fetch errors
   - Wallet loading issues

3. **Verify wallet balances**:
```bash
# Facilitator SOL (for gas)
solana balance $(solana-keygen pubkey wallets/facilitator.json) --url <NETWORK>

# MCP client USDC (for payments)
spl-token balance <USDC_MINT> --owner $(solana-keygen pubkey wallets/mcp-client.json) --url <NETWORK>

# MCP client SOL (for fees)
solana balance $(solana-keygen pubkey wallets/mcp-client.json) --url <NETWORK>
```

4. **Common errors:**
   - `invalid_exact_svm_payload_transaction_fee_payer_included_in_instruction_accounts` → Using same wallet for facilitator and MCP client (violates three-wallet requirement)
   - `insufficient funds` → Fund MCP client with USDC and/or SOL
   - `Transaction simulation failed` → Check receiver has token account for USDC mint
   - `403 rate limit` → Switch to paid RPC or reduce request frequency

### Testing End-to-End Payment Flow

1. **Start facilitator**:
```bash
pnpm dev
```

2. **Verify facilitator health**:
```bash
curl http://localhost:3001/api/health
curl http://localhost:3001/api/supported
```

3. **Configure Claude Desktop** with MCP server (see QUICKSTART.md for setup instructions)

4. **Ask Claude**: "Get consumer intent insights for wallet 7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU"

5. **Verify payment**:
   - Check Claude's response for payment receipt and intent analysis
   - Verify transaction on Solana Explorer
   - Check analytics: `curl http://localhost:3001/api/analytics?limit=1`
   - Verify balance changes (see wallet balance commands above)

## Important Constraints

### Security
- **Never commit wallet files** - They are `.gitignored` automatically
- **Never commit `.env.local`** - Contains sensitive paths and keys
- **Use `.env.example` as template** - Safe to commit, has placeholders
- **Rotate facilitator wallet keys** - If exposed or for production deployments
- **Use minimal SOL in facilitator** - Only what's needed for gas fees

### Edge Runtime Limitations
- Middleware runs in Edge Runtime (cannot use `fs`, `crypto`, etc.)
- Wallet loading and signing only in API routes (Node.js runtime)
- Validation at startup via `lib/startup-checks.ts` (runs in API routes)

### x402 Protocol Requirements
- Fee payer MUST NOT appear in instruction accounts (hence three wallets)
- Use canonical signer interface (`@solana/signers`)
- Always verify before settle (two-phase flow)
- Never bypass x402 package functions (handles protocol compliance)

### Network Compatibility
- x402-next v0.7.1 browser paywall hardcodes public RPC endpoints
- Browser cannot connect to localhost:8899 (Surfpool) due to CORS
- Use devnet for development, mainnet for production
- SURFPOOL_MODE only affects server-side RPC (not browser)

## References

- **Setup Guides**: README.md, QUICKSTART.md
- **Architecture**: ARCHITECTURE.md, docs/WALLET_ROLES.md
- **Integration Details**: SPONSORS.md, docs/SCANNA_INTEGRATION.md
- **External**: [x402 Spec](https://github.com/x402protocol/x402), [MCP Spec](https://modelcontextprotocol.io)
