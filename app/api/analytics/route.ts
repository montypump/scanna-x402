/**
 * GET /api/analytics
 *
 * Returns payment analytics and statistics
 * Used by dashboard and MCP tools
 */

import { NextRequest, NextResponse } from 'next/server';
import { paymentStore } from '@/lib/payment-store';
import { getSwitchboardPrices } from '@/lib/switchboard';
import type { PaymentAnalytics } from '@/lib/types';

export async function GET(request: NextRequest) {
  try {
    // Get query parameters
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '10', 10);

    // Get statistics
    const stats = await paymentStore.getStats();

    // Get recent payments
    const recentPayments = await paymentStore.getRecent(limit);

    // Get price data from Switchboard (with caching and fallback)
    const priceData = await getSwitchboardPrices();

    // Build analytics response
    const analytics: PaymentAnalytics = {
      totalTransactions: stats.total,
      totalVolume: stats.totalVolume,
      successRate: stats.successRate,
      recentPayments,
      timestamp: Date.now(),
      priceData,
    };

    console.log('📊 Analytics requested:');
    console.log(`   Total: ${stats.total} payments`);
    console.log(`   Volume: ${stats.totalVolume} atomic units`);
    console.log(`   Success rate: ${stats.successRate.toFixed(1)}%`);
    console.log(`   Price data: SOL=$${priceData.solPrice}, USDC=$${priceData.usdcPrice} (source: ${priceData.source})`);

    return NextResponse.json(analytics);
  } catch (error) {
    console.error('❌ Analytics error:', error);

    return NextResponse.json(
      {
        error: `Failed to fetch analytics: ${error}`,
      },
      { status: 500 }
    );
  }
}
