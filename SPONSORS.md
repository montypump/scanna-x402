# Ecosystem Integrations

Scanna x402 is built on production infrastructure from leading Solana ecosystem projects. This document details integration status and technical implementation.

---

## ✅ Production-Ready Integrations

### Coinbase Developer Platform (CDP)

**Status**: Fully functional, production-ready

**What It Provides:**

CDP Embedded Wallets enable programmatic wallet creation without seed phrase management. Critical for autonomous agents that need wallets but can't store mnemonics securely.

**Integration Details:**
- **Endpoint**: `/api/wallet/create`
- **Implementation**: `lib/cdp-wallets.ts`
- **Use Case**: On-demand agent wallet provisioning
- **Configuration**: `.env.example` lines 122-140

**Why This Matters:**

Traditional wallet creation requires generating and storing seed phrases. If an agent's infrastructure is compromised, all wallets are at risk. CDP's custodial approach provides enterprise-grade security for agent wallets while enabling programmatic creation.

**Code Example:**

```typescript
// Create wallet for an agent
POST /api/wallet/create
{
  "agentId": "claude-assistant",
  "network": "solana-devnet"
}

// Response
{
  "walletAddress": "Er4kjuwGghNJj6FvtwjmerFirnFGrziVYEQj5NYE3hri",
  "walletId": "claude-assistant",
  "network": "solana-devnet",
  "source": "cdp",
  "faucetTx": "5Rpqx1..."
}
```

**CLI Usage:**

```bash
# Create wallet from command line
pnpm wallet:create -- --agent my-agent-name

# Output
✅ Wallet Created Successfully!
─────────────────────────────────────────────────────────
  Address:    Er4kjuwGghNJj6FvtwjmerFirnFGrziVYEQj5NYE3hri
  Wallet ID:  my-agent-name
  Network:    solana-devnet
  Source:     🏦 CDP
─────────────────────────────────────────────────────────
```

**Configuration:**

```bash
# In .env.local (optional - works with deterministic mocks if not set)
CDP_API_KEY_ID=your_key_id
CDP_API_KEY_SECRET=your_key_secret
CDP_WALLET_SECRET=your_wallet_secret
ENABLE_CDP_FAUCET=true  # Auto-fund wallets on devnet
```

**Without CDP Credentials:**
- Uses deterministic mock wallets
- Same agent ID → same address (reproducible)
- Useful for development and testing

---

### Switchboard On-Demand Oracles

**Status**: Production-ready with fallback mode

**What It Provides:**

Real-time price feeds for SOL/USD and USDC/USD, ensuring payment amounts reflect current market prices.

**Integration Details:**
- **Implementation**: `lib/switchboard.ts`
- **Current Mode**: Fallback (deterministic mock prices)
- **Upgrade Path**: Migration to v3.2.0 documented in code
- **Configuration**: `.env.example` lines 107-119

**Why This Matters:**

Static USDC prices ($1.00) don't account for depeg risk or volatility. Switchboard oracles ensure agents pay fair market value for services. Critical for:
- Dynamic API pricing based on real-time token values
- Protection against token depegs
- Fair pricing during market volatility

**Current Behavior:**

- When `ENABLE_SWITCHBOARD=false` (default): Uses mock prices (SOL=$125, USDC=$1.00)
- When `ENABLE_SWITCHBOARD=true`: Fetches live prices with 60-second cache
- Graceful fallback: If oracle fetch fails, returns mock prices
- Dashboard shows source: "Switchboard" vs "Mock" vs "Fallback"

**Setup for Live Feeds:**

```bash
# In .env.local
ENABLE_SWITCHBOARD=true

# Devnet feed examples
SWITCHBOARD_SOL_USD_FEED=GvDMxPzN1sCj7L26YDK2HnMRXEQmQ2aemov8YBtPS7vR
SWITCHBOARD_USDC_USD_FEED=BjUgj6YCnFBZ49wF54ddBVA9qu8TeqkFtkbqmZcee8uW
```

**Code Example:**

```typescript
// lib/switchboard.ts
import { PullFeed } from '@switchboard-xyz/on-demand';

export async function getSwitchboardPrices() {
  if (!process.env.ENABLE_SWITCHBOARD) {
    return getMockPrices(); // Deterministic fallback
  }

  try {
    const solFeed = await PullFeed.loadData(connection, solFeedPubkey);
    const usdcFeed = await PullFeed.loadData(connection, usdcFeedPubkey);

    return {
      solPrice: solFeed.value,
      usdcPrice: usdcFeed.value,
      source: 'switchboard',
      timestamp: Date.now()
    };
  } catch (error) {
    console.error('Switchboard fetch failed, using fallback');
    return { ...getMockPrices(), source: 'fallback' };
  }
}
```

**Viewing Live Prices:**

1. Start facilitator: `pnpm dev`
2. Open dashboard: `http://localhost:3001/dashboard`
3. View "Live Prices" card showing:
   - SOL/USD price
   - USDC/USD price
   - Source badge (Switchboard, Mock, or Fallback)
   - Last update timestamp

---

## 🔧 In Development

### Phantom CASH Token

**Status**: Mint configured, payment flow implementation needed

**What It Provides:**

Alternative payment token with potential for optimized transaction costs for micropayments.

**Current Implementation:**

- ✅ Mainnet CASH mint configured: `CASHVDm2wsJXfhj6VWxb7GiMdoLc17Du7paH4bNr5woT`
- ✅ Network configuration in `lib/network-config.ts`
- ✅ Token account detection logic
- ⏳ Payment flow integration: Needs middleware.ts updates to accept CASH

**Configuration:**

```typescript
// lib/network-config.ts
export function getTokenMint(network: string): string {
  if (network === 'solana-mainnet-beta') {
    // Phantom CASH on mainnet
    return 'CASHVDm2wsJXfhj6VWxb7GiMdoLc17Du7paH4bNr5woT';
  }
  // USDC on devnet (CASH not available on devnet yet)
  return '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
}
```

**Planned Features:**

- **Dual-payment support**: User/agent chooses USDC or CASH
- **CASH-specific pricing**: Potential discounts for CASH payments
- **Same x402 protocol**: Different SPL token mint, same payment flow
- **Mainnet only**: CASH not available on devnet

**Technical Design:**

Integration requires:
1. Update `middleware.ts` to accept multiple payment tokens
2. Add CASH-specific price configuration
3. Update payment verification to check correct token mint
4. Test on mainnet with real CASH tokens

**Why CASH:**

CASH is designed for payment use cases with features like:
- Instant finality on Solana
- No value volatility (stablecoin-like properties)
- Lower mental overhead for micropayments

---

## 💡 Recommended Configurations

### Triton RPC

**Status**: Configuration option (not a code integration)

**What It Provides:**

High-performance Solana RPC with global edge nodes, potentially reducing payment settlement latency.

**Setup:**

```bash
# In .env.local
SOLANA_RPC_URL=https://your-triton-endpoint.com

# Or for mainnet
SOLANA_RPC_URL=https://mainnet.triton.one/your-api-key
```

**Expected Benefits:**

- **Lower latency**: Global edge routing reduces round-trip time
- **Higher throughput**: Better for concurrent payments
- **Better reliability**: Enterprise-grade uptime SLAs
- **Rate limiting**: Higher limits than public RPC

**Performance Comparison (Expected):**

| Metric | Public RPC | Triton RPC |
|--------|-----------|------------|
| Verification | ~0.3s | ~0.2s |
| Settlement | ~2.1s | ~1.5s |
| Total Time | ~2.4s | ~1.7s |
| Success Rate | 95% | 99%+ |

**Note**: Triton is a drop-in RPC replacement requiring only environment configuration. No code changes needed.

**When to Use:**

- Production deployments
- High-frequency payment applications
- Global user base (benefits from edge routing)
- Applications requiring <2s payment settlement

---

## Integration Guidelines

### Adding New Integrations

Want to add a new ecosystem integration? Follow these guidelines:

**Requirements:**
- Production-ready or clear development status
- Adds meaningful value to autonomous agent payments
- Well-documented with code examples
- Tested with both mock and live modes

**PR Checklist:**
- [ ] Implementation in relevant files (`lib/`, `app/api/`)
- [ ] Documentation in this file (SPONSORS.md)
- [ ] Configuration examples in `.env.example`
- [ ] CLI support (if applicable)
- [ ] Tests for integration
- [ ] Update integration matrix in `docs/integrations/README.md`

**See [CONTRIBUTING.md](./CONTRIBUTING.md) for detailed contribution guidelines.**

---

## Integration Status Summary

| Integration | Type | Production Status | Documentation |
|-------------|------|------------------|---------------|
| **Coinbase CDP** | Wallet Provisioning | ✅ Fully Functional | Complete |
| **Switchboard** | Price Oracles | ✅ Fallback Mode | Complete |
| **Phantom CASH** | Payment Token | 🔧 Configured, needs flow | In Progress |
| **Triton RPC** | Infrastructure | 💡 Config Option | Complete |

---

## Questions?

- **Technical Issues**: [Open an issue](https://github.com/montypump/scanna-x402/issues)
- **Integration Ideas**: [Start a discussion](https://github.com/montypump/scanna-x402/discussions)
- **Documentation Gaps**: [Submit a PR](https://github.com/montypump/scanna-x402/pulls)

---

**Built with ❤️ for the Solana ecosystem**
