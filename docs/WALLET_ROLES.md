# Wallet Roles & Architecture

This document explains the three-wallet architecture required for Scanna x402 and MCP server integration.

## Overview

Scanna x402 requires **three separate Solana wallets** to properly implement x402 payments with AI agents:

1. **Facilitator Wallet** - Pays transaction fees (SOL) and acts as fee payer
2. **Receiver Wallet** - Receives USDC payments from clients
3. **MCP Client Wallet** - Used by AI agents to send USDC payments

## Why Three Wallets?

The x402 protocol has a critical requirement: **The fee payer address MUST NOT appear in any instruction accounts**.

When a single wallet acts as both fee payer and payment sender, the wallet address appears in:
- Transaction fee payer field (facilitator role)
- SPL Token Transfer instruction accounts (payment sender role)

This causes validation to fail with: `invalid_exact_svm_payload_transaction_fee_payer_included_in_instruction_accounts`

**Solution**: Use separate wallets for different roles.

---

## 1. Facilitator Wallet

### Role
- **Primary function**: Transaction fee payer for all x402 transactions
- **Signs**: Transaction metadata (not USDC transfers)
- **Pays**: SOL for Solana network fees

### Required Funds
- **Minimum**: ~2 SOL for devnet
- **Recommended**: 5 SOL for testing/development
- **Circle USDC ATA**: Optional (only if facilitator receives payments)

### Usage
- **Used by**: Scanna facilitator middleware
- **Configuration**: `.env.local` in project root
  ```bash
  NEXT_PUBLIC_FACILITATOR_WALLET_PATH=./wallets/facilitator.json
  ```

### Creation (from `scanna-x402/` directory)
```bash
solana-keygen new --outfile wallets/facilitator.json --no-bip39-passphrase
```

### Funding
```bash
# Devnet SOL airdrop
solana airdrop 5 $(solana-keygen pubkey wallets/facilitator.json) \
  --url https://api.devnet.solana.com
```

---

## 2. Receiver Wallet

### Role
- **Primary function**: USDC payment recipient
- **Receives**: Circle USDC payments from clients/agents
- **Tracked by**: Payment analytics and verification

### Required Funds
- **Minimum**: Just ATA rent (~0.002 SOL, auto-funded during creation)
- **Circle USDC ATA**: REQUIRED

### Usage
- **Used by**: Scanna facilitator middleware
- **Configuration**: `.env.local` in project root
  ```bash
  NEXT_PUBLIC_RECEIVER_ADDRESS=<receiver-pubkey>
  ```

### Creation (from `scanna-x402/` directory)
```bash
solana-keygen new --outfile wallets/receiver.json --no-bip39-passphrase
```

### Creating Circle USDC ATA
**Circle USDC Mint (Devnet)**: `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`

```bash
# Create Associated Token Account
spl-token create-account 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner wallets/receiver.json \
  --url https://api.devnet.solana.com
```

---

## 3. MCP Client Wallet

### Role
- **Primary function**: AI agent's payment wallet
- **Sends**: Circle USDC to pay for API access
- **Used by**: MCP server (`wrapFetchWithPayment`)

### Required Funds
- **SOL**: ~0.1 SOL (for transaction fees when sending USDC)
- **Circle USDC**: 1+ USDC for testing (10+ recommended)
- **Circle USDC ATA**: REQUIRED

### Usage
- **Used by**: MCP server (separate from facilitator)
- **Configuration**: `claude_desktop_config.json` (Claude Desktop config)
  ```json
  {
    "mcpServers": {
      "scanna-x402": {
        "env": {
          "WALLET_PATH": "/absolute/path/to/wallets/mcp-client.json"
        }
      }
    }
  }
  ```

### Why Separate from Facilitator?
**Critical**: The MCP client wallet CANNOT be the same as the facilitator wallet because:
- Facilitator is the fee payer (appears in transaction metadata)
- MCP client signs USDC transfers (appears in SPL Token instruction accounts)
- x402 protocol forbids fee payer appearing in instruction accounts
- **Result**: Separate wallets ensure protocol compliance

### Creation (from `scanna-x402/` directory)
```bash
solana-keygen new --outfile wallets/mcp-client.json --no-bip39-passphrase
```

### Funding SOL
```bash
# Option 1: Devnet airdrop
solana airdrop 1 $(solana-keygen pubkey wallets/mcp-client.json) \
  --url https://api.devnet.solana.com

# Option 2: Transfer from facilitator
solana transfer $(solana-keygen pubkey wallets/mcp-client.json) 0.1 \
  --from wallets/facilitator.json \
  --allow-unfunded-recipient
```

### Creating Circle USDC ATA
```bash
spl-token create-account 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner wallets/mcp-client.json \
  --url https://api.devnet.solana.com
```

### Funding USDC
**Option 1: Circle Faucet (Recommended)**
1. Go to https://faucet.circle.com/
2. Select "Solana Devnet"
3. Enter MCP client public key: `solana-keygen pubkey wallets/mcp-client.json`
4. Request USDC (gives 10 USDC)

**Option 2: Transfer from Facilitator**
```bash
spl-token transfer 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU 1 \
  $(solana-keygen pubkey wallets/mcp-client.json) \
  --from wallets/facilitator.json \
  --fund-recipient \
  --allow-unfunded-recipient \
  --url https://api.devnet.solana.com
```

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    Payment Flow                             │
└─────────────────────────────────────────────────────────────┘

Claude Desktop (AI Agent)
         ↓
   MCP Server
         ↓
  [MCP Client Wallet]  ← Sends USDC payment
         │
         │ (USDC transfer instruction)
         ↓
   Scanna facilitator
         │
         ├─ [Facilitator Wallet] ← Pays SOL transaction fees
         ↓
   Solana Network
         ↓
  [Receiver Wallet]  ← Receives USDC payment
```

### Payment Transaction Structure
```
Transaction:
  - Fee Payer: Facilitator Wallet (SOL)
  - Instruction 1: SPL Token Transfer
    - From: MCP Client Wallet (USDC)
    - To: Receiver Wallet (USDC)
    - Amount: 0.01 USDC (or as specified)
```

**Key Point**: Facilitator wallet appears ONLY as fee payer, NOT in any instruction accounts.

---

## Security Considerations

### Never Commit Wallet Files
All wallet `.json` files contain **private keys** and must NEVER be committed to git.

**Verification**:
```bash
# Check .gitignore includes wallet files
grep "wallets/\*\.json" .gitignore

# Verify no wallet files are tracked
git ls-files | grep "wallets/.*\.json"
```

Expected output: Empty (no wallet files should be listed)

### Backup Your Wallets
**Important**: Back up all wallet files securely:

```bash
# Example: Encrypted backup
tar -czf wallets-backup-$(date +%Y%m%d).tar.gz wallets/*.json
gpg --symmetric --cipher-algo AES256 wallets-backup-*.tar.gz
```

Store encrypted backup in:
- External encrypted drive
- Password manager with file storage
- Encrypted cloud storage (NOT regular cloud storage)

### Key Rotation
For production deployments:
- Rotate wallet keys periodically
- Use hardware wallets for high-value operations
- Implement multi-sig for facilitator wallet
- Monitor wallet balances and transactions

### Devnet vs Mainnet
**Devnet** (for development/testing):
- Use throwaway keys
- Don't use real funds
- USDC is test token only

**Mainnet** (for production):
- Use hardware wallets
- Implement proper key management
- Audit all transactions
- Use multi-sig where possible

---

## Wallet Balance Verification

### Check SOL Balances
```bash
# From scanna-x402/ directory

# Facilitator
solana balance wallets/facilitator.json

# MCP Client
solana balance wallets/mcp-client.json

# Receiver (if has SOL)
solana balance wallets/receiver.json
```

### Check USDC Balances
```bash
# Facilitator (if has USDC ATA)
spl-token balance 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner $(solana-keygen pubkey wallets/facilitator.json)

# MCP Client
spl-token balance 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner $(solana-keygen pubkey wallets/mcp-client.json)

# Receiver
spl-token balance 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner $(solana-keygen pubkey wallets/receiver.json)
```

### View All Token Accounts
```bash
# See all token accounts for a wallet
spl-token accounts --owner $(solana-keygen pubkey wallets/mcp-client.json)
```

---

## Troubleshooting

### Error: invalid_exact_svm_payload_transaction_fee_payer_included_in_instruction_accounts

**Cause**: MCP server is using facilitator wallet instead of MCP client wallet

**Solution**:
1. Verify separate wallets exist:
   ```bash
   ls -la wallets/
   # Should show: facilitator.json, receiver.json, mcp-client.json
   ```

2. Check Claude Desktop config uses MCP client:
   ```bash
   cat ~/Library/Application\ Support/Claude/claude_desktop_config.json | grep WALLET_PATH
   # Should point to: .../wallets/mcp-client.json
   ```

3. Verify MCP server code loads MCP client wallet:
   ```bash
   grep "MCP_CLIENT_WALLET_PATH" mcp-server/src/index.ts
   ```

### Error: Invalid Account Data

**Cause**: Missing USDC ATA for one of the wallets

**Solution**: Create ATAs for all wallets that need them:
```bash
# Check which wallets need ATAs
spl-token accounts --owner $(solana-keygen pubkey wallets/mcp-client.json)

# Create if missing
spl-token create-account 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU \
  --owner wallets/mcp-client.json
```

### Low Balance Warnings

**Facilitator**:
- Needs ~0.00001 SOL per transaction
- Refill when below 0.5 SOL

**MCP Client**:
- Needs ~0.00001 SOL per payment transaction
- Needs 0.01 USDC per paid API call
- Refill when below 0.05 SOL or 0.5 USDC

**Receiver**:
- No minimum balance required (only receives)

---

## Reference

### Environment Variables

**`.env.local`** (Scanna facilitator):
```bash
NEXT_PUBLIC_FACILITATOR_WALLET_PATH=./wallets/facilitator.json
NEXT_PUBLIC_RECEIVER_ADDRESS=<receiver-pubkey>
NEXT_PUBLIC_NETWORK=solana-devnet
```

**`claude_desktop_config.json`** (MCP server):
```json
{
  "mcpServers": {
    "scanna-x402": {
      "env": {
        "WALLET_PATH": "/absolute/path/to/wallets/mcp-client.json",
        "SCANNA_BASE_URL": "http://localhost:3001",
        "NEXT_PUBLIC_NETWORK": "solana-devnet",
        "SOLANA_RPC_URL": "https://api.devnet.solana.com"
      }
    }
  }
}
```

### Related Documentation
- [Quick Start Guide](../QUICKSTART.md)
- [Main README](../README.md)
- [Architecture](../ARCHITECTURE.md)
- [Scanna Integration](./SCANNA_INTEGRATION.md)
