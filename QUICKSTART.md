# Scanna x402 - Quick Start Guide

> **Note:** This guide provides detailed step-by-step setup instructions. For a quick overview and feature list, see [README.md](README.md). For production deployment, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Get Scanna x402 running in under 10 minutes.

## Prerequisites

- **Node.js** 18+ and **pnpm**
- **Solana CLI** - Install: https://docs.solana.com/cli/install-solana-cli-tools
- **Claude Desktop** - Download: https://claude.ai/download

---

## Step 1: Install Dependencies
⏱️ **Time:** ~2 minutes

```bash
git clone https://github.com/montypump/scanna-x402.git
cd scanna-x402
pnpm install
```

✅ **Success:** You should see `Done in Xs` at the end

---

## Step 2: Create Wallets
⏱️ **Time:** ~1 minute

Scanna x402 requires **three wallets** (see [docs/WALLET_ROLES.md](docs/WALLET_ROLES.md)):

```bash
# Automated setup (recommended)
pnpm wallet:setup

# Or manual setup
solana-keygen new --outfile wallets/facilitator.json --no-bip39-passphrase
solana-keygen new --outfile wallets/receiver.json --no-bip39-passphrase
solana-keygen new --outfile wallets/mcp-client.json --no-bip39-passphrase
```

✅ **Success:** Three `.json` files created in `wallets/` directory

---

## Step 3: Fund Wallets (Devnet)
⏱️ **Time:** ~5 minutes

### Facilitator Wallet (for gas fees)

```bash
FACILITATOR=$(solana-keygen pubkey wallets/facilitator.json)
echo "Facilitator: $FACILITATOR"
solana airdrop 2 $FACILITATOR --url devnet
```

✅ **Success:** See `Requesting airdrop of 2 SOL... 2 SOL`

⚠️ **If rate limited:** Wait 60 seconds and retry

### MCP Client Wallet (for payments)

```bash
MCP_CLIENT=$(solana-keygen pubkey wallets/mcp-client.json)
echo "MCP Client: $MCP_CLIENT"

# Fund with SOL
solana airdrop 1 $MCP_CLIENT --url devnet

# Fund with USDC
# Get test USDC from: https://faucet.circle.com/
# Select "Solana Devnet" and enter: $MCP_CLIENT
```

### Receiver Wallet (receives payments)

```bash
RECEIVER=$(solana-keygen pubkey wallets/receiver.json)
echo "Receiver: $RECEIVER"

# Create USDC token account
spl-token create-account 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner wallets/receiver.json \
  --url devnet
```

## Step 4: Configure Environment
⏱️ **Time:** ~1 minute

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```bash
# Required: Set receiver address
NEXT_PUBLIC_RECEIVER_ADDRESS=<PASTE_RECEIVER_ADDRESS_HERE>

# Network (default is devnet)
NEXT_PUBLIC_NETWORK=solana-devnet

# Other settings use defaults
```

✅ **Success:** `.env.local` exists with your receiver address pasted in

---

## Step 5: Build & Run
⏱️ **Time:** ~3 minutes

```bash
# Build MCP server
pnpm --dir mcp-server build

# Start facilitator
pnpm dev
```

**Verify it's running:**
- Open: http://localhost:3001
- You should see "Scanna x402" homepage

**Test APIs:**
```bash
curl http://localhost:3001/api/health
curl http://localhost:3001/api/analytics
curl http://localhost:3001/api/supported
```

✅ **Success:** All three endpoints return JSON responses without errors

---

## Step 6: Configure Claude Desktop
⏱️ **Time:** ~2 minutes

Edit `~/Library/Application Support/Claude/claude_desktop_config.json`:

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

**Important:** Replace `/ABSOLUTE/PATH/TO/` with your actual path!

```bash
# Get your absolute path
pwd
# Example: /Users/yourname/scanna-x402
```

**Restart Claude Desktop** (Cmd+Q, then reopen)

✅ **Success:** Claude Desktop shows "scanna" MCP server in tools list (check with Cmd+K → Tools)

---

## Step 7: Test End-to-End
⏱️ **Time:** ~2 minutes

In Claude Desktop, ask:

```
Get wallet intent analysis for DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK
```

Claude should:
1. Automatically pay $0.05 USDC
2. Return detailed wallet intent analysis
3. Show payment receipt with transaction hash

**Verify payment:**
```bash
curl http://localhost:3001/api/analytics?limit=1
```

✅ **Success:** You should see your payment transaction in the analytics response!

---

## Common Issues

### "insufficient funds" Error

**Problem:** MCP client wallet doesn't have enough USDC

**Solution:**
```bash
# Check balance
spl-token balance 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner $(solana-keygen pubkey wallets/mcp-client.json) \
  --url devnet

# Get more USDC from https://faucet.circle.com/
```

### Claude Can't Find MCP Server

**Problem:** Paths in `claude_desktop_config.json` are incorrect

**Solution:**
- Use ABSOLUTE paths (not relative like `./` or `~/`)
- Verify MCP server is built: `ls mcp-server/dist/index.js`
- Check Claude Desktop logs: Cmd+Option+I → Console tab

### "Transaction simulation failed"

**Problem:** Receiver wallet missing USDC token account

**Solution:**
```bash
spl-token create-account 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner wallets/receiver.json \
  --url devnet
```

## Next Steps

- **View Dashboard:** http://localhost:3001/dashboard
- **Try Analytics:** In Claude, ask "Get payment analytics"
- **Read Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md)
- **Understand Wallets:** [docs/WALLET_ROLES.md](docs/WALLET_ROLES.md)

## Switching to Mainnet

**⚠️ Warning:** Mainnet uses real SOL and USDC!

```bash
# In .env.local
NEXT_PUBLIC_NETWORK=solana-mainnet-beta
SOLANA_RPC_URL=https://your-paid-rpc-provider.com

# Update Claude Desktop config to use mainnet wallets
# Fund wallets with real SOL/USDC
```

Mainnet USDC mint: `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`
