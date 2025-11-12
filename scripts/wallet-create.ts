#!/usr/bin/env tsx

/**
 * CLI helper to create agent wallets via the facilitator API
 *
 * Usage:
 *   pnpm wallet:create -- --agent <agent-id> [--network <network>]
 *
 * Examples:
 *   pnpm wallet:create -- --agent claude-dev
 *   pnpm wallet:create -- --agent test-agent --network solana-mainnet-beta
 */

// ============================================================================
// Configuration
// ============================================================================

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';
const API_ENDPOINT = `${BASE_URL}/api/wallet/create`;

// ============================================================================
// CLI Argument Parsing
// ============================================================================

function parseCliArgs() {
  const args = process.argv.slice(2);
  let agentId: string | undefined;
  let network = 'solana-devnet';
  let help = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--agent' || arg === '-a') {
      agentId = args[++i];
    } else if (arg === '--network' || arg === '-n') {
      network = args[++i];
    }
  }

  return { agentId, network, help };
}

// ============================================================================
// Help Text
// ============================================================================

function printHelp() {
  console.log(`
┌─────────────────────────────────────────────────────────────┐
│  Scanna x402 - Wallet Creation CLI                │
└─────────────────────────────────────────────────────────────┘

Create a Solana wallet for an AI agent using CDP or deterministic mock.

USAGE:
  pnpm wallet:create -- --agent <agent-id> [--network <network>]

OPTIONS:
  --agent, -a     (required) Unique identifier for the agent
  --network, -n   (optional) Network: solana-devnet, solana-mainnet-beta
                  Default: solana-devnet
  --help, -h      Show this help message

EXAMPLES:
  # Create wallet for Claude agent (devnet)
  pnpm wallet:create -- --agent claude-dev

  # Create wallet for test agent (mainnet)
  pnpm wallet:create -- --agent test-agent --network solana-mainnet-beta

ENVIRONMENT:
  NEXT_PUBLIC_APP_URL  Base URL for facilitator API
                       Default: http://localhost:3001

CDP CREDENTIALS:
  If CDP credentials are configured in .env.local, a real CDP wallet
  will be created. Otherwise, a deterministic mock wallet is generated.

  Required env vars for real CDP wallets:
    - CDP_API_KEY_ID
    - CDP_API_KEY_SECRET
    - CDP_WALLET_SECRET

  Optional:
    - ENABLE_CDP_FAUCET=true  (request SOL from faucet on devnet)
`);
}

// ============================================================================
// Wallet Creation
// ============================================================================

interface CreateWalletResponse {
  walletAddress: string;
  walletId: string;
  network: string;
  source: 'cdp' | 'mock';
  faucetTx?: string;
}

async function createWallet(agentId: string, network: string): Promise<CreateWalletResponse> {
  console.log(`\n🚀 Creating wallet for agent: ${agentId}`);
  console.log(`   Network: ${network}`);
  console.log(`   Endpoint: ${API_ENDPOINT}\n`);

  try {
    const response = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        agentId,
        network,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`HTTP ${response.status}: ${errorData.error || response.statusText}`);
    }

    const data: CreateWalletResponse = await response.json();
    return data;
  } catch (error) {
    if (error instanceof Error && error.message.includes('ECONNREFUSED')) {
      throw new Error(
        `Cannot connect to facilitator at ${BASE_URL}\n` +
          `   Make sure the dev server is running: pnpm dev`
      );
    }
    throw error;
  }
}

// ============================================================================
// Pretty Print Results
// ============================================================================

function printResult(wallet: CreateWalletResponse) {
  const sourceLabel = wallet.source === 'cdp' ? '🏦 CDP' : '🔧 Mock (Deterministic)';
  const explorerUrl =
    wallet.network === 'solana-devnet'
      ? `https://explorer.solana.com/address/${wallet.walletAddress}?cluster=devnet`
      : `https://explorer.solana.com/address/${wallet.walletAddress}`;

  console.log('\n✅ Wallet Created Successfully!\n');
  console.log('─────────────────────────────────────────────────────────');
  console.log(`  Address:    ${wallet.walletAddress}`);
  console.log(`  Wallet ID:  ${wallet.walletId}`);
  console.log(`  Network:    ${wallet.network}`);
  console.log(`  Source:     ${sourceLabel}`);

  if (wallet.faucetTx) {
    console.log(`  Faucet TX:  ${wallet.faucetTx}`);
    const faucetExplorer =
      wallet.network === 'solana-devnet'
        ? `https://explorer.solana.com/tx/${wallet.faucetTx}?cluster=devnet`
        : `https://explorer.solana.com/tx/${wallet.faucetTx}`;
    console.log(`  Faucet:     ${faucetExplorer}`);
  }

  console.log(`  Explorer:   ${explorerUrl}`);
  console.log('─────────────────────────────────────────────────────────\n');

  if (wallet.source === 'mock') {
    console.log('ℹ️  This is a deterministic mock wallet (CDP credentials not configured).');
    console.log('   The same agent ID will always generate the same address.');
    console.log('   To use real CDP wallets, set CDP env vars in .env.local\n');
  }
}

// ============================================================================
// Main
// ============================================================================

async function main() {
  const args = parseCliArgs();

  if (!args) {
    printHelp();
    process.exit(1);
  }

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  if (!args.agentId) {
    console.error('❌ Error: --agent argument is required\n');
    printHelp();
    process.exit(1);
  }

  try {
    const wallet = await createWallet(args.agentId, args.network);
    printResult(wallet);
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Wallet creation failed:');
    console.error(`   ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }
}

main();
