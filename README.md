# Scanna x402

<div align="center">
  <img src="./media/Scanna-x402-Logo.png" alt="Scanna x402 Logo" width="200"/>
</div>

> **AI agents autonomously pay for consumer intent data using micropayments on Solana**

[![x402 Protocol](https://img.shields.io/badge/x402-v0.7.1-green)](https://x402.org)
[![MCP Compatible](https://img.shields.io/badge/MCP-Compatible-blue)](https://modelcontextprotocol.io)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Built on Solana](https://img.shields.io/badge/Solana-Devnet-9945FF)](https://solana.com)

**Production-ready x402 payment facilitator** enabling Claude Desktop and autonomous agents to pay for APIs without human intervention. First implementation combining x402 protocol + Model Context Protocol + consumer intent data.

---

## Project Overview

<div align="center">
  <a href="https://www.youtube.com/watch?v=G7PIhtm9tGU">
    <img src="https://img.youtube.com/vi/G7PIhtm9tGU/0.jpg" width="600" alt="Scanna x402 Demo - AI Agent Autonomous Payments"/>
  </a>
  <p><i>📺 Watch: Claude Desktop autonomously paying for consumer intent data via x402 protocol on Solana</i></p>
</div>

**Try it yourself:**

```bash
git clone https://github.com/montypump/scanna-x402
cd scanna-x402
pnpm install && pnpm --dir mcp-server build
# See QUICKSTART.md for complete setup
```

---

## What is Scanna?

**[Scanna](https://scanna.xyz/)** is a consumer intent data API that analyzes Solana wallet behavior to identify user personas, transaction patterns, and future intent signals.

**The Problem:** Blockchain data is public, but raw transactions are noise. Understanding *who* wallets represent and *what* they're likely to do next requires sophisticated analysis.

**Scanna's Solution:** AI-powered wallet profiling that classifies users into actionable personas:
- **DeFi Power Users** - High-value traders, liquidity providers, stakers
- **NFT Collectors** - Art enthusiasts, flippers, community participants
- **Retail Investors** - Casual buyers, long-term holders
- **Airdrop Farmers** - Multi-wallet operators, protocol gaming
- **Bots & Automated** - MEV searchers, arbitrage bots, market makers

**Why This Data Matters:**
- **For Marketers**: Target high-intent users for protocol launches
- **For Protocols**: Identify power users for incentive programs
- **For AI Agents**: Personalize responses based on user sophistication
- **For Developers**: Build context-aware applications

**Learn more:** [Scanna Website](https://scanna.xyz/) • [Scanna Pitch Video](https://youtu.be/pZxTPAT7Cg8)

---

## Why Scanna x402 Exists

**The Agent Payment Problem:**

Traditional paywalled APIs require credit cards, API keys, or OAuth flows. **AI agents can't do any of that.** They need:
- ✅ No human-in-the-loop approval
- ✅ Micropayment support ($0.01-$0.10 per request)
- ✅ Instant settlement (< 3 seconds)
- ✅ Payment-as-authentication (no API keys to manage)

**Scanna x402 Solution:**

Enables Claude Desktop and autonomous agents to:
- 💳 **Pay with USDC micropayments** - Fair pricing for intent data
- ⚡ **Settle instantly on Solana** - Sub-3-second payment confirmation
- 🤖 **Operate autonomously** - Zero human intervention required
- 🔐 **Authenticate via payment** - Cryptographic proof of payment = API access

Built on the **x402 HTTP payment protocol** - the emerging standard for agent-to-agent commerce.

### Real-World Use Case

**What happens:**
1. User asks Claude: *"Get wallet intent analysis for DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK"*
2. MCP server calls Scanna API → receives `402 Payment Required`
3. x402-fetch automatically creates USDC payment transaction
4. Transaction settles on Solana in ~2 seconds
5. Scanna returns intent analysis with payment receipt
6. Claude shows user: wallet persona + behavior patterns + tx hash

**Result:** AI agent autonomously purchased consumer intent data without any human approval.

**What the agent receives:**
```json
{
  "walletAddress": "DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK",
  "persona": {
    "type": "defi_power_user",
    "confidence": 87,
    "indicators": ["high_transaction_volume", "multiple_defi_protocols", "liquidity_provision"]
  },
  "recentIntents": ["swap", "stake", "liquidity_provision"],
  "behaviorPatterns": {
    "avgTransactionValue": "$2,450 USDC",
    "activeProtocols": ["Jupiter", "Marinade", "Drift"],
    "tradingFrequency": "daily"
  },
  "payment": {
    "transaction": "5Rpqx1UQS4h8JZqP3XmKvZ7Y9w3N2Cd8bF6gH1jK9mL",
    "amount": "0.05 USDC",
    "network": "solana-devnet",
    "settled": true
  }
}
```

---

## Built With Ecosystem Infrastructure

Scanna x402 integrates production tools from the Solana ecosystem:

| Component | Purpose | Status |
|-----------|---------|--------|
| **Coinbase CDP** | Agent wallet provisioning without seed phrases | ✅ Production-Ready |
| **Switchboard** | Real-time USDC/SOL price oracles | ✅ Production-Ready |
| **Phantom CASH** | Alternative payment token support | 🔧 Configured (payment flow in development) |
| **Triton RPC** | High-performance Solana RPC | 💡 Recommended Configuration |

*See [SPONSORS.md](./SPONSORS.md) for integration technical details*

### Why These Integrations Matter

**CDP Embedded Wallets**: Eliminates seed phrase management for autonomous agents. Agents can be provisioned on-demand with custodial wallets designed for programmatic use.

**Switchboard Oracles**: Ensures payment amounts reflect real-time token prices. Prevents under/overpayment due to price volatility. Currently running in fallback mode with upgrade path to v3.2.0 documented.

**Infrastructure Partners**: Production-grade RPC options and token support ensure reliability for autonomous operations.

---

## Quick Start

### Prerequisites

- Node.js 18+, pnpm
- Solana CLI
- Claude Desktop (for MCP integration)

### Installation

```bash
# Clone and install
git clone https://github.com/montypump/scanna-x402.git
cd scanna-x402
pnpm install

# Setup wallets (creates 3 required wallets)
pnpm wallet:setup

# Configure environment
cp .env.example .env.local
# Edit .env.local: Set NEXT_PUBLIC_RECEIVER_ADDRESS
```

### Fund Wallets (Devnet)

```bash
# Fund facilitator (for gas fees)
solana airdrop 2 $(solana-keygen pubkey wallets/facilitator.json) --url devnet

# Fund MCP client (for payments)
solana airdrop 1 $(solana-keygen pubkey wallets/mcp-client.json) --url devnet
# Get USDC from https://faucet.circle.com/ (select "Solana Devnet")
```

### Run

```bash
# Build MCP server
pnpm --dir mcp-server build

# Start facilitator (port 3001)
pnpm dev

# Test endpoints
curl http://localhost:3001/api/health
curl http://localhost:3001/api/analytics
```

### Claude Desktop Setup

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "scanna": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/scanna-x402/mcp-server/dist/index.js"],
      "env": {
        "WALLET_PATH": "/ABSOLUTE/PATH/TO/scanna-x402/wallets/mcp-client.json",
        "SCANNA_BASE_URL": "http://localhost:3001",
        "NEXT_PUBLIC_NETWORK": "solana-devnet",
        "SOLANA_RPC_URL": "https://api.devnet.solana.com"
      }
    }
  }
}
```

**Test it:**
- Restart Claude Desktop
- Ask: "Get wallet intent analysis for DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK"
- Claude will automatically pay $0.05 USDC and return intent analysis

---

## Scanna API Configuration

### Mock Mode (Default)

Scanna x402 works **out of the box** with deterministic mock data. No Scanna API key required.

**Features:**
- Realistic wallet persona classifications (DeFi trader, NFT collector, etc.)
- Deterministic transaction patterns (same wallet = same data)
- 10+ mock protocols (Jupiter, Raydium, Orca, Marinade, etc.)
- Production-ready for demos and development

### Real Scanna Data (Optional)

To connect to real Scanna consumer intent data:

1. **Get API Access**: Visit [scanna.xyz](https://scanna.xyz/) to request an API key
2. **Deploy Gateway**: Set up your own Scanna Intent Gateway (edge proxy)
3. **Configure Environment**:
   ```bash
   # In .env.local
   SCANNA_GATEWAY_BASE_URL=https://intent-gateway.YOUR_DOMAIN.com
   SCANNA_API_KEY=your_scanna_api_key_here
   ```
4. **Smart Fallback**: If Gateway fails, automatically falls back to mock mode

See [docs/SCANNA_INTEGRATION.md](docs/SCANNA_INTEGRATION.md) for detailed Gateway deployment guide.

---

## Architecture

### Three-Wallet System

x402 protocol requires the fee payer **must NOT** appear in instruction accounts:

1. **Facilitator Wallet** (`wallets/facilitator.json`) - Pays gas fees for settlements
2. **Receiver Wallet** (`wallets/receiver.json`) - Receives USDC payments
3. **MCP Client Wallet** (`wallets/mcp-client.json`) - AI agent's payment wallet

See [docs/WALLET_ROLES.md](docs/WALLET_ROLES.md) for detailed explanation.

### Payment Flow

```
Claude asks for intent data
  → MCP server calls /api/intent
  → 402 Payment Required
  → x402-fetch creates partially-signed transaction
  → POST /api/verify (simulate transaction)
  → POST /api/settle (facilitator signs + submits to Solana)
  → Transaction confirmed on-chain
  → Intent data returned to Claude
```

---

## API Endpoints

### Paid Endpoints (require x402 payment)

- `GET /api/intent?walletAddress={address}` - Consumer intent analysis ($0.05 USDC)
- `GET /api/intent-gateway/...` - Scanna Intent Gateway proxy ($0.03 USDC)

### Free Endpoints

- `GET /api/health` - Health check
- `GET /api/analytics?limit={n}` - Payment analytics
- `GET /api/supported` - x402 payment schemes
- `POST /api/verify` - Transaction verification (x402 internal)
- `POST /api/settle` - Transaction settlement (x402 internal)

### Dashboard

- `http://localhost:3001/` - Homepage
- `http://localhost:3001/dashboard` - Analytics dashboard

---

## Documentation

- [QUICKSTART.md](QUICKSTART.md) - Detailed setup guide
- [ARCHITECTURE.md](ARCHITECTURE.md) - System design & payment flow
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) - Production deployment guide (Vercel, Supabase, Gateway)
- [docs/WALLET_ROLES.md](docs/WALLET_ROLES.md) - Three-wallet architecture explained
- [docs/SCANNA_INTEGRATION.md](docs/SCANNA_INTEGRATION.md) - Scanna API documentation
- [SPONSORS.md](SPONSORS.md) - Ecosystem integration details
- [CLAUDE.md](CLAUDE.md) - Claude Code development guide

---

## Key Features

✅ **x402 Payment Protocol** - Automated on-chain payments for API access
✅ **MCP Integration** - Works with Claude Desktop out of the box
✅ **Consumer Intent Data** - AI-powered wallet behavior insights
✅ **Solana Native** - Devnet & Mainnet support
✅ **Three-Wallet Architecture** - x402-compliant payment system
✅ **Real-time Analytics** - Payment tracking dashboard

---

## Network Configuration

**Devnet (Default):**
```bash
NEXT_PUBLIC_NETWORK=solana-devnet
# Uses public Solana devnet RPC
# USDC Mint: 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU
```

**Mainnet:**
```bash
NEXT_PUBLIC_NETWORK=solana-mainnet-beta
SOLANA_RPC_URL=https://your-rpc-provider.com
# USDC Mint: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
```

---

## Troubleshooting

**"insufficient funds" error:**
- Fund MCP client wallet with SOL (gas) and USDC (payments)

**"Transaction simulation failed":**
- Ensure receiver wallet has USDC token account created
- Run: `spl-token create-account 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU --owner wallets/receiver.json --url devnet`

**Claude Desktop can't find MCP server:**
- Use ABSOLUTE paths in `claude_desktop_config.json`
- Rebuild MCP server: `pnpm --dir mcp-server build`
- Restart Claude Desktop

---

## Community

- **Documentation**: [Full guides](./docs/)
- **Issues**: [Report bugs](https://github.com/montypump/scanna-x402/issues)
- **Discussions**: [Ask questions](https://github.com/montypump/scanna-x402/discussions)

---

## Acknowledgments

Built on the x402 protocol. Thanks to the x402 protocol team, Solana Foundation, and ecosystem partners for making autonomous agent payments possible.

**Learn More:**
- [Scanna](https://scanna.xyz/) - Consumer intent data platform for Solana
- [x402 Protocol Specification](https://x402.org) - HTTP payment protocol standard
- [Model Context Protocol](https://modelcontextprotocol.io) - AI agent tool interface
- [Solana Ecosystem](https://solana.com/ecosystem) - Blockchain infrastructure

---

## License

MIT License - See [LICENSE](./LICENSE) for details.
