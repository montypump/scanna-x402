/**
 * GET /api/supported
 *
 * Returns list of payment schemes and networks the facilitator supports
 * Used by clients to discover capabilities
 *
 * Returns x402-compatible network identifiers (simplified format)
 */

import { NextResponse } from 'next/server';
import { getCanonicalNetwork } from '@/lib/network-config';
import { getFacilitatorPublicKey } from '@/lib/x402-signer';
import type { SupportedResponse } from '@/lib/types';

/**
 * Map canonical Solana network to x402 format
 * x402-next expects "solana" not "solana-mainnet-beta"
 */
function toX402NetworkFormat(canonicalNetwork: string): string {
  if (canonicalNetwork === 'solana-mainnet-beta') {
    return 'solana';
  }
  return canonicalNetwork; // solana-devnet stays the same
}

export async function GET() {
  // Get canonical network identifier (used internally)
  const canonicalNetwork = getCanonicalNetwork();

  // Convert to x402 format for protocol compliance
  const x402Network = toX402NetworkFormat(canonicalNetwork);

  // Get facilitator public key - x402-next middleware requires this
  const feePayer = await getFacilitatorPublicKey();

  const response: SupportedResponse = {
    kinds: [
      {
        scheme: 'exact',
        network: x402Network,
        extra: {
          feePayer,
        },
      },
    ],
  };

  console.log('📋 Supported schemes requested:');
  console.log(`   Internal network: ${canonicalNetwork}`);
  console.log(`   x402 network: ${x402Network}`);
  console.log(`   Scheme: exact`);
  console.log(`   Fee payer: ${feePayer}`);

  return NextResponse.json(response);
}
