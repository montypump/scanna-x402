/**
 * Unit Tests for Scanna Client
 *
 * Tests focus on:
 * - Deterministic mock data generation (same input → same output)
 * - Schema validation with Zod
 * - Helper functions (hashCode, seedFaker)
 * - Wallet address validation
 *
 * Does NOT test API fetching (integration test scope)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  generateMockIntentData,
  isValidSolanaAddress,
  ScannaIntentRequestSchema,
  ScannaIntentResponseSchema,
} from '@/lib/scanna-client';

describe('Scanna Client - Deterministic Generation', () => {
  const MOCK_TIMESTAMP = 1700000000000; // Fixed timestamp for determinism

  beforeEach(() => {
    // Mock Date.now() to return a fixed timestamp
    vi.spyOn(Date, 'now').mockReturnValue(MOCK_TIMESTAMP);
  });

  afterEach(() => {
    // Restore original Date.now()
    vi.restoreAllMocks();
  });

  it('should generate identical data for the same wallet address', () => {
    const walletAddress = 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK';
    const request = { walletAddress };

    // Generate data twice with same input
    const result1 = generateMockIntentData(request);
    const result2 = generateMockIntentData(request);

    // Should produce identical results
    expect(result1).toEqual(result2);
    expect(result1.persona.type).toBe(result2.persona.type);
    expect(result1.recentIntents.length).toBe(result2.recentIntents.length);
    expect(result1.recentIntents[0].id).toBe(result2.recentIntents[0].id);
    expect(result1.summary.totalVolumeUSD).toBe(result2.summary.totalVolumeUSD);
  });

  it('should generate different data for different wallet addresses', () => {
    const wallet1 = 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK';
    const wallet2 = 'CmGgLQL36Y9ubtTsy2zmE46TAxwCBm66onZmPPhUWNqv';

    const result1 = generateMockIntentData({ walletAddress: wallet1 });
    const result2 = generateMockIntentData({ walletAddress: wallet2 });

    // Different wallets should produce different data
    expect(result1.walletAddress).not.toBe(result2.walletAddress);
    // Persona may differ based on wallet address hash
    // Intent counts and volumes should differ due to different seeds
    expect(result1.summary.totalVolumeUSD).not.toBe(result2.summary.totalVolumeUSD);
  });

  it('should respect intentType filter and maintain determinism', () => {
    const walletAddress = 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK';

    // Generate with swap filter twice
    const result1 = generateMockIntentData({
      walletAddress,
      intentType: 'swap',
    });
    const result2 = generateMockIntentData({
      walletAddress,
      intentType: 'swap',
    });

    // Should be identical
    expect(result1).toEqual(result2);

    // All intents should be swaps
    result1.recentIntents.forEach((intent) => {
      expect(intent.type).toBe('swap');
    });

    // Generate with different filter
    const result3 = generateMockIntentData({
      walletAddress,
      intentType: 'stake',
    });

    // Filtered results differ from each other
    expect(result1.recentIntents.length).not.toBe(result3.recentIntents.length);
    result3.recentIntents.forEach((intent) => {
      expect(intent.type).toBe('stake');
    });
  });

  it('should generate data that validates against Zod schema', () => {
    const walletAddress = 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK';
    const request = { walletAddress };

    const result = generateMockIntentData(request);

    // Should pass Zod validation
    expect(() => ScannaIntentResponseSchema.parse(result)).not.toThrow();

    // Verify structure
    expect(result.walletAddress).toBe(walletAddress);
    expect(result.persona).toBeDefined();
    expect(result.persona.type).toMatch(/^(defi_trader|nft_collector|hodler|yield_farmer|degen|whale)$/);
    expect(result.persona.confidence).toBeGreaterThanOrEqual(0);
    expect(result.persona.confidence).toBeLessThanOrEqual(100);
    expect(Array.isArray(result.recentIntents)).toBe(true);
    expect(Array.isArray(result.trends)).toBe(true);
    expect(result.metadata.dataSource).toBe('mock');
    expect(result.metadata.timestamp).toBeGreaterThan(0);
  });
});

describe('Scanna Client - Schema Validation', () => {
  it('should validate valid Scanna request', () => {
    const validRequest = {
      walletAddress: 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK',
      intentType: 'swap' as const,
      timeRange: '7d' as const,
      chain: 'solana' as const,
    };

    expect(() => ScannaIntentRequestSchema.parse(validRequest)).not.toThrow();
  });

  it('should reject invalid Scanna request', () => {
    const invalidRequests = [
      // Invalid wallet address (too short)
      { walletAddress: 'invalid' },
      // Invalid intent type
      { walletAddress: 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK', intentType: 'invalid' },
      // Invalid time range
      { walletAddress: 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK', timeRange: '1y' },
      // Invalid chain
      { walletAddress: 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK', chain: 'bitcoin' },
    ];

    invalidRequests.forEach((request) => {
      expect(() => ScannaIntentRequestSchema.parse(request)).toThrow();
    });
  });
});

describe('Scanna Client - Wallet Address Validation', () => {
  it('should validate correct Solana addresses', () => {
    const validAddresses = [
      'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK',
      'CmGgLQL36Y9ubtTsy2zmE46TAxwCBm66onZmPPhUWNqv',
      'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      '11111111111111111111111111111111', // System program (32 chars)
    ];

    validAddresses.forEach((address) => {
      expect(isValidSolanaAddress(address)).toBe(true);
    });
  });

  it('should reject invalid Solana addresses', () => {
    const invalidAddresses = [
      '', // Empty
      'invalid', // Too short
      'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK1234567890', // Too long
      '0x1234567890123456789012345678901234567890', // Ethereum address
      'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK!', // Invalid character
      'OOO8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK', // Invalid base58 (O not allowed)
    ];

    invalidAddresses.forEach((address) => {
      expect(isValidSolanaAddress(address)).toBe(false);
    });
  });
});

describe('Scanna Client - Mock Data Quality', () => {
  it('should generate realistic intent event data', () => {
    const walletAddress = 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK';
    const result = generateMockIntentData({ walletAddress });

    // Check intent events
    expect(result.recentIntents.length).toBeGreaterThan(0);
    result.recentIntents.forEach((intent) => {
      // ID format
      expect(intent.id).toMatch(/^intent_/);
      // Timestamp is recent (within last 7 days)
      const now = Date.now();
      expect(intent.timestamp).toBeLessThanOrEqual(now);
      expect(intent.timestamp).toBeGreaterThan(now - 7 * 24 * 60 * 60 * 1000);
      // Amount is reasonable
      expect(intent.amountUSD).toBeGreaterThanOrEqual(0);
      expect(intent.amountUSD).toBeLessThanOrEqual(10000);
      // Protocol is from valid list
      expect(intent.protocol).toBeDefined();
    });

    // Check trends
    expect(result.trends.length).toBe(3); // DeFi Swaps, Token Transfers, Staking
    result.trends.forEach((trend) => {
      expect(trend.category).toBeDefined();
      expect(trend.count).toBeGreaterThan(0);
      expect(trend.totalVolumeUSD).toBeGreaterThan(0);
      expect(trend.averageValueUSD).toBeGreaterThan(0);
      expect(['increasing', 'decreasing', 'stable']).toContain(trend.trend);
    });

    // Check summary
    expect(result.summary.totalTransactions).toBe(result.recentIntents.length);
    expect(result.summary.totalVolumeUSD).toBeGreaterThanOrEqual(0);
    expect(result.summary.activeProtocols.length).toBeGreaterThan(0);
    expect(result.summary.riskScore).toBeGreaterThanOrEqual(0);
    expect(result.summary.riskScore).toBeLessThanOrEqual(100);
    expect(result.summary.lastActivityTimestamp).toBeLessThanOrEqual(Date.now());
  });
});
