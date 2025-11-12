/**
 * Solana Utilities - Blockchain Interactions
 *
 * Handles connections, transactions, and verification for Solana payments
 * Supports network switching between Surfpool (local), Devnet, and Mainnet
 */

import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
} from '@solana/web3.js';
import {
  getOrCreateAssociatedTokenAccount,
  createTransferInstruction,
  TOKEN_PROGRAM_ID,
  getAccount,
} from '@solana/spl-token';
import bs58 from 'bs58';
import fs from 'fs';
import path from 'path';
import { getNetworkConfig, getCurrentNetwork } from './network-config';
import type { TransactionVerificationResult } from './types';

// ============================================================================
// Connection Management
// ============================================================================

let connectionInstance: Connection | null = null;

/**
 * Get Solana RPC connection (singleton)
 * Auto-switches based on NEXT_PUBLIC_NETWORK environment variable
 */
export function getConnection(): Connection {
  if (!connectionInstance) {
    const config = getNetworkConfig();
    connectionInstance = new Connection(config.rpcUrl, {
      commitment: 'confirmed',
      wsEndpoint: config.wsUrl,
    });

    console.log(`🔗 Solana connection established: ${config.displayName}`);
    console.log(`   RPC: ${config.rpcUrl}`);
  }

  return connectionInstance;
}

/**
 * Reset connection (useful when switching networks)
 */
export function resetConnection(): void {
  connectionInstance = null;
}

// ============================================================================
// Wallet Management
// ============================================================================

let facilitatorKeypairInstance: Keypair | null = null;

/**
 * Load facilitator keypair from environment variable or file
 *
 * Priority:
 * 1. FACILITATOR_PRIVATE_KEY env var (base58 encoded secret key)
 * 2. Wallet file at WALLET_PATH (defaults to wallets/facilitator.json)
 *
 * For Vercel deployment, use environment variable.
 * For local dev, use wallet file.
 */
export function getFacilitatorKeypair(): Keypair {
  if (facilitatorKeypairInstance) {
    return facilitatorKeypairInstance;
  }

  try {
    // Try environment variable first (for Vercel/production)
    const envPrivateKey = process.env.FACILITATOR_PRIVATE_KEY;

    if (envPrivateKey) {
      // Decode base58 private key
      const secretKey = bs58.decode(envPrivateKey);
      facilitatorKeypairInstance = Keypair.fromSecretKey(secretKey);

      const network = getCurrentNetwork();
      console.log(`🔐 Facilitator wallet loaded from env var (${network})`);
      console.log(`   Address: ${facilitatorKeypairInstance.publicKey.toBase58()}`);

      return facilitatorKeypairInstance;
    }

    // Fall back to file-based wallet (for local dev)
    const walletPath = process.env.WALLET_PATH || 'wallets/facilitator.json';
    const absolutePath = path.resolve(process.cwd(), walletPath);

    if (!fs.existsSync(absolutePath)) {
      throw new Error(
        `Facilitator wallet not found!\n` +
          `For production: Set FACILITATOR_PRIVATE_KEY env var (base58 encoded)\n` +
          `For local dev: Run: solana-keygen new --outfile ${walletPath} --no-bip39-passphrase`
      );
    }

    const walletData = fs.readFileSync(absolutePath, 'utf8');
    const secretKey = Uint8Array.from(JSON.parse(walletData));
    facilitatorKeypairInstance = Keypair.fromSecretKey(secretKey);

    const network = getCurrentNetwork();
    console.log(`🔐 Facilitator wallet loaded from file (${network})`);
    console.log(`   Address: ${facilitatorKeypairInstance.publicKey.toBase58()}`);

    return facilitatorKeypairInstance;
  } catch (error) {
    console.error('❌ Failed to load facilitator wallet:', error);
    throw new Error(`Wallet loading failed: ${error}`);
  }
}

/**
 * Get facilitator public key
 */
export function getFacilitatorPublicKey(): PublicKey {
  return getFacilitatorKeypair().publicKey;
}

// ============================================================================
// Token Mints
// ============================================================================

/**
 * Get USDC mint for current network
 */
export function getUSDCMint(): PublicKey {
  const config = getNetworkConfig();
  return config.usdcMint;
}

/**
 * Get Phantom CASH mint for current network
 */
export function getCASHMint(): PublicKey {
  const config = getNetworkConfig();
  return config.cashMint;
}

/**
 * Get token mint by address string
 */
export function getTokenMint(address: string): PublicKey {
  return new PublicKey(address);
}

// ============================================================================
// Transaction Verification
// ============================================================================

/**
 * Verify a transaction signature on Solana
 * Checks if transaction exists, succeeded, and matches expected payment details
 */
export async function verifyTransaction(
  signature: string,
  expectedRecipient: string,
  expectedAmount: string
): Promise<TransactionVerificationResult> {
  const connection = getConnection();

  try {
    // Fetch transaction
    const tx = await connection.getTransaction(signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });

    if (!tx) {
      return {
        isValid: false,
        reason: 'Transaction not found on blockchain',
      };
    }

    // Check if transaction succeeded
    if (tx.meta?.err) {
      return {
        isValid: false,
        reason: `Transaction failed: ${JSON.stringify(tx.meta.err)}`,
      };
    }

    // Parse token balances to verify transfer
    const preBalances = tx.meta?.preTokenBalances || [];
    const postBalances = tx.meta?.postTokenBalances || [];

    // Find recipient's token account change
    const recipientPubkey = expectedRecipient;
    let transferFound = false;
    let actualAmount = '0';
    let sender = '';

    for (const post of postBalances) {
      const pre = preBalances.find((p) => p.accountIndex === post.accountIndex);

      if (!pre) continue;

      const preAmount = BigInt(pre.uiTokenAmount.amount);
      const postAmount = BigInt(post.uiTokenAmount.amount);
      const change = postAmount - preAmount;

      // Check if this is the expected transfer
      if (post.owner === recipientPubkey && change > BigInt(0)) {
        transferFound = true;
        actualAmount = change.toString();

        // Find sender (account that decreased)
        for (const preBal of preBalances) {
          const postBal = postBalances.find((p) => p.accountIndex === preBal.accountIndex);
          if (postBal) {
            const senderPreAmount = BigInt(preBal.uiTokenAmount.amount);
            const senderPostAmount = BigInt(postBal.uiTokenAmount.amount);
            const senderChange = senderPostAmount - senderPreAmount;
            if (senderChange < BigInt(0)) {
              sender = preBal.owner || '';
              break;
            }
          }
        }
        break;
      }
    }

    if (!transferFound) {
      return {
        isValid: false,
        reason: 'No token transfer found to expected recipient',
      };
    }

    // Verify amount matches (allow exact match)
    if (actualAmount !== expectedAmount) {
      return {
        isValid: false,
        reason: `Amount mismatch: expected ${expectedAmount}, got ${actualAmount}`,
      };
    }

    // Success!
    return {
      isValid: true,
      details: {
        sender,
        recipient: recipientPubkey,
        amount: actualAmount,
        timestamp: tx.blockTime || Date.now() / 1000,
        slot: tx.slot,
      },
    };
  } catch (error) {
    console.error('Transaction verification error:', error);
    return {
      isValid: false,
      reason: `Verification error: ${error}`,
    };
  }
}

/**
 * Check if transaction exists (simpler check, doesn't verify amount)
 */
export async function transactionExists(signature: string): Promise<boolean> {
  const connection = getConnection();

  try {
    const status = await connection.getSignatureStatus(signature);
    return status.value !== null;
  } catch {
    return false;
  }
}

// ============================================================================
// Token Transfers
// ============================================================================

/**
 * Transfer SPL tokens (USDC, CASH, etc.)
 *
 * @param toAddress - Recipient wallet address
 * @param amountInAtomicUnits - Amount in smallest token units (e.g., 1000000 = 1 USDC)
 * @param tokenMint - Token mint address (defaults to USDC)
 * @returns Transaction signature
 */
export async function transferTokens(
  toAddress: string,
  amountInAtomicUnits: string,
  tokenMint?: string
): Promise<string> {
  const connection = getConnection();
  const facilitator = getFacilitatorKeypair();
  const recipient = new PublicKey(toAddress);
  const mint = tokenMint ? new PublicKey(tokenMint) : getUSDCMint();
  const amount = BigInt(amountInAtomicUnits);

  try {
    console.log('💸 Initiating token transfer...');
    console.log(`   From: ${facilitator.publicKey.toBase58()}`);
    console.log(`   To: ${recipient.toBase58()}`);
    console.log(`   Amount: ${amountInAtomicUnits} (atomic units)`);
    console.log(`   Token: ${mint.toBase58()}`);

    // Get or create sender's token account
    const fromTokenAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      facilitator,
      mint,
      facilitator.publicKey
    );

    console.log(`   From Token Account: ${fromTokenAccount.address.toBase58()}`);

    // Get or create recipient's token account
    const toTokenAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      facilitator, // Facilitator pays for account creation
      mint,
      recipient
    );

    console.log(`   To Token Account: ${toTokenAccount.address.toBase58()}`);

    // Create transfer instruction
    const transferInstruction = createTransferInstruction(
      fromTokenAccount.address,
      toTokenAccount.address,
      facilitator.publicKey,
      amount,
      [],
      TOKEN_PROGRAM_ID
    );

    // Build transaction
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');

    const transaction = new Transaction({
      feePayer: facilitator.publicKey,
      blockhash,
      lastValidBlockHeight,
    }).add(transferInstruction);

    // Sign and send
    transaction.sign(facilitator);

    const signature = await connection.sendRawTransaction(transaction.serialize(), {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
    });

    console.log(`   Signature: ${signature}`);
    console.log('   Confirming...');

    // Confirm transaction
    await connection.confirmTransaction(
      {
        signature,
        blockhash,
        lastValidBlockHeight,
      },
      'confirmed'
    );

    console.log('✅ Transfer confirmed!');

    return signature;
  } catch (error) {
    console.error('❌ Transfer failed:', error);
    throw new Error(`Token transfer failed: ${error}`);
  }
}

/**
 * Transfer USDC (convenience wrapper)
 */
export async function transferUSDC(toAddress: string, amountInAtomicUnits: string): Promise<string> {
  return transferTokens(toAddress, amountInAtomicUnits, getUSDCMint().toBase58());
}

/**
 * Transfer Phantom CASH (convenience wrapper)
 */
export async function transferCASH(toAddress: string, amountInAtomicUnits: string): Promise<string> {
  return transferTokens(toAddress, amountInAtomicUnits, getCASHMint().toBase58());
}

// ============================================================================
// Account Queries
// ============================================================================

/**
 * Get SOL balance for an address
 */
export async function getSOLBalance(address: string): Promise<number> {
  const connection = getConnection();
  const pubkey = new PublicKey(address);
  const balance = await connection.getBalance(pubkey);
  return balance / 1e9; // Convert lamports to SOL
}

/**
 * Get token balance for an address
 */
export async function getTokenBalance(
  walletAddress: string,
  tokenMint: string
): Promise<{ balance: string; decimals: number }> {
  const connection = getConnection();
  const wallet = new PublicKey(walletAddress);
  const mint = new PublicKey(tokenMint);

  try {
    const tokenAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      getFacilitatorKeypair(), // Needed if account doesn't exist
      mint,
      wallet
    );

    const accountInfo = await getAccount(connection, tokenAccount.address);

    return {
      balance: accountInfo.amount.toString(),
      decimals: accountInfo.mint.toString() === mint.toString() ? 6 : 9, // Assume USDC/CASH have 6 decimals
    };
  } catch (error) {
    console.error('Failed to get token balance:', error);
    return { balance: '0', decimals: 6 };
  }
}

/**
 * Get facilitator's USDC balance
 */
export async function getFacilitatorUSDCBalance(): Promise<string> {
  const address = getFacilitatorPublicKey().toBase58();
  const { balance } = await getTokenBalance(address, getUSDCMint().toBase58());
  return balance;
}

// ============================================================================
// Historical Queries (Old Faithful / RPC)
// ============================================================================

/**
 * Get transaction signatures for an address
 * Used for payment history / Old Faithful integration
 */
export async function getTransactionSignatures(
  address: string,
  limit: number = 100
): Promise<
  Array<{
    signature: string;
    slot: number;
    timestamp: number | null;
    err: unknown;
  }>
> {
  const connection = getConnection();
  const pubkey = new PublicKey(address);

  try {
    const signatures = await connection.getSignaturesForAddress(pubkey, {
      limit,
    });

    return signatures.map((sig) => ({
      signature: sig.signature,
      slot: sig.slot,
      timestamp: sig.blockTime || null,
      err: sig.err,
    }));
  } catch (error) {
    console.error('Failed to fetch transaction signatures:', error);
    return [];
  }
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Convert USDC amount (human readable) to atomic units
 * Example: 1.5 USDC -> "1500000" (with 6 decimals)
 */
export function usdcToAtomicUnits(usdcAmount: number): string {
  return Math.floor(usdcAmount * 1_000_000).toString();
}

/**
 * Convert atomic units to USDC amount
 * Example: "1500000" -> 1.5 USDC
 */
export function atomicUnitsToUSDC(atomicUnits: string): number {
  return Number(atomicUnits) / 1_000_000;
}

/**
 * Format atomic units for display
 * Example: "1500000" -> "$1.50"
 */
export function formatUSDC(atomicUnits: string): string {
  const amount = atomicUnitsToUSDC(atomicUnits);
  return `$${amount.toFixed(2)}`;
}

/**
 * Validate Solana address
 */
export function isValidSolanaAddress(address: string): boolean {
  try {
    new PublicKey(address);
    return true;
  } catch {
    return false;
  }
}

/**
 * Truncate address for display
 * Example: "9xQeWvG816bUx..." -> "9xQeWvG...PusVFin"
 */
export function truncateAddress(address: string, chars: number = 6): string {
  if (address.length <= chars * 2) return address;
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

// ============================================================================
// Health Checks
// ============================================================================

/**
 * Check if Solana connection is healthy
 */
export async function healthCheck(): Promise<{
  healthy: boolean;
  network: string;
  rpcUrl: string;
  blockHeight?: number;
  error?: string;
}> {
  const connection = getConnection();
  const config = getNetworkConfig();

  try {
    // Get block height as health check (throws if RPC is unavailable)
    const blockHeight = await connection.getBlockHeight();

    return {
      healthy: true,
      network: config.name,
      rpcUrl: config.rpcUrl,
      blockHeight,
    };
  } catch (error) {
    return {
      healthy: false,
      network: config.name,
      rpcUrl: config.rpcUrl,
      error: String(error),
    };
  }
}

/**
 * Verify facilitator wallet has sufficient SOL for gas fees
 */
export async function checkFacilitatorBalance(): Promise<{
  sufficient: boolean;
  balance: number;
  message: string;
}> {
  try {
    const address = getFacilitatorPublicKey().toBase58();
    const balance = await getSOLBalance(address);

    const minBalance = 0.01; // Minimum 0.01 SOL recommended

    return {
      sufficient: balance >= minBalance,
      balance,
      message:
        balance >= minBalance
          ? `Facilitator has ${balance.toFixed(4)} SOL`
          : `⚠️ Low balance: ${balance.toFixed(4)} SOL (need at least ${minBalance})`,
    };
  } catch (error) {
    return {
      sufficient: false,
      balance: 0,
      message: `Failed to check balance: ${error}`,
    };
  }
}
