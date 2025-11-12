/**
 * Scanna Consumer Intent API Client
 *
 * This module provides TypeScript types, runtime validation, and smart fallback
 * for the Scanna Intent API.
 *
 * Architecture: Next.js → Scanna Intent Gateway (edge proxy) → Scanna API
 * Fallback: If Gateway unavailable or errors, automatically use mock data
 */

import { z } from 'zod';
import { faker } from '@faker-js/faker';

// ============================================================================
// Zod Schemas (Runtime Validation)
// ============================================================================

export const ScannaIntentRequestSchema = z.object({
  walletAddress: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, 'Invalid Solana address format'),
  intentType: z.enum(['swap', 'transfer', 'stake', 'all']).optional(),
  timeRange: z.enum(['24h', '7d', '30d', '90d']).optional(),
  chain: z.enum(['solana', 'ethereum', 'all']).optional(),
});

export const IntentPersonaSchema = z.object({
  type: z.enum(['defi_trader', 'nft_collector', 'hodler', 'yield_farmer', 'degen', 'whale']),
  confidence: z.number().min(0).max(100),
  traits: z.array(z.string()),
});

export const IntentEventSchema = z.object({
  id: z.string(),
  timestamp: z.number(),
  type: z.enum(['swap', 'transfer', 'stake', 'nft_purchase', 'lending']),
  tokenIn: z.string().optional(),
  tokenOut: z.string().optional(),
  amountUSD: z.number(),
  protocol: z.string().optional(),
  signature: z.string().optional(),
});

export const IntentTrendSchema = z.object({
  category: z.string(),
  count: z.number(),
  totalVolumeUSD: z.number(),
  averageValueUSD: z.number(),
  trend: z.enum(['increasing', 'decreasing', 'stable']),
});

export const ScannaIntentResponseSchema = z.object({
  walletAddress: z.string(),
  persona: IntentPersonaSchema,
  recentIntents: z.array(IntentEventSchema),
  trends: z.array(IntentTrendSchema),
  summary: z.object({
    totalTransactions: z.number(),
    totalVolumeUSD: z.number(),
    activeProtocols: z.array(z.string()),
    riskScore: z.number().min(0).max(100),
    lastActivityTimestamp: z.number(),
  }),
  metadata: z.object({
    timestamp: z.number(),
    dataSource: z.enum(['mock', 'gateway', 'scanna']),
    cacheAge: z.number().optional(),
  }),
});

// ============================================================================
// TypeScript Types (Inferred from Zod Schemas)
// ============================================================================

export interface ScannaIntentRequest {
  walletAddress: string;
  intentType?: 'swap' | 'transfer' | 'stake' | 'all';
  timeRange?: '24h' | '7d' | '30d' | '90d';
  chain?: 'solana' | 'ethereum' | 'all';
}

export interface IntentPersona {
  type: 'defi_trader' | 'nft_collector' | 'hodler' | 'yield_farmer' | 'degen' | 'whale';
  confidence: number; // 0-100
  traits: string[];
}

export interface IntentEvent {
  id: string;
  timestamp: number;
  type: 'swap' | 'transfer' | 'stake' | 'nft_purchase' | 'lending';
  tokenIn?: string;
  tokenOut?: string;
  amountUSD: number;
  protocol?: string;
  signature?: string;
}

export interface IntentTrend {
  category: string;
  count: number;
  totalVolumeUSD: number;
  averageValueUSD: number;
  trend: 'increasing' | 'decreasing' | 'stable';
}

export interface ScannaIntentResponse {
  walletAddress: string;
  persona: IntentPersona;
  recentIntents: IntentEvent[];
  trends: IntentTrend[];
  summary: {
    totalTransactions: number;
    totalVolumeUSD: number;
    activeProtocols: string[];
    riskScore: number; // 0-100
    lastActivityTimestamp: number;
  };
  metadata: {
    timestamp: number;
    dataSource: 'mock' | 'gateway' | 'scanna';
    cacheAge?: number; // milliseconds
  };
}

// ============================================================================
// Mock Data Generator (Deterministic)
// ============================================================================

/**
 * Hash a string to a numeric seed for faker
 * Same string always produces same seed
 */
function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash);
}

/**
 * Seed faker for deterministic data generation
 * Call this before generating any data for a wallet
 */
function seedFaker(walletAddress: string): void {
  faker.seed(hashCode(walletAddress));
}

const MOCK_PERSONAS: IntentPersona[] = [
  {
    type: 'defi_trader',
    confidence: 87,
    traits: ['High-frequency swaps', 'Multiple DEX usage', 'Price-sensitive'],
  },
  {
    type: 'nft_collector',
    confidence: 72,
    traits: ['Regular NFT purchases', 'Community-focused', 'Long-term holder'],
  },
  {
    type: 'yield_farmer',
    confidence: 91,
    traits: ['Liquidity provider', 'Staking activity', 'Protocol maximalist'],
  },
  {
    type: 'hodler',
    confidence: 65,
    traits: ['Low transaction frequency', 'DCA pattern', 'Long-term accumulation'],
  },
  {
    type: 'degen',
    confidence: 95,
    traits: ['High-risk trades', 'Meme token exposure', 'YOLO mentality'],
  },
];

const MOCK_PROTOCOLS = [
  'Jupiter', 'Raydium', 'Orca', 'Marinade', 'Lido',
  'Magic Eden', 'Tensor', 'Kamino', 'Drift', 'Mango',
];

const MOCK_TOKENS = [
  'SOL', 'USDC', 'USDT', 'JUP', 'BONK',
  'JTO', 'WIF', 'PYTH', 'RAY', 'MNDE',
];

function generateMockIntentEvents(walletAddress: string, count: number = 10): IntentEvent[] {
  const events: IntentEvent[] = [];
  const now = Date.now();

  const intentTypes: IntentEvent['type'][] = ['swap', 'transfer', 'stake', 'nft_purchase', 'lending'];

  for (let i = 0; i < count; i++) {
    const type = faker.helpers.arrayElement(intentTypes);
    const timestamp = now - faker.number.int({ min: 0, max: 7 * 24 * 60 * 60 * 1000 }); // Last 7 days

    const event: IntentEvent = {
      id: `intent_${walletAddress.slice(0, 8)}_${i}`,
      timestamp: Math.floor(timestamp),
      type,
      amountUSD: faker.number.float({ min: 0, max: 10000, fractionDigits: 2 }),
      protocol: faker.helpers.arrayElement(MOCK_PROTOCOLS),
    };

    if (type === 'swap') {
      event.tokenIn = faker.helpers.arrayElement(MOCK_TOKENS);
      event.tokenOut = faker.helpers.arrayElement(MOCK_TOKENS);
    }

    events.push(event);
  }

  return events.sort((a, b) => b.timestamp - a.timestamp);
}

function generateMockTrends(): IntentTrend[] {
  const trends: ('increasing' | 'decreasing' | 'stable')[] = ['increasing', 'decreasing', 'stable'];

  return [
    {
      category: 'DeFi Swaps',
      count: faker.number.int({ min: 20, max: 120 }),
      totalVolumeUSD: faker.number.float({ min: 10000, max: 60000, fractionDigits: 2 }),
      averageValueUSD: faker.number.float({ min: 100, max: 600, fractionDigits: 2 }),
      trend: faker.helpers.arrayElement(trends),
    },
    {
      category: 'Token Transfers',
      count: faker.number.int({ min: 10, max: 60 }),
      totalVolumeUSD: faker.number.float({ min: 5000, max: 25000, fractionDigits: 2 }),
      averageValueUSD: faker.number.float({ min: 50, max: 350, fractionDigits: 2 }),
      trend: faker.helpers.arrayElement(trends),
    },
    {
      category: 'Staking',
      count: faker.number.int({ min: 5, max: 25 }),
      totalVolumeUSD: faker.number.float({ min: 15000, max: 45000, fractionDigits: 2 }),
      averageValueUSD: faker.number.float({ min: 500, max: 1500, fractionDigits: 2 }),
      trend: faker.helpers.arrayElement(trends),
    },
  ];
}

/**
 * Generate mock Scanna Intent API response
 *
 * This function creates realistic mock data for demo purposes.
 * Uses deterministic generation - same wallet address always produces same data.
 * In production, this will be replaced by actual Scanna Intent Gateway API calls.
 */
export function generateMockIntentData(request: ScannaIntentRequest): ScannaIntentResponse {
  const { walletAddress, intentType = 'all' } = request;

  // Seed faker for deterministic generation
  seedFaker(walletAddress);

  // Generate deterministic persona based on wallet address
  const personaIndex = walletAddress.charCodeAt(0) % MOCK_PERSONAS.length;
  const persona = MOCK_PERSONAS[personaIndex];

  // Generate mock intent events (deterministic)
  let events = generateMockIntentEvents(walletAddress);

  // Filter by intent type if specified
  if (intentType !== 'all') {
    events = events.filter(e => e.type === intentType);
  }

  // Generate trends (deterministic)
  const trends = generateMockTrends();

  // Calculate summary
  const totalVolumeUSD = events.reduce((sum, e) => sum + e.amountUSD, 0);
  const activeProtocols = [...new Set(events.map(e => e.protocol).filter(Boolean))] as string[];

  return {
    walletAddress,
    persona,
    recentIntents: events,
    trends,
    summary: {
      totalTransactions: events.length,
      totalVolumeUSD,
      activeProtocols,
      riskScore: faker.number.int({ min: 30, max: 70 }), // 30-70 range
      lastActivityTimestamp: events[0]?.timestamp || Date.now(),
    },
    metadata: {
      timestamp: Date.now(),
      dataSource: 'mock',
    },
  };
}

// ============================================================================
// API Client Configuration
// ============================================================================

/**
 * Get Scanna Intent Gateway base URL from environment
 *
 * If SCANNA_GATEWAY_BASE_URL is set, use it (for Scanna Intent Gateway proxy).
 * Otherwise, return null to indicate mock mode.
 *
 * Note: This is server-only. API key stays server-side via Gateway.
 */
export function getScannaApiUrl(): string | null {
  // Only available server-side to keep Gateway URL and API key secure
  if (typeof window === 'undefined') {
    return process.env.SCANNA_GATEWAY_BASE_URL || null;
  }
  return null; // Client-side always returns null
}

// Note: API key is now read directly in server routes (not here)
// This keeps lib/scanna-client.ts safe to import in any module
// without risking client-side exposure of secrets

/**
 * Fetch intent data from Scanna API with smart fallback
 *
 * Flow:
 * 1. If SCANNA_GATEWAY_BASE_URL is set, attempt Gateway API call through proxy
 * 2. If Gateway fails (network error, non-200, invalid response), fall back to deterministic mock
 * 3. If no Gateway URL configured, use deterministic mock directly
 *
 * All responses are validated with Zod before returning.
 *
 * @param request - Wallet address and intent filters
 * @param apiKey - Optional API key (server-only, passed from route handler)
 */
export async function fetchIntentData(
  request: ScannaIntentRequest,
  apiKey?: string
): Promise<ScannaIntentResponse> {
  const apiUrl = getScannaApiUrl();

  // Validate request before proceeding
  try {
    ScannaIntentRequestSchema.parse(request);
  } catch (error) {
    console.error('[Scanna Client] Invalid request:', error);
    throw new Error('Invalid Scanna Intent request format');
  }

  // If Gateway URL configured, attempt real API call directly
  if (apiUrl) {
    console.log('[Scanna Client] 🔄 Gateway mode enabled');
    console.log('[Scanna Client] Calling Gateway directly (bypassing proxy)');
    console.log('[Scanna Client] Wallet:', request.walletAddress);

    try {
      // Call Gateway directly instead of through internal proxy
      // This avoids the "terminated" error from hitting our own x402 paywall
      const queryParams = new URLSearchParams({
        walletAddress: request.walletAddress,
      });

      // Forward all filter parameters to Gateway
      if (request.intentType) queryParams.set('intentType', request.intentType);
      if (request.timeRange) queryParams.set('timeRange', request.timeRange);
      if (request.chain) queryParams.set('chain', request.chain);

      // Build direct Gateway URL
      const gatewayBase = process.env.SCANNA_GATEWAY_BASE_URL;
      if (!gatewayBase) {
        throw new Error('SCANNA_GATEWAY_BASE_URL not configured');
      }
      const targetUrl = new URL('/api/intent', gatewayBase);
      queryParams.forEach((value, key) => targetUrl.searchParams.set(key, value));

      // Prepare headers with optional API key
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey) {
        headers['X-API-Key'] = apiKey;
        console.log('[Scanna Client] API key included in request');
      }

      console.log('[Scanna Client] Gateway URL:', targetUrl.toString());

      const response = await fetch(targetUrl.toString(), {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(10000), // 10s timeout
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        console.error('[Scanna Client] ❌ Gateway returned error:', response.status, errorText);
        console.log('[Scanna Client] ⚠️  Falling back to mock data');
        return generateMockIntentData(request);
      }

      const rawData = await response.json();

      // Gateway returns envelope: {schemaVersion, data, meta}
      // Extract the data field which matches ScannaIntentResponse
      const intentData = rawData.data || rawData; // Fallback if envelope missing

      // Validate extracted data with Zod
      const validatedData = ScannaIntentResponseSchema.parse(intentData);

      console.log('[Scanna Client] ✅ Gateway response validated');
      console.log('[Scanna Client] Data source:', validatedData.metadata.dataSource);
      console.log('[Scanna Client] Persona:', validatedData.persona.type);

      return validatedData;
    } catch (error) {
      // Network errors, timeouts, validation errors
      if (error instanceof z.ZodError) {
        console.error('[Scanna Client] ❌ Gateway response validation failed:', error.issues);
      } else if (error instanceof Error) {
        console.error('[Scanna Client] ❌ Gateway request failed:', error.message);
      } else {
        console.error('[Scanna Client] ❌ Unknown Gateway error:', error);
      }

      console.log('[Scanna Client] ⚠️  Falling back to mock data');
      return generateMockIntentData(request);
    }
  }

  // No Gateway URL configured - use mock directly
  console.log('[Scanna Client] 📝 Mock mode (no Gateway URL configured)');
  console.log('[Scanna Client] Wallet:', request.walletAddress);

  return generateMockIntentData(request);
}

/**
 * Validate wallet address format
 */
export function isValidSolanaAddress(address: string): boolean {
  // Basic Solana address validation (base58, 32-44 characters)
  const base58Regex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  return base58Regex.test(address);
}
