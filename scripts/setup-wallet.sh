#!/bin/bash

# Setup Facilitator Wallet for Scanna
# This script generates a new Solana keypair and funds it

set -e

echo "🔐 Scanna x402 Wallet Setup"
echo "===================================="
echo ""

# Check if solana CLI is installed
if ! command -v solana &> /dev/null; then
    echo "❌ Solana CLI not found. Install it first:"
    echo "   sh -c \"\$(curl -sSfL https://release.solana.com/stable/install)\""
    exit 1
fi

# Wallet file path
WALLET_FILE="wallets/facilitator.json"

# Check if wallet already exists
if [ -f "$WALLET_FILE" ]; then
    echo "⚠️  Wallet already exists at: $WALLET_FILE"
    read -p "Overwrite? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "Cancelled. Using existing wallet."
        solana-keygen pubkey "$WALLET_FILE"
        exit 0
    fi
fi

# Generate new keypair
echo "📝 Generating new keypair..."
solana-keygen new --outfile "$WALLET_FILE" --no-bip39-passphrase --force

# Get public key
PUBKEY=$(solana-keygen pubkey "$WALLET_FILE")
echo ""
echo "✅ Wallet created!"
echo "   Public Key: $PUBKEY"
echo "   File: $WALLET_FILE"
echo ""

# Ask if user wants to fund it
echo "💰 Fund wallet?"
echo "   1) Local (Surfpool) - airdrop 100 SOL"
echo "   2) Devnet - airdrop 2 SOL"
echo "   3) Skip funding"
read -p "Choose (1-3): " -n 1 -r FUND_CHOICE
echo ""

# Save current RPC URL before changing it
ORIGINAL_RPC_URL=$(solana config get | grep "RPC URL" | awk '{print $3}')

case $FUND_CHOICE in
    1)
        echo "💸 Funding on Surfpool (local)..."
        solana config set --url http://127.0.0.1:8899
        solana airdrop 100 "$PUBKEY"
        echo "✅ Funded with 100 SOL (local)"
        ;;
    2)
        echo "💸 Funding on Devnet..."
        solana config set --url https://api.devnet.solana.com
        solana airdrop 2 "$PUBKEY"
        echo "✅ Funded with 2 SOL (devnet)"
        ;;
    3)
        echo "⏭️  Skipped funding. Fund manually later."
        ;;
    *)
        echo "Invalid choice. Skipped funding."
        ;;
esac

# Restore original RPC URL if it was changed
if [ "$FUND_CHOICE" = "1" ] || [ "$FUND_CHOICE" = "2" ]; then
    if [ -n "$ORIGINAL_RPC_URL" ]; then
        echo "🔄 Restoring original RPC URL: $ORIGINAL_RPC_URL"
        solana config set --url "$ORIGINAL_RPC_URL"
    else
        echo "⚠️  Could not restore original RPC URL (was not detected)"
    fi
fi

echo ""
echo "📍 Receiver Address Setup"
echo "========================="
echo ""
echo "The receiver address is where customer payments will be sent."
echo ""
read -p "Enter receiver address (or press Enter to use facilitator wallet): " RECEIVER_ADDRESS
echo ""

# Use facilitator wallet if no address provided
if [ -z "$RECEIVER_ADDRESS" ]; then
    RECEIVER_ADDRESS="$PUBKEY"
    echo "ℹ️  Using facilitator wallet as receiver: $RECEIVER_ADDRESS"
else
    # Validate the receiver address (basic check)
    if ! solana-keygen pubkey "$RECEIVER_ADDRESS" &> /dev/null 2>&1; then
        # If it's not a file, assume it's an address string and validate length
        if [ ${#RECEIVER_ADDRESS} -lt 32 ]; then
            echo "⚠️  Warning: Address looks invalid (too short)"
            read -p "Continue anyway? (y/N): " -n 1 -r
            echo
            if [[ ! $REPLY =~ ^[Yy]$ ]]; then
                echo "Cancelled. Please run the script again with a valid address."
                exit 1
            fi
        fi
    fi
    echo "✅ Using receiver address: $RECEIVER_ADDRESS"
fi

# Update .env.local with receiver address
ENV_FILE=".env.local"
if [ -f "$ENV_FILE" ]; then
    echo ""
    echo "📝 Updating $ENV_FILE with receiver address..."

    # Check if line exists
    if grep -q "^NEXT_PUBLIC_RECEIVER_ADDRESS=" "$ENV_FILE"; then
        # Update existing line (macOS and Linux compatible)
        if [[ "$OSTYPE" == "darwin"* ]]; then
            sed -i '' "s|^NEXT_PUBLIC_RECEIVER_ADDRESS=.*|NEXT_PUBLIC_RECEIVER_ADDRESS=$RECEIVER_ADDRESS|" "$ENV_FILE"
        else
            sed -i "s|^NEXT_PUBLIC_RECEIVER_ADDRESS=.*|NEXT_PUBLIC_RECEIVER_ADDRESS=$RECEIVER_ADDRESS|" "$ENV_FILE"
        fi
        echo "✅ Updated NEXT_PUBLIC_RECEIVER_ADDRESS in $ENV_FILE"
    else
        echo "⚠️  NEXT_PUBLIC_RECEIVER_ADDRESS not found in $ENV_FILE"
        echo "   Please add it manually:"
        echo "   NEXT_PUBLIC_RECEIVER_ADDRESS=$RECEIVER_ADDRESS"
    fi
else
    echo "⚠️  $ENV_FILE not found. Please create it from .env.example"
fi

echo ""
echo "🎯 Setup Complete!"
echo "=================="
echo ""
echo "Facilitator wallet: $PUBKEY"
echo "Receiver address:   $RECEIVER_ADDRESS"
echo ""
echo "Next steps:"
echo "   1. Run: pnpm dev"
echo "   2. Test a payment"
echo "   3. Check dashboard for analytics"
echo ""
echo "To view facilitator balance:"
echo "   solana balance $PUBKEY"
