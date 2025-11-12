/**
 * Network Configuration with SURFPOOL_MODE
 *
 * Uses canonical Solana network identifiers for x402 compatibility
 * while allowing Surfpool (local validator) to override RPC endpoints
 */

import { PublicKey } from '@solana/web3.js';

// Canonical Solana network identifiers (x402 compatible)
export type NetworkType = 'solana-devnet' | 'solana-mainnet-beta';

export interface NetworkConfig {
  name: NetworkType;
  displayName: string;
  rpcUrl: string;
  wsUrl?: string;
  explorerUrl: string;
  explorerCluster: string;
  usdcMint: PublicKey;
  cashMint: PublicKey;
  switchboardFeeds?: {
    solUsd?: string;
    usdcUsd?: string;
  };
}

// Base network configurations
const BASE_NETWORKS: Record<NetworkType, NetworkConfig> = {
  'solana-devnet': {
    name: 'solana-devnet',
    displayName: 'Solana Devnet',
    rpcUrl: 'https://api.devnet.solana.com',
    explorerUrl: 'https://explorer.solana.com',
    explorerCluster: 'devnet',
    // Devnet USDC (Circle official devnet mint, get test tokens from faucet.circle.com)
    usdcMint: new PublicKey('4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'),
    // CASH doesn't exist on devnet, use USDC
    cashMint: new PublicKey('4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'),
  },

  'solana-mainnet-beta': {
    name: 'solana-mainnet-beta',
    displayName: 'Solana Mainnet',
    rpcUrl: process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com',
    explorerUrl: 'https://explorer.solana.com',
    explorerCluster: 'mainnet-beta',
    // Mainnet USDC
    usdcMint: new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'),
    // Phantom CASH (mainnet only)
    cashMint: new PublicKey('CASHVDm2wsJXfhj6VWxb7GiMdoLc17Du7paH4bNr5woT'),
  },
};

/**
 * Check if SURFPOOL_MODE is enabled (server-side only)
 */
function isSurfpoolMode(): boolean {
  return process.env.SURFPOOL_MODE === 'true';
}

/**
 * Get current network from environment
 * Defaults to solana-mainnet-beta if not specified
 *
 * Accepts both canonical Solana identifiers and x402 format:
 *   - "solana-mainnet-beta" or "solana" → solana-mainnet-beta
 *   - "solana-devnet" → solana-devnet
 */
export function getCurrentNetwork(): NetworkType {
  const envNetwork = process.env.NEXT_PUBLIC_NETWORK || 'solana-mainnet-beta';

  // Normalize x402 format to canonical Solana identifier
  if (envNetwork === 'solana') {
    return 'solana-mainnet-beta';
  }

  if (envNetwork === 'solana-devnet' || envNetwork === 'solana-mainnet-beta') {
    return envNetwork as NetworkType;
  }

  console.warn(`Invalid network "${envNetwork}", defaulting to solana-mainnet-beta`);
  return 'solana-mainnet-beta';
}

/**
 * Get network configuration for current environment
 * Applies SURFPOOL_MODE override if enabled
 */
export function getNetworkConfig(): NetworkConfig {
  const network = getCurrentNetwork();
  const baseConfig = { ...BASE_NETWORKS[network] };

  // If SURFPOOL_MODE is enabled, override RPC/WS to local Surfpool
  // But keep the canonical network identifier for x402 compatibility
  if (isSurfpoolMode()) {
    baseConfig.rpcUrl = 'http://127.0.0.1:8899';
    baseConfig.wsUrl = 'ws://127.0.0.1:8900';
    baseConfig.displayName = `Surfpool (${baseConfig.displayName})`;
    baseConfig.explorerUrl = 'http://localhost:3000'; // Surfpool Studio
    baseConfig.explorerCluster = 'custom&customUrl=http://127.0.0.1:8899';

    // Surfpool emulates mainnet, so use mainnet mint addresses
    if (network === 'solana-mainnet-beta') {
      baseConfig.usdcMint = new PublicKey('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
      baseConfig.cashMint = new PublicKey('CASHVDm2wsJXfhj6VWxb7GiMdoLc17Du7paH4bNr5woT');
    }
  }

  return baseConfig;
}

/**
 * Get the canonical network identifier for x402
 * This is what gets sent to payment middleware and wallets
 */
export function getCanonicalNetwork(): string {
  return getCurrentNetwork();
}

/**
 * Generate Solana Explorer URL for a transaction
 */
export function getExplorerUrl(txHash: string, network?: NetworkType): string {
  const config = network ? BASE_NETWORKS[network] : getNetworkConfig();

  // Check if using Surfpool mode
  if (isSurfpoolMode()) {
    return `http://localhost:3000/tx/${txHash}`;
  }

  return `${config.explorerUrl}/tx/${txHash}?cluster=${config.explorerCluster}`;
}

/**
 * Generate Solana Explorer URL for an address
 */
export function getAddressExplorerUrl(address: string, network?: NetworkType): string {
  const config = network ? BASE_NETWORKS[network] : getNetworkConfig();

  // Check if using Surfpool mode
  if (isSurfpoolMode()) {
    return `http://localhost:3000/address/${address}`;
  }

  return `${config.explorerUrl}/address/${address}?cluster=${config.explorerCluster}`;
}

/**
 * Check if network supports Phantom CASH
 */
export function supportsCash(network?: NetworkType): boolean {
  const net = network || getCurrentNetwork();
  // CASH only on mainnet (including Surfpool in mainnet mode)
  return net === 'solana-mainnet-beta';
}

/**
 * Get network display badge for UI
 */
export function getNetworkBadge(): {
  label: string;
  color: 'green' | 'yellow' | 'red';
  description: string;
} {
  const network = getCurrentNetwork();
  const config = getNetworkConfig();
  const surfpoolMode = isSurfpoolMode();

  switch (network) {
    case 'solana-devnet':
      return {
        label: surfpoolMode ? '🏠 Surfpool (Devnet)' : '🧪 Devnet',
        color: 'yellow',
        description: config.displayName,
      };
    case 'solana-mainnet-beta':
      return {
        label: surfpoolMode ? '🏠 Surfpool (Mainnet)' : '🚀 Mainnet',
        color: surfpoolMode ? 'green' : 'red',
        description: config.displayName,
      };
  }
}

/**
 * Get Switchboard feed addresses for current network
 * Prefers environment variable overrides, falls back to network config
 */
export function getSwitchboardFeeds(): {
  solUsd?: string;
  usdcUsd?: string;
} {
  const config = getNetworkConfig();

  return {
    solUsd: process.env.SWITCHBOARD_SOL_USD_FEED || config.switchboardFeeds?.solUsd,
    usdcUsd: process.env.SWITCHBOARD_USDC_USD_FEED || config.switchboardFeeds?.usdcUsd,
  };
}
