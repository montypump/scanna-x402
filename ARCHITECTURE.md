# System Architecture

This document provides a comprehensive overview of how the x402 Payment Facilitator works, including the payment flow, signer implementation, and key design decisions.

---

## Table of Contents

1. [Overview](#overview)
2. [x402 Protocol](#x402-protocol)
3. [Payment Flow](#payment-flow)
4. [Signer Implementation](#signer-implementation)
5. [Directory Structure](#directory-structure)
6. [Network Configuration](#network-configuration)
7. [Key Design Decisions](#key-design-decisions)
8. [Security Considerations](#security-considerations)

---

## Overview

The x402 Payment Facilitator is a Next.js application that enables HTTP 402 "Payment Required" responses using the x402 protocol on Solana. It acts as an intermediary that:

1. **Verifies** payments by simulating transactions
2. **Settles** payments by signing and submitting to the blockchain
3. **Protects resources** behind payment walls
4. **Tracks analytics** for payment history

This implementation supports the Solana blockchain with USDC/CASH tokens on devnet and mainnet.

---

## x402 Protocol

### What is x402?

x402 is a protocol that extends HTTP 402 "Payment Required" to enable micropayments for digital resources. It defines:

- **Payment schemes** (exact, range, variable)
- **Payment requirements** (amount, asset, recipient)
- **Verification flow** (simulate → settle)
- **Settlement flow** (sign → submit → confirm)

### Protocol Flow

```
┌─────────────┐
│   Client    │  1. Request protected resource
│  (Browser)  │────────────────────────────────┐
└─────────────┘                                │
                                               ▼
                                    ┌──────────────────┐
                                    │  Next.js Server  │
                                    │  (Middleware)    │
                                    └────────┬─────────┘
                                             │ 2. Check if payment required
                                             ▼
                                    ┌──────────────────┐
                                    │ x402 Middleware  │
                                    │ (x402-next)      │
                                    └────────┬─────────┘
                                             │
                     ┌───────────────────────┴───────────────────────┐
                     │ 3. GET /api/supported                         │
                     │    Returns payment schemes facilitator accepts │
                     └───────────────────────┬───────────────────────┘
                                             │
                     ┌───────────────────────▼───────────────────────┐
                     │ 4. Return 402 Payment Required                │
                     │    With payment requirements                  │
                     └───────────────────────┬───────────────────────┘
                                             │
┌─────────────┐                              │
│   Client    │◄─────────────────────────────┘
│  (Browser)  │  5. Show payment widget
└──────┬──────┘
       │ 6. User approves payment in wallet
       │    (Signs transaction with their key)
       │
       │ 7. Submit partially-signed transaction
       ▼
┌──────────────────┐
│ POST /api/verify │  8. Simulate transaction (NO blockchain submission)
│                  │     Check if transaction would succeed
│  Facilitator API │     Validate amounts, recipient, etc.
└────────┬─────────┘
         │
         │ 9. Return { isValid: true/false }
         ▼
┌─────────────┐
│   Client    │  10. If valid, proceed to settlement
│  (Browser)  │──────────────────────────────┐
└─────────────┘                              │
                                             ▼
                                  ┌──────────────────┐
                                  │ POST /api/settle │  11. Sign with facilitator key
                                  │                  │      Submit to blockchain
                                  │  Facilitator API │      Wait for confirmation
                                  └────────┬─────────┘
                                           │
                                           │ 12. Return { txHash, networkId }
                                           ▼
                                  ┌──────────────────┐
                                  │   Blockchain     │  13. Transaction confirmed
                                  │   (Solana)       │      Payment settled on-chain
                                  └────────┬─────────┘
                                           │
┌─────────────┐                            │
│   Client    │◄───────────────────────────┘
│  (Browser)  │  14. Access granted
│             │      Return protected resource
└─────────────┘
```

---

## Payment Flow

### Phase 1: Discovery (`/api/supported`)

The client asks the facilitator which payment schemes it supports:

**Request:**
```
GET /api/supported
```

**Response:**
```json
{
  "kinds": [{
    "scheme": "exact",
    "network": "solana-devnet",
    "extra": {
      "feePayer": "3a3n1Xhd5eHPd7bRkjrWj3BAfZNVBghH9NHsGtnXUvfs"
    }
  }]
}
```

**Implementation:** `app/api/supported/route.ts`

### Phase 2: Verification (`/api/verify`)

The facilitator **simulates** the partially-signed transaction to ensure it's valid:

**Request:**
```json
{
  "x402Version": 1,
  "paymentPayload": {
    "scheme": "exact",
    "network": "solana-devnet",
    "payload": {
      "transaction": "BASE64_ENCODED_PARTIAL_TX"
    }
  },
  "paymentRequirements": {
    "maxAmountRequired": 10000,
    "asset": "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
    "payTo": "3a3n1Xhd5eHPd7bRkjrWj3BAfZNVBghH9NHsGtnXUvfs"
  }
}
```

**What happens:**
1. Load facilitator signer (using `@solana/signers`)
2. Call `exact.svm.verify()` from x402 package
3. x402 **simulates** the transaction (does NOT submit to blockchain)
4. Validates:
   - Transaction is well-formed
   - User has signed it
   - Amounts match requirements
   - Recipient is correct
5. Store payment as "verified" (not settled yet)

**Response:**
```json
{
  "isValid": true,
  "invalidReason": null,
  "verificationDetails": {
    "amount": 10000,
    "sender": "CvfeDM1oREcd3hq6JnojkAk6Fq29XWkaKctUzKb4BrJj",
    "recipient": "3a3n1Xhd5eHPd7bRkjrWj3BAfZNVBghH9NHsGtnXUvfs",
    "timestamp": "2025-01-09T..."
  }
}
```

**Implementation:** `app/api/verify/route.ts`

**Key Point:** Verification does NOT submit the transaction to the blockchain. It's a simulation to check validity.

### Phase 3: Settlement (`/api/settle`)

The facilitator **signs and submits** the transaction to the blockchain:

**Request:** (Same format as `/verify`)

**What happens:**
1. Load facilitator signer
2. Call `exact.svm.settle()` from x402 package
3. x402:
   - Adds facilitator signature to the partially-signed transaction
   - Submits to Solana RPC
   - Waits for confirmation
4. Update payment from "verified" to "settled" with real tx hash
5. Return transaction signature

**Response:**
```json
{
  "success": true,
  "error": null,
  "txHash": "5J7zK...",
  "networkId": "solana-devnet",
  "settlementDetails": {
    "confirmedAt": "2025-01-09T...",
    "payer": "CvfeDM1oREcd3hq6JnojkAk6Fq29XWkaKctUzKb4BrJj"
  }
}
```

**Implementation:** `app/api/settle/route.ts`

**Key Point:** Settlement DOES submit the transaction to the blockchain and waits for confirmation.

---

## Agent Payment Flow (MCP Integration)

### Overview

The MCP (Model Context Protocol) server enables AI agents like Claude Desktop to autonomously pay for API access using the x402 protocol on Solana. This creates a fully automated payment flow where the agent handles payments without user intervention.

### Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    AI Agent Payment Flow                     │
└─────────────────────────────────────────────────────────────┘

Claude Desktop (AI Agent)
         ↓
    [User asks for wallet intent analysis]
         ↓
   MCP Server
   (scanna-x402)
         ↓
  [MCP Client Wallet]  ← Signs USDC payment
         ↓
   x402-fetch wrapper
   (wrapFetchWithPayment)
         ↓
GET /api/intent?walletAddress=DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK
         ↓
   ┌──────────────────┐
   │ Scanna facilitator │ ← Returns 402 Payment Required
   │  (localhost:3001)  │
   └────────┬───────────┘
            │
  ┌─────────┴─────────┐
  │ x402 Payment Flow │
  └─────────┬─────────┘
            │
   1. /api/supported  (get payment schemes)
   2. /api/verify     (simulate transaction)
   3. /api/settle     (submit to blockchain)
            ↓
   [Facilitator Wallet] ← Pays SOL for gas
            ↓
   Solana Network
   (devnet/mainnet)
            ↓
   [Receiver Wallet] ← Receives USDC payment
            ↓
   Transaction Confirmed
            ↓
   MCP Server
         ↓
   Intent Analysis Data Returned
         ↓
   Claude Desktop
         ↓
   User sees intent analysis + payment receipt
```

### Three-Wallet Architecture

**Critical Requirement**: The x402 protocol requires that the **fee payer address MUST NOT appear in any instruction accounts**. This necessitates three separate wallets:

**1. MCP Client Wallet** (`wallets/mcp-client.json`)
- **Role**: AI agent's payment wallet (USDC sender)
- **Signs**: USDC transfer instructions
- **Holds**: USDC for payments + SOL for transaction fees
- **Used by**: MCP server via x402-fetch
- **Configuration**: `claude_desktop_config.json` → `WALLET_PATH`

**2. Facilitator Wallet** (`wallets/facilitator.json`)
- **Role**: Transaction fee payer (facilitator role)
- **Signs**: Transaction metadata (NOT USDC transfers)
- **Holds**: SOL for Solana network fees
- **Used by**: Scanna facilitator middleware
- **Configuration**: `.env.local` → `NEXT_PUBLIC_FACILITATOR_WALLET_PATH`

**3. Receiver Wallet** (`wallets/receiver.json`)
- **Role**: USDC payment recipient
- **Receives**: Circle USDC from MCP client
- **Holds**: Accumulated USDC payments
- **Used by**: Scanna facilitator middleware
- **Configuration**: `.env.local` → `NEXT_PUBLIC_RECEIVER_ADDRESS`

**Why Three Wallets?**

If MCP client and facilitator were the same wallet, the address would appear in:
- Transaction fee payer field (facilitator role)
- SPL Token Transfer instruction accounts (payment sender role)

This causes x402 validation to fail with:
```
invalid_exact_svm_payload_transaction_fee_payer_included_in_instruction_accounts
```

**Solution**: Separate wallets ensure the facilitator (fee payer) never appears in instruction accounts.

See [**docs/WALLET_ROLES.md**](docs/WALLET_ROLES.md) for detailed wallet setup and funding instructions.

### Payment Sequence

**Step 1: Agent Request**
```
User: "Get wallet intent analysis for DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK"
Claude Desktop: Invokes get_intent MCP tool
MCP Server: Calls wrapFetchWithPayment(url)
```

**Step 2: Payment Discovery**
```
x402-fetch: GET /api/intent?walletAddress=DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK
Scanna Middleware: Returns 402 Payment Required
x402-fetch: GET /api/supported
Facilitator: Returns { scheme: "exact", network: "solana-devnet", feePayer: "..." }
```

**Step 3: Transaction Creation**
```
x402-fetch: Creates partially-signed transaction
  - From: MCP Client Wallet (USDC)
  - To: Receiver Wallet (USDC)
  - Amount: 0.01 USDC (10000 microUSDC)
  - Fee Payer: Facilitator Wallet (SOL)

MCP Client Wallet: Signs USDC transfer instruction
```

**Step 4: Verification**
```
x402-fetch: POST /api/verify
  - Payload: Partially-signed transaction
  - Requirements: { amount: 10000, asset: "USDC", payTo: "receiver" }

Facilitator:
  1. Load facilitator signer
  2. Call exact.svm.verify()
  3. Simulate transaction (NO blockchain submission)
  4. Validate amounts, recipient, signatures
  5. Return { isValid: true }
```

**Step 5: Settlement**
```
x402-fetch: POST /api/settle
  - Payload: Same partially-signed transaction

Facilitator:
  1. Load facilitator signer
  2. Call exact.svm.settle()
  3. Add facilitator signature
  4. Submit to Solana RPC
  5. Wait for confirmation
  6. Return { txHash: "5Rpqx1...", success: true }
```

**Step 6: Response**
```
Facilitator: Returns intent analysis data with X-PAYMENT-RESPONSE header
x402-fetch: Decodes payment receipt from header
MCP Server: Returns to Claude Desktop:
{
  "intentAnalysis": { "walletAddress": "DYw8j...", "persona": { "type": "defi_power_user", "confidence": 87 }, ... },
  "payment": { "transaction": "5Rpqx1...", "network": "solana-devnet", ... }
}
```

**Step 7: User Response**
```
Claude Desktop: Displays intent analysis information to user
  - Wallet persona, behavior patterns, transaction trends
  - Payment receipt (transaction hash, network, amount)
  - Link to Solana Explorer for verification
```

### Transaction Structure

The final Solana transaction contains:

```
Transaction:
  - Fee Payer: Facilitator Wallet (address: ABC...123)
  - Recent Blockhash: Latest from Solana RPC
  - Instructions:
    1. SPL Token Transfer
       - Program: TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA
       - From: MCP Client ATA (USDC)
       - To: Receiver ATA (USDC)
       - Amount: 10000 microUSDC (0.01 USDC)
       - Authority: MCP Client Wallet (signs this)
  - Signatures:
    1. MCP Client Wallet (signs USDC transfer)
    2. Facilitator Wallet (signs as fee payer)
```

**Key Point**: Facilitator wallet address appears ONLY as fee payer, NOT in any instruction accounts. This ensures x402 protocol compliance.

### Integration with x402-fetch

The MCP server uses `x402-fetch` to wrap the standard `fetch()` function with automatic payment handling:

**Implementation (`mcp-server/src/index.ts:98-104`):**
```typescript
import { wrapFetchWithPayment, createSigner } from 'x402-fetch';

// Create signer from MCP client wallet
const signer = await createSigner(SOLANA_NETWORK, privateKeyBase58);

// Wrap fetch with payment capabilities
const fetchWithPayment = wrapFetchWithPayment(
  fetch,
  signer,
  MAX_PAYMENT_PER_REQUEST,  // 0.1 USDC default
  undefined,
  { svmConfig: { rpcUrl: SOLANA_RPC_URL } }
);

// Use for paid API calls
const response = await fetchWithPayment(url, { method: 'GET', headers: {} });
```

**What x402-fetch Does Automatically:**
1. Detects 402 Payment Required responses
2. Fetches payment schemes from `/api/supported`
3. Creates partially-signed transaction using MCP client wallet
4. Calls `/api/verify` to validate payment
5. Calls `/api/settle` to submit to blockchain
6. Retries original request with payment proof
7. Decodes payment receipt from `X-PAYMENT-RESPONSE` header

**MCP Server Configuration:**

From Claude Desktop config (`claude_desktop_config.json`):
```json
{
  "mcpServers": {
    "scanna-x402": {
      "command": "node",
      "args": ["/path/to/scanna-x402/mcp-server/dist/index.js"],
      "env": {
        "WALLET_PATH": "/path/to/wallets/mcp-client.json",
        "SCANNA_BASE_URL": "http://localhost:3001",
        "NEXT_PUBLIC_NETWORK": "solana-devnet",
        "SOLANA_RPC_URL": "https://api.devnet.solana.com",
        "MAX_PAYMENT": "0.1"
      }
    }
  }
}
```

### Tools Available to Agents

The MCP server exposes two tools to Claude Desktop:

**1. get_intent (Paid API)**
- **Cost**: 0.05 USDC per request
- **Returns**: Intent analysis data + payment receipt
- **Example**: "Get wallet intent analysis for DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK"

**2. get_analytics (Free API)**
- **Cost**: Free (no payment required)
- **Returns**: Payment statistics and recent transaction history
- **Example**: "Show me the payment analytics"

### Evidence Capture

After a successful payment, you can verify:

**1. Transaction on Solana Explorer**
```
https://explorer.solana.com/tx/{TRANSACTION_HASH}?cluster=devnet
```

**2. Wallet Balance Changes**
```bash
# From scanna-x402/ directory

# Check MCP client USDC decreased
spl-token balance 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner $(solana-keygen pubkey wallets/mcp-client.json)

# Check receiver USDC increased
spl-token balance 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner $(solana-keygen pubkey wallets/receiver.json)
```

**3. Analytics API**
```bash
curl http://localhost:3001/api/analytics?limit=5
```

**4. Payment Receipt in Response**
```json
{
  "intentAnalysis": { ... },
  "payment": {
    "transaction": "5Rpqx1UQS...",
    "network": "solana-devnet",
    "payer": "CvfeDM1o...",
    "success": true
  }
}
```

### Further Reading

- **[docs/WALLET_ROLES.md](docs/WALLET_ROLES.md)** - Detailed three-wallet architecture
- **[QUICKSTART.md](QUICKSTART.md)** - Setup and first payment guide

---

## Signer Implementation

### Why @solana/signers?

The signer is critical because x402 requires a specific interface:

```typescript
interface TransactionPartialSigner {
  address: Address;
  signTransactions(
    transactions: readonly Transaction[],
    config?: TransactionPartialSignerConfig
  ): Promise<readonly SignatureDictionary[]>;
}
```

**Why we can't use raw Keypair:**
- `@solana/web3.js` v1.x `Keypair` has different methods
- `Keypair.sign()` is synchronous, x402 expects async
- No `signTransactions()` method (plural)
- Returns `Transaction`, not `SignatureDictionary`

### The Solution

Use `@solana/signers` which provides `createKeyPairSignerFromBytes()`:

**Implementation: `lib/x402-signer.ts`**

```typescript
import { createKeyPairSignerFromBytes } from '@solana/signers';
import type { TransactionSigner } from '@solana/web3.js';

export async function getFacilitatorSigner(): Promise<TransactionSigner> {
  const keypair = loadFacilitatorKeypair();

  // Create proper TransactionPartialSigner using official Solana function
  const signer = await createKeyPairSignerFromBytes(keypair.secretKey);

  return signer;
}
```

**Why this works:**
1. `createKeyPairSignerFromBytes` is the same function x402 uses internally
2. Returns a `KeyPairSigner` that implements `TransactionPartialSigner`
3. Has `signTransactions()` method (plural, takes array)
4. Returns `SignatureDictionary[]` (correct format)
5. 100% compatible with x402's type checks

**Type Guards:**
x402 validates signers using type guards:

```javascript
// From x402 source
function isTransactionPartialSigner(signer) {
  return (
    typeof signer.address === 'string' &&
    typeof signer.signTransactions === 'function'
  );
}
```

Our signer passes this check because `createKeyPairSignerFromBytes` creates the exact type x402 expects.

---

## Directory Structure

```
scanna-x402/
├── app/                          # Next.js App Router
│   ├── api/                      # API endpoints
│   │   ├── analytics/            # Payment analytics
│   │   ├── intent/               # Scanna intent API (paid)
│   │   ├── settle/               # Settlement endpoint
│   │   ├── supported/            # Supported schemes
│   │   ├── verify/               # Verification endpoint
│   │   └── intent-gateway/       # Gateway proxy (paid)
│   ├── dashboard/                # Analytics UI
│   ├── layout.tsx                # Root layout
│   └── page.tsx                  # Home page
│
├── lib/                          # Core utilities
│   ├── payment-store.ts          # Payment persistence
│   ├── startup-checks.ts         # Validation on startup
│   ├── types.ts                  # TypeScript types
│   └── x402-signer.ts            # Signer implementation
│
├── scripts/                      # Utility scripts
│   ├── setup-wallet.sh           # Interactive wallet setup
│   └── test-supabase.ts          # Supabase connection test
│
├── wallets/                      # Keypair storage
│   ├── facilitator.json          # Facilitator private key (gitignored)
│   └── README.md                 # Security guidelines
│
├── data/                         # Local data storage
│   └── payments.json             # Payment history (gitignored)
│
├── supabase/                     # Database migrations
│   └── migrations/               # SQL migration files
│
├── .env.local                    # Environment config (gitignored)
├── .env.example                  # Example environment config
├── proxy.ts                      # x402 middleware configuration
└── package.json                  # Dependencies
```

### Key Files Explained

**`proxy.ts`** - x402 middleware configuration
- Defines which routes require payment
- Configures payment amounts and recipients
- Routes payment requests to facilitator endpoints

**`lib/x402-signer.ts`** - Signer wrapper
- Loads facilitator keypair from file
- Creates proper `TransactionSigner` for x402
- Uses `@solana/signers` for compatibility

**`app/api/verify/route.ts`** - Verification endpoint
- Simulates transactions WITHOUT submitting
- Validates payment requirements
- Stores as "verified" status

**`app/api/settle/route.ts`** - Settlement endpoint
- Signs with facilitator key
- Submits to blockchain
- Waits for confirmation
- Updates to "settled" status

**`lib/payment-store.ts`** - Payment persistence
- Stores payment records
- Supports both filesystem and Supabase
- Tracks payment lifecycle (verified → settled)

---

## Network Configuration

### Environment Variables

**`NEXT_PUBLIC_NETWORK`**
- Determines which blockchain network to use
- Values: `'solana-devnet'` | `'solana-mainnet-beta'`
- MUST use canonical Solana network identifiers

**`SURFPOOL_MODE`** (server-side only)
- When `true`: Redirects server RPC to local Surfpool (`http://127.0.0.1:8899`)
- When `false`: Uses public Solana RPC for selected network
- NOT sent to browser (server-only variable)

### Configuration Patterns

**Development (Devnet - Recommended):**
```env
NEXT_PUBLIC_NETWORK=solana-devnet
SURFPOOL_MODE=false
```
- Browser: devnet RPC
- Server: devnet RPC
- Easy testing with faucets

**Advanced (Devnet + Surfpool):**
```env
NEXT_PUBLIC_NETWORK=solana-devnet
SURFPOOL_MODE=true
```
- Browser: devnet RPC (required for x402-next paywall)
- Server: Surfpool RPC (faster for server-side operations)
- Requires `surfpool start`

**Production (Mainnet):**
```env
NEXT_PUBLIC_NETWORK=solana-mainnet-beta
SURFPOOL_MODE=false
SOLANA_RPC_URL=https://your-helius-rpc.com
```
- Browser: mainnet RPC
- Server: paid RPC (Helius, QuickNode, etc.)
- Real SOL and USDC required

### Why Devnet for Browser?

x402-next v0.7.1's browser paywall hardcodes public RPC endpoints:
- `api.devnet.solana.com`
- `api.mainnet-beta.solana.com`

It does NOT support custom RPC URLs or `localhost:8899`. This is why:
- Browser MUST use devnet or mainnet (public endpoints)
- Server CAN use Surfpool if `SURFPOOL_MODE=true` (split config)

This is an intentional architectural choice, not a workaround.

---

## Key Design Decisions

### 1. Why Use x402's Built-in Functions?

**Decision:** Use `exact.svm.verify()` and `exact.svm.settle()` instead of custom logic.

**Rationale:**
- x402 handles transaction parsing, validation, and signing
- Ensures protocol compliance
- Reduces implementation errors
- Future-proof against protocol changes

### 2. Why Separate Verify and Settle?

**Decision:** Two-phase flow (simulate → submit) instead of immediate settlement.

**Rationale:**
- Allows validation before blockchain submission
- Fails fast if transaction is invalid
- Reduces wasted gas fees
- Standard x402 pattern

### 3. Why Direct x402 Dependency?

**Decision:** Add x402 to `package.json` dependencies (not just transitive via x402-next).

**Rationale:**
- Next.js 16 Turbopack can't resolve transitive dependencies
- Enables canonical imports (`'x402/schemes'`)
- Clearer dependency management
- Prevents module resolution errors

### 4. Why @solana/signers?

**Decision:** Use `@solana/signers` with `createKeyPairSignerFromBytes()`.

**Rationale:**
- Matches x402's internal implementation
- Implements correct `TransactionPartialSigner` interface
- Passes x402's type guards
- Official Solana package (not a workaround)

### 5. Why Filesystem Storage Default?

**Decision:** Use filesystem (data/payments.json) with optional Supabase.

**Rationale:**
- Zero config for local development
- No database setup required
- Easy to switch to Supabase for production
- Suitable for development/testing

---

## Security Considerations

### Private Key Management

**Facilitator Wallet:**
- Stored in `wallets/facilitator.json`
- **.gitignore protects this file** (never committed)
- Used to pay gas fees and sign transactions
- Should have minimal funds (only for gas)

**Best Practices:**
- Generate unique wallet per environment (dev/staging/prod)
- Use environment variables in production (not files)
- Rotate keys periodically
- Monitor for unauthorized transactions

### Environment Variables

**Sensitive (NEVER commit):**
- `.env.local` (local development config)
- Contains wallet paths, API keys, etc.

**Safe to commit:**
- `.env.example` (template with placeholder values)

### RPC Security

**Recommendations:**
- Use paid RPC for production (rate limits, reliability)
- Don't hardcode API keys in code
- Use environment variables
- Monitor RPC usage

### Payment Validation

**Server-side checks:**
- Validate payment amounts
- Verify recipient addresses
- Check transaction signatures
- Simulate before settling

**Never trust client:**
- All validation happens server-side
- Client cannot bypass payment requirements

---

## Performance Considerations

### RPC Calls

**Optimizations:**
- Use `skipPreflight: false` for transaction simulation (catches errors early)
- Batch requests when possible
- Cache supported schemes response
- Use paid RPC for production (faster, more reliable)

### Database

**Filesystem (Default):**
- Fast for small datasets (<1000 payments)
- No network latency
- Simple to debug

**Supabase (Production):**
- Scalable for large datasets
- Concurrent access safe
- Backup/restore capabilities
- Enable when `SUPABASE_URL` is set

---

## Testing

### Local Testing

```bash
# 1. Start dev server
pnpm dev

# 2. Open browser
http://localhost:3001

# 3. Try protected resource
http://localhost:3001/api/intent

# 4. Complete payment in Phantom wallet

# 5. Verify transaction on Solana Explorer
https://explorer.solana.com/?cluster=devnet
```

### Integration Testing

Test payment flows end-to-end:
- Verify complete payment flow from MCP client to settlement
- Test error scenarios (insufficient funds, network issues)
- Verify network switching works correctly
- Check analytics tracking after payments

Use the manual testing commands in [QUICKSTART.md](./QUICKSTART.md) for step-by-step verification.

---

## Further Reading

- **[QUICKSTART.md](./QUICKSTART.md)** - Setup and first payment
- **[docs/SCANNA_INTEGRATION.md](./docs/SCANNA_INTEGRATION.md)** - Scanna API details
- **[SPONSORS.md](./SPONSORS.md)** - Ecosystem integration guides
- **[x402 Specification](https://github.com/x402protocol/x402)** - Protocol details
- **[Solana Docs](https://docs.solana.com)** - Blockchain fundamentals
