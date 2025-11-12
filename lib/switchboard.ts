/**
 * Switchboard Oracle Integration
 *
 * Fetches live price data from Switchboard On-Demand feeds with caching and fallback.
 * Uses deterministic mock prices when Switchboard is disabled or unavailable.
 */

import { PublicKey } from '@solana/web3.js';
import { PullFeed } from '@switchboard-xyz/on-demand';
import { getConnection } from './solana';
import { getSwitchboardFeeds } from './network-config';

// ============================================================================
// Types
// ============================================================================

export interface PriceData {
  usdcPrice: number;
  solPrice: number;
  timestamp: number;
  source: 'switchboard' | 'mock' | 'fallback';
}

// ============================================================================
// Cache Configuration
// ============================================================================

const CACHE_DURATION_MS = 60_000; // 60 seconds
let priceCache: { data: PriceData; expiresAt: number } | null = null;

// ============================================================================
// Mock Prices
// ============================================================================

const MOCK_PRICES: PriceData = {
  usdcPrice: 1.0,
  solPrice: 125.0,
  timestamp: Date.now(),
  source: 'mock',
};

// ============================================================================
// Price Fetching
// ============================================================================

// Flag to prevent log spam for Switchboard SDK errors
let loggedSwitchboardError = false;

/**
 * Read price from a Switchboard On-Demand feed
 */
async function readFeed(feedPubkey: string): Promise<number | null> {
  try {
    const connection = getConnection();
    const feedAccount = new PublicKey(feedPubkey);

    // Use static helper (no Anchor program needed)
    // @ts-expect-error - loadData exists at runtime but not in TypeScript definitions
    const feedData = await PullFeed.loadData(connection, feedAccount);

    // Extract numeric value
    const value = feedData.value();

    if (value === null || value === undefined) {
      console.warn(`⚠️ Switchboard feed ${feedPubkey} returned null value`);
      return null;
    }

    return value;
  } catch {
    // Log once to avoid spamming console during demo
    if (!loggedSwitchboardError) {
      console.error('⚠️ Switchboard disabled (SDK upgrade needed) – using fallback prices');
      loggedSwitchboardError = true;
    }
    return null;
  }
}

/**
 * Fetch live prices from Switchboard feeds
 */
async function fetchSwitchboardPrices(): Promise<PriceData> {
  const feeds = getSwitchboardFeeds();

  // Check if we have feed addresses
  if (!feeds.solUsd && !feeds.usdcUsd) {
    console.log('📊 No Switchboard feeds configured, using mock prices');
    return { ...MOCK_PRICES, timestamp: Date.now() };
  }

  // Fetch prices from feeds
  const [solPrice, usdcPrice] = await Promise.all([
    feeds.solUsd ? readFeed(feeds.solUsd) : null,
    feeds.usdcUsd ? readFeed(feeds.usdcUsd) : null,
  ]);

  // If any feed failed, fall back to mock with 'fallback' source
  if (solPrice === null || usdcPrice === null) {
    const missing = [];
    if (solPrice === null) missing.push('SOL/USD');
    if (usdcPrice === null) missing.push('USDC/USD');

    console.warn(`⚠️ Switchboard feeds failed (${missing.join(', ')}), using fallback prices`);

    return {
      usdcPrice: usdcPrice ?? MOCK_PRICES.usdcPrice,
      solPrice: solPrice ?? MOCK_PRICES.solPrice,
      timestamp: Date.now(),
      source: 'fallback',
    };
  }

  console.log('✅ Switchboard prices fetched:', { solPrice, usdcPrice });

  return {
    usdcPrice,
    solPrice,
    timestamp: Date.now(),
    source: 'switchboard',
  };
}

/**
 * Get price data with caching and fallback
 *
 * Behavior:
 * - If ENABLE_SWITCHBOARD !== 'true': Returns mock prices
 * - If feeds configured: Fetches from Switchboard with 60s cache
 * - If feeds missing/fail: Returns fallback prices
 *
 * Mock prices: USDC = $1.00, SOL = $125.00
 */
export async function getSwitchboardPrices(): Promise<PriceData> {
  // Check if Switchboard is enabled
  if (process.env.ENABLE_SWITCHBOARD !== 'true') {
    console.log('📊 Switchboard disabled (ENABLE_SWITCHBOARD !== "true"), using mock prices');
    return { ...MOCK_PRICES, timestamp: Date.now() };
  }

  // Check cache
  const now = Date.now();
  if (priceCache && now < priceCache.expiresAt) {
    const age = Math.floor((now - priceCache.data.timestamp) / 1000);
    console.log(`📊 Using cached Switchboard prices (${age}s old, source: ${priceCache.data.source})`);
    return priceCache.data;
  }

  // Fetch fresh prices
  try {
    const data = await fetchSwitchboardPrices();

    // Update cache
    priceCache = {
      data,
      expiresAt: now + CACHE_DURATION_MS,
    };

    return data;
  } catch (error) {
    console.error('❌ Switchboard price fetch failed:', error);

    // Return cached data if available (even if expired)
    if (priceCache) {
      console.warn('⚠️ Using stale cache due to fetch error');
      return priceCache.data;
    }

    // Last resort: return mock
    console.warn('⚠️ No cache available, using mock prices');
    return { ...MOCK_PRICES, timestamp: Date.now(), source: 'fallback' };
  }
}

/**
 * Clear the price cache (useful for testing)
 */
export function clearPriceCache(): void {
  priceCache = null;
  console.log('🗑️  Price cache cleared');
}
