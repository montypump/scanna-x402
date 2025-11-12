/**
 * Startup Validation Checks
 *
 * Validates critical configuration on app startup
 * FAILS FAST with clear error messages if configuration is invalid
 *
 * This prevents silent failures and forces proper setup
 *
 * Note: This module has two versions:
 * - runStartupChecksLite() - Edge Runtime compatible (for middleware)
 * - runStartupChecks() - Full validation with Node.js APIs (for API routes)
 */

import { PublicKey } from '@solana/web3.js';
import { existsSync } from 'fs';
import { resolve } from 'path';

// Template address that should NOT be used in production
const TEMPLATE_RECEIVER_ADDRESS = 'CmGgLQL36Y9ubtTsy2zmE46TAxwCBm66onZmPPhUWNqv';

/**
 * Validation error class for startup failures
 */
export class StartupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StartupValidationError';
  }
}

/**
 * Validate receiver address configuration
 * FAILS if address is template or invalid
 */
function validateReceiverAddress(): void {
  const receiverAddress = process.env.NEXT_PUBLIC_RECEIVER_ADDRESS;

  if (!receiverAddress) {
    throw new StartupValidationError(
      'NEXT_PUBLIC_RECEIVER_ADDRESS is not set!\n' +
        'Set this in .env.local to your Solana wallet address.\n' +
        'Example: NEXT_PUBLIC_RECEIVER_ADDRESS=YourWalletAddressHere'
    );
  }

  // Check if using template address
  if (receiverAddress === TEMPLATE_RECEIVER_ADDRESS) {
    throw new StartupValidationError(
      `❌ RECEIVER ADDRESS IS STILL THE TEMPLATE!\n\n` +
        `Current value: ${receiverAddress}\n\n` +
        `This is the example address from documentation.\n` +
        `You MUST update NEXT_PUBLIC_RECEIVER_ADDRESS in .env.local\n` +
        `to YOUR OWN Solana wallet address where you want to receive payments.\n\n` +
        `To fix:\n` +
        `1. Open .env.local\n` +
        `2. Replace the receiver address with your wallet address\n` +
        `3. Restart the dev server\n\n` +
        `Example: NEXT_PUBLIC_RECEIVER_ADDRESS=YourActualWalletAddressHere`
    );
  }

  // Validate Solana address format
  try {
    new PublicKey(receiverAddress);
  } catch (error) {
    throw new StartupValidationError(
      `❌ INVALID RECEIVER ADDRESS!\n\n` +
        `Current value: ${receiverAddress}\n\n` +
        `This is not a valid Solana address.\n` +
        `Error: ${error}\n\n` +
        `To fix:\n` +
        `1. Open .env.local\n` +
        `2. Set NEXT_PUBLIC_RECEIVER_ADDRESS to a valid Solana wallet address\n` +
        `3. Restart the dev server`
    );
  }

  console.log(`✅ Receiver address validated: ${receiverAddress}`);
}

/**
 * Validate facilitator wallet exists (Node.js only - uses fs)
 * Checks both environment variable and file-based wallet
 */
function validateFacilitatorWallet(): void {
  const privateKeyEnv = process.env.FACILITATOR_PRIVATE_KEY;
  const walletPath = process.env.WALLET_PATH || 'wallets/facilitator.json';
  const absolutePath = resolve(process.cwd(), walletPath);

  // Check if either env var or file exists
  if (!privateKeyEnv && !existsSync(absolutePath)) {
    throw new StartupValidationError(
      `❌ FACILITATOR WALLET NOT FOUND!\n\n` +
        `Neither environment variable nor wallet file exists:\n` +
        `  - FACILITATOR_PRIVATE_KEY env var: NOT SET\n` +
        `  - Wallet file: ${absolutePath} (NOT FOUND)\n\n` +
        `For local development:\n` +
        `  Run: pnpm wallet:setup\n` +
        `  This will generate a wallet and update .env.local automatically\n\n` +
        `For production (Vercel):\n` +
        `  Set FACILITATOR_PRIVATE_KEY environment variable\n` +
        `  (base58-encoded private key)`
    );
  }

  if (privateKeyEnv) {
    console.log('✅ Facilitator wallet: Environment variable (production mode)');
  } else {
    console.log(`✅ Facilitator wallet: File-based (${walletPath})`);
  }
}

/**
 * Validate facilitator wallet (lite version - no fs check)
 * Only checks environment variable
 */
function validateFacilitatorWalletLite(): void {
  const privateKeyEnv = process.env.FACILITATOR_PRIVATE_KEY;
  const walletPath = process.env.WALLET_PATH;

  // In Edge Runtime, we can only check env var
  if (!privateKeyEnv && !walletPath) {
    throw new StartupValidationError(
      `❌ FACILITATOR WALLET NOT CONFIGURED!\n\n` +
        `For production (Vercel):\n` +
        `  Set FACILITATOR_PRIVATE_KEY environment variable\n\n` +
        `For local development:\n` +
        `  Set WALLET_PATH environment variable`
    );
  }
}

/**
 * Validate network configuration
 */
function validateNetwork(): void {
  const network = process.env.NEXT_PUBLIC_NETWORK;

  if (!network) {
    throw new StartupValidationError(
      `❌ NEXT_PUBLIC_NETWORK is not set!\n\n` +
        `Set this in .env.local to either:\n` +
        `  - solana-devnet (for testing)\n` +
        `  - solana-mainnet-beta (for production)\n\n` +
        `Example: NEXT_PUBLIC_NETWORK=solana-mainnet-beta`
    );
  }

  // Validate network identifier (accept both canonical and x402 format)
  const validNetworks = ['solana-devnet', 'solana-mainnet-beta', 'solana'];
  if (!validNetworks.includes(network)) {
    throw new StartupValidationError(
      `❌ INVALID NETWORK IDENTIFIER!\n\n` +
        `Current value: ${network}\n\n` +
        `Must use canonical Solana network identifiers:\n` +
        `  - solana-devnet (for testing)\n` +
        `  - solana-mainnet-beta (for production)\n\n` +
        `NOTE: Do NOT use 'local', 'devnet', or 'mainnet'.\n` +
        `Use SURFPOOL_MODE=true to redirect to local Surfpool.\n\n` +
        `To fix:\n` +
        `1. Open .env.local\n` +
        `2. Set NEXT_PUBLIC_NETWORK=solana-mainnet-beta\n` +
        `3. Set SURFPOOL_MODE=true (for local dev)\n` +
        `4. Restart the dev server`
    );
  }

  const surfpoolMode = process.env.SURFPOOL_MODE === 'true';
  console.log(`✅ Network: ${network}${surfpoolMode ? ' (Surfpool mode)' : ''}`);
}

/**
 * Validate facilitator URL configuration
 */
function validateFacilitatorUrl(): void {
  const facilitatorUrl = process.env.NEXT_PUBLIC_FACILITATOR_URL;

  if (!facilitatorUrl) {
    throw new StartupValidationError(
      `❌ NEXT_PUBLIC_FACILITATOR_URL is not set!\n\n` +
        `Set this in .env.local to your API endpoint:\n` +
        `  - Local: http://localhost:3001/api\n` +
        `  - Production: https://your-domain.vercel.app/api\n\n` +
        `Example: NEXT_PUBLIC_FACILITATOR_URL=http://localhost:3001/api`
    );
  }

  console.log(`✅ Facilitator URL: ${facilitatorUrl}`);
}

/**
 * Check Scanna Intent Gateway configuration (warning only, not a failure)
 */
function checkScannaGateway(): void {
  const gatewayUrl = process.env.SCANNA_GATEWAY_BASE_URL;
  const apiKey = process.env.SCANNA_API_KEY;

  if (!gatewayUrl) {
    console.log('⚠️  Scanna Gateway URL not configured - using deterministic mock data');
    console.log('   Set SCANNA_GATEWAY_BASE_URL to enable Gateway integration');
    console.log('   Mock data is production-quality and safe for demos/testing');
  } else {
    console.log(`✅ Scanna Gateway URL: ${gatewayUrl}`);
    if (apiKey) {
      console.log(`✅ Scanna API Key: Set (${apiKey.length} characters)`);
    } else {
      console.log('   Scanna API Key: Not set (Gateway may not require authentication)');
    }
    console.log('   Note: Will fall back to mock data if Gateway fails');
  }
}

/**
 * Run all startup validation checks
 * Call this from app initialization (app/layout.tsx or middleware.ts)
 *
 * FAILS FAST with clear error messages if any check fails
 *
 * Skips validation during build time (process.env.NODE_ENV === undefined)
 */
export function runStartupChecks(): void {
  // Skip validation during build time
  if (typeof process.env.NODE_ENV === 'undefined' || process.env.NEXT_PHASE === 'phase-production-build') {
    console.log('⏭️ Skipping startup checks (build time)');
    return;
  }

  console.log('\n🔍 Running startup validation checks...\n');

  try {
    validateNetwork();
    validateReceiverAddress();
    validateFacilitatorWallet();
    validateFacilitatorUrl();
    checkScannaGateway();

    console.log('\n✅ All startup checks passed!\n');
  } catch (error) {
    if (error instanceof StartupValidationError) {
      console.error('\n' + error.message + '\n');
      throw error; // Re-throw to stop app startup
    }
    throw error;
  }
}

/**
 * Optional: Run checks only in development
 * Use this if you want to skip validation in production
 */
export function runStartupChecksInDev(): void {
  if (process.env.NODE_ENV === 'development') {
    runStartupChecks();
  } else {
    console.log('⏭️ Skipping startup checks (production mode)');
  }
}

/**
 * Run lightweight startup checks (Edge Runtime compatible)
 * Call this from middleware.ts
 *
 * Validates only environment variables (no filesystem access)
 * FAILS FAST with clear error messages if any check fails
 */
export function runStartupChecksLite(): void {
  console.log('\n🔍 Running startup validation (lite mode)...\n');

  try {
    validateNetwork();
    validateReceiverAddress();
    validateFacilitatorWalletLite();
    validateFacilitatorUrl();
    checkScannaGateway();

    console.log('\n✅ All startup checks passed!\n');
  } catch (error) {
    if (error instanceof StartupValidationError) {
      console.error('\n' + error.message + '\n');
      throw error; // Re-throw to stop app startup
    }
    throw error;
  }
}
