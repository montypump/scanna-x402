/**
 * x402 Signer Helper
 *
 * Creates proper @solana/signers KeyPairSigner instances for x402
 * Uses the official createKeyPairSignerFromBytes function to ensure compatibility
 */

import { createKeyPairSignerFromBytes } from '@solana/signers';
import type { TransactionSigner } from '@solana/signers';
import { Keypair } from '@solana/web3.js';
import fs from 'fs';
import path from 'path';

/**
 * Load facilitator keypair from file
 */
function loadFacilitatorKeypair(): Keypair {
  const walletPath = process.env.WALLET_PATH || 'wallets/facilitator.json';
  const absolutePath = path.isAbsolute(walletPath)
    ? walletPath
    : path.join(process.cwd(), walletPath);

  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Facilitator wallet not found at: ${absolutePath}`);
  }

  const secretKey = JSON.parse(fs.readFileSync(absolutePath, 'utf8'));
  return Keypair.fromSecretKey(Uint8Array.from(secretKey));
}

/**
 * Get x402-compatible signer for the facilitator
 *
 * Returns a proper TransactionPartialSigner that x402's verify/settle functions expect.
 * This uses @solana/signers' official createKeyPairSignerFromBytes, which is what x402
 * uses internally, ensuring 100% compatibility.
 */
export async function getFacilitatorSigner(): Promise<TransactionSigner> {
  const keypair = loadFacilitatorKeypair();

  // Create a proper KeyPairSigner using Solana's official method
  // This returns a TransactionPartialSigner that x402 will recognize
  // The keypair.secretKey is the full 64-byte array (32-byte private + 32-byte public)
  const signer = await createKeyPairSignerFromBytes(keypair.secretKey);

  return signer;
}

/**
 * Get facilitator public key (for logging/display)
 */
export async function getFacilitatorPublicKey(): Promise<string> {
  const signer = await getFacilitatorSigner();
  return signer.address;
}
