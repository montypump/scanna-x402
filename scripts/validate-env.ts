#!/usr/bin/env tsx
/**
 * Environment Variable Validation Script
 *
 * Validates critical environment variables before starting the dev server.
 * Catches common misconfigurations early with actionable error messages.
 *
 * Usage: pnpm validate:env
 */

import { PublicKey } from '@solana/web3.js';
import { existsSync } from 'fs';
import { resolve } from 'path';
import dotenv from 'dotenv';
import dotenvExpand from 'dotenv-expand';

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  bold: '\x1b[1m',
};

// Template addresses that should NOT be used in production
const TEMPLATE_ADDRESSES = [
  'CmGgLQL36Y9ubtTsy2zmE46onZmPPhUWNqv', // Sample address from lib/startup-checks.ts
  'REPLACE_WITH_YOUR_SOLANA_RECEIVER_ADDRESS', // Placeholder from .env.example
  'YourWalletAddressHere',
  'YOUR_WALLET_ADDRESS',
];

interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Check if .env.local exists
 */
function checkEnvFileExists(): boolean {
  const envPath = resolve(process.cwd(), '.env.local');
  return existsSync(envPath);
}

/**
 * Validate NEXT_PUBLIC_RECEIVER_ADDRESS
 */
function validateReceiverAddress(): ValidationResult {
  const result: ValidationResult = { valid: true, errors: [], warnings: [] };
  const receiverAddress = process.env.NEXT_PUBLIC_RECEIVER_ADDRESS;

  if (!receiverAddress) {
    result.valid = false;
    result.errors.push(
      `${colors.red}${colors.bold}NEXT_PUBLIC_RECEIVER_ADDRESS is not set!${colors.reset}\n` +
        `  Set this in .env.local to your Solana wallet address.\n` +
        `  Example: NEXT_PUBLIC_RECEIVER_ADDRESS=YourActualWalletAddress`
    );
    return result;
  }

  // Check if using template address
  if (TEMPLATE_ADDRESSES.includes(receiverAddress)) {
    result.valid = false;
    result.errors.push(
      `${colors.red}${colors.bold}RECEIVER ADDRESS IS STILL A TEMPLATE!${colors.reset}\n` +
        `  Current value: ${receiverAddress}\n` +
        `  You MUST update NEXT_PUBLIC_RECEIVER_ADDRESS in .env.local\n` +
        `  to YOUR OWN Solana wallet address.\n\n` +
        `  Quick fix: Run ${colors.blue}pnpm wallet:setup${colors.reset}`
    );
    return result;
  }

  // Validate Solana address format
  try {
    new PublicKey(receiverAddress);
  } catch (error) {
    result.valid = false;
    result.errors.push(
      `${colors.red}${colors.bold}INVALID RECEIVER ADDRESS!${colors.reset}\n` +
        `  Current value: ${receiverAddress}\n` +
        `  This is not a valid Solana address.\n` +
        `  Error: ${error}\n\n` +
        `  Quick fix: Run ${colors.blue}pnpm wallet:setup${colors.reset}`
    );
    return result;
  }

  return result;
}

/**
 * Validate NEXT_PUBLIC_NETWORK
 */
function validateNetwork(): ValidationResult {
  const result: ValidationResult = { valid: true, errors: [], warnings: [] };
  const network = process.env.NEXT_PUBLIC_NETWORK;

  if (!network) {
    result.valid = false;
    result.errors.push(
      `${colors.red}${colors.bold}NEXT_PUBLIC_NETWORK is not set!${colors.reset}\n` +
        `  Set this in .env.local to either:\n` +
        `    - solana-devnet (for testing)\n` +
        `    - solana-mainnet-beta (for production)\n\n` +
        `  Example: NEXT_PUBLIC_NETWORK=solana-devnet`
    );
    return result;
  }

  // Validate network identifier
  const validNetworks = ['solana-devnet', 'solana-mainnet-beta', 'solana'];
  if (!validNetworks.includes(network)) {
    result.valid = false;
    result.errors.push(
      `${colors.red}${colors.bold}INVALID NETWORK IDENTIFIER!${colors.reset}\n` +
        `  Current value: ${network}\n` +
        `  Must use canonical Solana network identifiers:\n` +
        `    - solana-devnet (for testing)\n` +
        `    - solana-mainnet-beta (for production)\n\n` +
        `  NOTE: Do NOT use 'local', 'devnet', or 'mainnet'.\n` +
        `  Use SURFPOOL_MODE=true to redirect to local Surfpool.`
    );
    return result;
  }

  return result;
}

/**
 * Validate NEXT_PUBLIC_FACILITATOR_URL
 */
function validateFacilitatorUrl(): ValidationResult {
  const result: ValidationResult = { valid: true, errors: [], warnings: [] };
  const facilitatorUrl = process.env.NEXT_PUBLIC_FACILITATOR_URL;

  if (!facilitatorUrl) {
    result.valid = false;
    result.errors.push(
      `${colors.red}${colors.bold}NEXT_PUBLIC_FACILITATOR_URL is not set!${colors.reset}\n` +
        `  Set this in .env.local to your API endpoint:\n` +
        `    - Local: http://localhost:3001/api\n` +
        `    - Production: https://your-domain.vercel.app/api\n\n` +
        `  Example: NEXT_PUBLIC_FACILITATOR_URL=http://localhost:3001/api`
    );
    return result;
  }

  // Validate URL format
  try {
    new URL(facilitatorUrl);
  } catch (error) {
    result.valid = false;
    result.errors.push(
      `${colors.red}${colors.bold}INVALID FACILITATOR_URL FORMAT!${colors.reset}\n` +
        `  Current value: ${facilitatorUrl}\n` +
        `  Must be a valid URL (http:// or https://)\n` +
        `  Error: ${error}`
    );
    return result;
  }

  return result;
}

/**
 * Validate facilitator wallet configuration
 */
function validateFacilitatorWallet(): ValidationResult {
  const result: ValidationResult = { valid: true, errors: [], warnings: [] };
  const privateKeyEnv = process.env.FACILITATOR_PRIVATE_KEY;
  const walletPath = process.env.WALLET_PATH || 'wallets/facilitator.json';
  const absolutePath = resolve(process.cwd(), walletPath);

  // Check if either env var or file exists
  if (!privateKeyEnv && !existsSync(absolutePath)) {
    result.valid = false;
    result.errors.push(
      `${colors.red}${colors.bold}FACILITATOR WALLET NOT FOUND!${colors.reset}\n` +
        `  Neither environment variable nor wallet file exists:\n` +
        `    - FACILITATOR_PRIVATE_KEY env var: NOT SET\n` +
        `    - Wallet file: ${absolutePath} (NOT FOUND)\n\n` +
        `  Quick fix: Run ${colors.blue}pnpm wallet:setup${colors.reset}`
    );
    return result;
  }

  return result;
}

/**
 * Validate SCANNA_GATEWAY_BASE_URL (optional, warnings only)
 */
function validateScannaGateway(): ValidationResult {
  const result: ValidationResult = { valid: true, errors: [], warnings: [] };
  const gatewayUrl = process.env.SCANNA_GATEWAY_BASE_URL;

  if (!gatewayUrl) {
    result.warnings.push(
      `${colors.yellow}Scanna Gateway URL not configured${colors.reset}\n` +
        `  Will use deterministic mock data (safe for demos/testing)\n` +
        `  Set SCANNA_GATEWAY_BASE_URL to enable Gateway integration`
    );
    return result;
  }

  // Validate URL format
  try {
    const url = new URL(gatewayUrl);
    if (!url.protocol.startsWith('http')) {
      result.warnings.push(
        `${colors.yellow}Gateway URL should use http:// or https://${colors.reset}\n` +
          `  Current value: ${gatewayUrl}`
      );
    }
  } catch (error) {
    result.warnings.push(
      `${colors.yellow}Gateway URL format may be invalid${colors.reset}\n` +
        `  Current value: ${gatewayUrl}\n` +
        `  Error: ${error}`
    );
  }

  return result;
}

/**
 * Main validation function
 */
function main() {
  console.log(`\n${colors.bold}${colors.blue}🔍 Validating environment configuration...${colors.reset}\n`);

  // Check if .env.local exists
  if (!checkEnvFileExists()) {
    console.error(
      `${colors.red}${colors.bold}❌ .env.local not found!${colors.reset}\n` +
        `  Create it from .env.example:\n` +
        `    ${colors.blue}cp .env.example .env.local${colors.reset}\n` +
        `  Then run: ${colors.blue}pnpm wallet:setup${colors.reset}\n`
    );
    process.exit(1);
  }

  // Load environment variables from .env.local
  const envConfig = dotenv.config({ path: '.env.local' });
  dotenvExpand.expand(envConfig);

  // Run all validations
  const validations = [
    { name: 'Network', fn: validateNetwork },
    { name: 'Receiver Address', fn: validateReceiverAddress },
    { name: 'Facilitator URL', fn: validateFacilitatorUrl },
    { name: 'Facilitator Wallet', fn: validateFacilitatorWallet },
    { name: 'Scanna Gateway', fn: validateScannaGateway },
  ];

  let hasErrors = false;
  const allWarnings: string[] = [];

  for (const validation of validations) {
    const result = validation.fn();

    if (!result.valid) {
      hasErrors = true;
      console.error(`${colors.red}❌ ${validation.name}${colors.reset}\n`);
      for (const error of result.errors) {
        console.error(`  ${error}\n`);
      }
    } else {
      console.log(`${colors.green}✅ ${validation.name}${colors.reset}`);
    }

    allWarnings.push(...result.warnings);
  }

  // Print all warnings at the end
  if (allWarnings.length > 0) {
    console.log(`\n${colors.yellow}${colors.bold}⚠️  Warnings:${colors.reset}\n`);
    for (const warning of allWarnings) {
      console.log(`  ${warning}\n`);
    }
  }

  // Final result
  if (hasErrors) {
    console.error(
      `\n${colors.red}${colors.bold}❌ Environment validation failed!${colors.reset}\n` +
        `  Fix the errors above before running ${colors.blue}pnpm dev${colors.reset}\n`
    );
    process.exit(1);
  }

  console.log(
    `\n${colors.green}${colors.bold}✅ All environment checks passed!${colors.reset}\n` +
      `  Ready to run ${colors.blue}pnpm dev${colors.reset}\n`
  );
}

// Run validation
main();
