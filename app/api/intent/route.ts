/**
 * Scanna Consumer Intent API
 *
 * Protected endpoint that provides wallet behavior insights and intent analysis.
 * Requires x402 payment: $0.05 USDC per request
 *
 * This endpoint demonstrates AI agent payments for valuable data APIs.
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  fetchIntentData,
  isValidSolanaAddress,
  type ScannaIntentRequest,
} from '@/lib/scanna-client';

/**
 * GET /api/intent
 *
 * Query parameters:
 * - walletAddress (required): Solana wallet address to analyze
 * - intentType (optional): Filter by intent type (swap, transfer, stake, all)
 * - timeRange (optional): Time range for analysis (24h, 7d, 30d, 90d)
 * - chain (optional): Blockchain filter (solana, ethereum, all)
 *
 * Example: /api/intent?walletAddress=DYw8j...&intentType=swap&timeRange=7d
 */
export async function GET(request: NextRequest) {
  try {
    // Extract query parameters
    const { searchParams } = new URL(request.url);
    const walletAddress = searchParams.get('walletAddress');
    const intentType = searchParams.get('intentType') as ScannaIntentRequest['intentType'] | null;
    const timeRange = searchParams.get('timeRange') as ScannaIntentRequest['timeRange'] | null;
    const chain = searchParams.get('chain') as ScannaIntentRequest['chain'] | null;

    // Validate required parameter
    if (!walletAddress) {
      return NextResponse.json(
        {
          error: 'Missing required parameter: walletAddress',
          example: '/api/intent?walletAddress=DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK',
        },
        { status: 400 }
      );
    }

    // Validate wallet address format
    if (!isValidSolanaAddress(walletAddress)) {
      return NextResponse.json(
        {
          error: 'Invalid Solana wallet address format',
          provided: walletAddress,
          expected: 'Base58-encoded string (32-44 characters)',
        },
        { status: 400 }
      );
    }

    // Log request for debugging
    console.log('=== Scanna Intent API Request ===');
    console.log('Wallet Address:', walletAddress);
    console.log('Intent Type:', intentType || 'all');
    console.log('Time Range:', timeRange || 'default');
    console.log('Chain:', chain || 'solana');
    console.log('Timestamp:', new Date().toISOString());

    // Build request object
    const intentRequest: ScannaIntentRequest = {
      walletAddress,
      ...(intentType && { intentType }),
      ...(timeRange && { timeRange }),
      ...(chain && { chain }),
    };

    // Fetch intent data (mock or from Gateway)
    // API key is server-only (never exposed to client)
    const apiKey = process.env.SCANNA_API_KEY;
    const intentData = await fetchIntentData(intentRequest, apiKey);

    // Build response with payment metadata
    // CRITICAL: This metadata format must match analytics expectations
    const response = {
      ...intentData,
      paid: true, // Indicates this was a paid request
      metadata: {
        ...intentData.metadata,
        description: 'Scanna Intent API request', // MUST match analytics display
        resource: `/api/intent?walletAddress=${walletAddress}${intentType ? `&intentType=${intentType}` : ''}`,
        scheme: 'exact',
        token: 'USDC',
        price: '$0.05',
      },
    };

    // Log response summary
    console.log('Intent Analysis Summary:');
    console.log('  Persona:', intentData.persona.type, `(${intentData.persona.confidence}% confidence)`);
    console.log('  Total Transactions:', intentData.summary.totalTransactions);
    console.log('  Total Volume:', `$${intentData.summary.totalVolumeUSD.toFixed(2)}`);
    console.log('  Active Protocols:', intentData.summary.activeProtocols.join(', '));
    console.log('  Risk Score:', intentData.summary.riskScore);
    console.log('  Data Source:', intentData.metadata.dataSource);
    console.log('================================');

    // x402-next middleware will automatically attach X-PAYMENT-RESPONSE header
    return NextResponse.json(response);
  } catch (error) {
    console.error('Scanna Intent API Error:', error);

    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
        timestamp: Date.now(),
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/intent
 *
 * Alternative method that accepts request body instead of query parameters.
 * Useful for complex queries or when URL length might be an issue.
 *
 * Request body:
 * {
 *   "walletAddress": "DYw8j...",
 *   "intentType": "swap",
 *   "timeRange": "7d",
 *   "chain": "solana"
 * }
 */
export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await request.json();
    const { walletAddress, intentType, timeRange, chain } = body as ScannaIntentRequest;

    // Validate required parameter
    if (!walletAddress) {
      return NextResponse.json(
        {
          error: 'Missing required field: walletAddress',
          example: {
            walletAddress: 'DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK',
            intentType: 'swap',
            timeRange: '7d',
          },
        },
        { status: 400 }
      );
    }

    // Validate wallet address format
    if (!isValidSolanaAddress(walletAddress)) {
      return NextResponse.json(
        {
          error: 'Invalid Solana wallet address format',
          provided: walletAddress,
          expected: 'Base58-encoded string (32-44 characters)',
        },
        { status: 400 }
      );
    }

    // Log request for debugging
    console.log('=== Scanna Intent API Request (POST) ===');
    console.log('Wallet Address:', walletAddress);
    console.log('Intent Type:', intentType || 'all');
    console.log('Time Range:', timeRange || 'default');
    console.log('Chain:', chain || 'solana');
    console.log('Timestamp:', new Date().toISOString());

    // Fetch intent data
    // API key is server-only (never exposed to client)
    const apiKey = process.env.SCANNA_API_KEY;
    const intentData = await fetchIntentData({
      walletAddress,
      intentType,
      timeRange,
      chain,
    }, apiKey);

    // Build response with payment metadata
    const response = {
      ...intentData,
      paid: true,
      metadata: {
        ...intentData.metadata,
        description: 'Scanna Intent API request', // MUST match analytics display
        resource: `/api/intent`, // POST method uses generic resource path
        scheme: 'exact',
        token: 'USDC',
        price: '$0.05',
      },
    };

    // Log response summary
    console.log('Intent Analysis Summary:');
    console.log('  Persona:', intentData.persona.type, `(${intentData.persona.confidence}% confidence)`);
    console.log('  Total Transactions:', intentData.summary.totalTransactions);
    console.log('  Total Volume:', `$${intentData.summary.totalVolumeUSD.toFixed(2)}`);
    console.log('  Active Protocols:', intentData.summary.activeProtocols.join(', '));
    console.log('  Risk Score:', intentData.summary.riskScore);
    console.log('  Data Source:', intentData.metadata.dataSource);
    console.log('================================');

    // x402-next middleware will automatically attach X-PAYMENT-RESPONSE header
    return NextResponse.json(response);
  } catch (error) {
    console.error('Scanna Intent API Error (POST):', error);

    // Handle JSON parse errors
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        {
          error: 'Invalid JSON in request body',
          message: error.message,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
        timestamp: Date.now(),
      },
      { status: 500 }
    );
  }
}
