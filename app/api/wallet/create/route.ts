/**
 * POST /api/wallet/create
 *
 * Creates a Solana wallet for an AI agent using CDP Embedded Wallet API.
 * Falls back to deterministic mock wallets when CDP credentials are unavailable.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createAgentWallet } from '@/lib/cdp-wallets';
import type { CreateWalletResponse } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const { agentId, network } = body;

    // Validate agent ID
    if (!agentId || typeof agentId !== 'string') {
      return NextResponse.json(
        {
          error: 'Agent ID is required and must be a string',
        },
        { status: 400 }
      );
    }

    if (agentId.trim().length === 0) {
      return NextResponse.json(
        {
          error: 'Agent ID cannot be empty',
        },
        { status: 400 }
      );
    }

    if (agentId.length > 64) {
      return NextResponse.json(
        {
          error: 'Agent ID must be 64 characters or less',
        },
        { status: 400 }
      );
    }

    // Validate network (optional)
    const validNetworks = ['solana-devnet', 'solana-mainnet-beta', 'solana'];
    const targetNetwork = network || 'solana-devnet';

    if (!validNetworks.includes(targetNetwork)) {
      return NextResponse.json(
        {
          error: `Invalid network. Must be one of: ${validNetworks.join(', ')}`,
        },
        { status: 400 }
      );
    }

    console.log('\n📝 Wallet creation request:');
    console.log(`   Agent ID: ${agentId}`);
    console.log(`   Network: ${targetNetwork}`);

    // Create wallet
    const wallet = await createAgentWallet(agentId, targetNetwork);

    // Build response
    const response: CreateWalletResponse = {
      walletAddress: wallet.walletAddress,
      walletId: wallet.walletId,
      network: wallet.network,
      source: wallet.source,
      faucetTx: wallet.faucetSignature,
    };

    console.log('✅ Wallet creation successful:');
    console.log(`   Address: ${response.walletAddress}`);
    console.log(`   Source: ${response.source}`);
    if (response.faucetTx) {
      console.log(`   Faucet TX: ${response.faucetTx}`);
    }

    return NextResponse.json(response);
  } catch (error) {
    console.error('❌ Wallet creation error:', error);

    // Handle rate limiting
    if (error instanceof Error && error.message.includes('rate_limit')) {
      return NextResponse.json(
        {
          error: 'CDP rate limit exceeded. Please try again in a few minutes.',
          details: error.message,
        },
        { status: 503 }
      );
    }

    // Generic error
    return NextResponse.json(
      {
        error: `Wallet creation failed: ${error instanceof Error ? error.message : String(error)}`,
      },
      { status: 500 }
    );
  }
}

// Return 405 for non-POST requests
export async function GET() {
  return NextResponse.json(
    {
      error: 'Method not allowed. Use POST to create a wallet.',
    },
    { status: 405 }
  );
}
