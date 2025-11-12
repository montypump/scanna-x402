/**
 * CDP Embedded Wallet Integration
 *
 * Creates Solana wallets for AI agents using Coinbase CDP API.
 * Falls back to deterministic mock wallets when CDP credentials are unavailable.
 */

import { Keypair } from '@solana/web3.js';
import { createHash } from 'crypto';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';

// ============================================================================
// Types
// ============================================================================

export interface AgentWallet {
  /** Blockchain address */
  walletAddress: string;

  /** CDP wallet ID or mock identifier */
  walletId: string;

  /** Network (solana-devnet, solana-mainnet-beta, etc.) */
  network: string;

  /** Source: 'cdp' for real wallets, 'mock' for deterministic fallback */
  source: 'cdp' | 'mock';

  /** Optional faucet transaction signature (if faucet was requested) */
  faucetSignature?: string;
}

// ============================================================================
// CDP Detection
// ============================================================================

/**
 * Check if CDP credentials are configured
 */
function isCDPConfigured(): boolean {
  return !!(
    process.env.CDP_API_KEY_ID &&
    process.env.CDP_API_KEY_SECRET &&
    process.env.CDP_WALLET_SECRET
  );
}

// ============================================================================
// Mock Wallet Generation
// ============================================================================

/**
 * Create a deterministic mock wallet from agent ID
 * Uses SHA256(agentId) as the seed for keypair generation
 */
function createMockWallet(agentId: string, network: string): AgentWallet {
  console.log(`🔧 Creating deterministic mock wallet for agent: ${agentId}`);

  // Generate deterministic seed from agent ID
  const hash = createHash('sha256').update(agentId).digest();
  const seed = new Uint8Array(hash.slice(0, 32)); // Use first 32 bytes as seed

  // Create keypair from seed
  const keypair = Keypair.fromSeed(seed);
  const address = keypair.publicKey.toBase58();

  console.log(`✅ Mock wallet created: ${address}`);

  return {
    walletAddress: address,
    walletId: `mock-${agentId}`,
    network,
    source: 'mock',
  };
}

// ============================================================================
// CDP Wallet Creation
// ============================================================================

/**
 * Create a wallet using Coinbase CDP API
 */
async function createCDPWallet(agentId: string, network: string): Promise<AgentWallet> {
  console.log(`🏦 Creating CDP wallet for agent: ${agentId}`);

  try {
    // Dynamically import CDP SDK (only when needed)
    const { CdpClient } = await import('@coinbase/cdp-sdk');

    // Initialize CDP client (auto-reads env vars)
    const cdp = new CdpClient();

    // Create Solana account
    console.log('   Requesting new Solana account from CDP...');
    const account = await cdp.solana.createAccount({
      name: `agent-${agentId}`,
    });

    const address = account.address;
    console.log(`✅ CDP wallet created: ${address}`);

    let faucetSignature: string | undefined;

    // Request faucet if enabled (devnet only)
    if (process.env.ENABLE_CDP_FAUCET === 'true' && network.includes('devnet')) {
      console.log('   Requesting SOL from CDP faucet (with retry)...');

      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const faucetResponse = await cdp.solana.requestFaucet({
            address,
            token: 'sol', // Required for Solana devnet
          });

          faucetSignature = faucetResponse.signature;
          console.log(`✅ Faucet request successful: ${faucetSignature}`);
          break;
        } catch (faucetError: unknown) {
          if (attempt === 3) {
            const errorMessage = faucetError instanceof Error ? faucetError.message : String(faucetError);
            console.warn(`⚠️ Faucet request failed after 3 attempts:`, errorMessage);
          } else {
            console.log(`   Faucet attempt ${attempt} failed, retrying...`);
            await new Promise((resolve) => setTimeout(resolve, 2000 * attempt)); // Exponential backoff
          }
        }
      }
    }

    return {
      walletAddress: address,
      walletId: address, // CDP account doesn't expose id, use address
      network,
      source: 'cdp',
      faucetSignature,
    };
  } catch (error) {
    console.error('❌ CDP wallet creation failed:', error);
    throw new Error(`CDP wallet creation failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// ============================================================================
// Supabase Persistence
// ============================================================================

/**
 * Persist agent wallet to Supabase
 */
async function persistWallet(agentId: string, wallet: AgentWallet): Promise<void> {
  if (!isSupabaseConfigured()) {
    console.log('⚠️ Supabase not configured, skipping wallet persistence');
    return;
  }

  try {
    const client = getSupabaseClient();
    if (!client) {
      throw new Error('Supabase client unavailable');
    }

    const { error } = await client.from('agent_wallets').insert({
      agent_id: agentId,
      wallet_id: wallet.walletId,
      address: wallet.walletAddress,
      network: wallet.network,
      source: wallet.source,
    });

    if (error) {
      console.warn('⚠️ Failed to persist wallet to Supabase:', error.message);
    } else {
      console.log('💾 Wallet persisted to Supabase');
    }
  } catch (error) {
    console.warn('⚠️ Supabase persistence error:', error);
  }
}

// ============================================================================
// Public API
// ============================================================================

/**
 * Create an agent wallet (CDP or deterministic mock)
 *
 * Behavior:
 * - If CDP credentials present: Creates real CDP wallet with optional faucet
 * - If CDP missing: Creates deterministic mock wallet (same agentId → same address)
 * - Persists to Supabase if configured
 *
 * @param agentId - Unique identifier for the agent
 * @param network - Network to create wallet on (default: solana-devnet)
 * @returns Agent wallet details
 */
export async function createAgentWallet(
  agentId: string,
  network: string = 'solana-devnet'
): Promise<AgentWallet> {
  // Validate agent ID
  if (!agentId || agentId.trim().length === 0) {
    throw new Error('Agent ID is required');
  }

  if (agentId.length > 64) {
    throw new Error('Agent ID must be 64 characters or less');
  }

  console.log(`\n🤖 Creating wallet for agent: ${agentId}`);
  console.log(`   Network: ${network}`);

  // Check if CDP is configured
  const useCDP = isCDPConfigured();
  console.log(`   CDP configured: ${useCDP}`);

  let wallet: AgentWallet;

  if (useCDP) {
    // Use real CDP wallet
    wallet = await createCDPWallet(agentId, network);
  } else {
    // Use deterministic mock wallet
    wallet = createMockWallet(agentId, network);
  }

  // Persist to Supabase
  await persistWallet(agentId, wallet);

  return wallet;
}

/**
 * List wallets for an agent (from Supabase)
 */
export async function listAgentWallets(agentId: string): Promise<AgentWallet[]> {
  if (!isSupabaseConfigured()) {
    console.log('⚠️ Supabase not configured, cannot list wallets');
    return [];
  }

  try {
    const client = getSupabaseClient();
    if (!client) {
      return [];
    }

    const { data, error } = await client
      .from('agent_wallets')
      .select('*')
      .eq('agent_id', agentId)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('⚠️ Failed to list wallets from Supabase:', error.message);
      return [];
    }

    return (data || []).map((row) => ({
      walletAddress: row.address,
      walletId: row.wallet_id || '',
      network: row.network,
      source: row.source as 'cdp' | 'mock',
    }));
  } catch (error) {
    console.warn('⚠️ Error listing wallets:', error);
    return [];
  }
}
