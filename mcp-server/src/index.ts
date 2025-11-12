#!/usr/bin/env node

/**
 * Scanna MCP Server
 *
 * Enables AI agents (Claude Desktop) to pay for consumer intent data using x402 on Solana.
 * Uses x402-fetch for automatic payment handling.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { wrapFetchWithPayment, createSigner, decodeXPaymentResponse, type X402Config } from 'x402-fetch';
import { readFileSync } from 'fs';
import { Keypair } from '@solana/web3.js';
import bs58 from 'bs58';

/**
 * Convert canonical Solana network identifiers to x402 Network format
 *
 * x402 expects:
 *   - "solana" for mainnet (NOT "solana-mainnet-beta")
 *   - "solana-devnet" for devnet
 *
 * We use canonical identifiers internally for wallet compatibility,
 * but must map to x402 format before calling createSigner.
 */
function toX402Network(canonicalNetwork: string): 'solana' | 'solana-devnet' {
  const networkMap: Record<string, 'solana' | 'solana-devnet'> = {
    'solana-mainnet-beta': 'solana',
    'solana-devnet': 'solana-devnet',
    'solana': 'solana', // Pass through if already in x402 format
  };

  return networkMap[canonicalNetwork] || 'solana';
}

/**
 * Generate Solana Explorer URL for a transaction
 */
const getExplorerUrl = (signature?: string, network?: string) => {
  if (!signature) return null;
  const cluster = network === 'solana-devnet' ? '?cluster=devnet' : '';
  return `https://explorer.solana.com/tx/${signature}${cluster}`;
};

// Configuration from environment
const MCP_CLIENT_WALLET_PATH = process.env.WALLET_PATH || '../wallets/mcp-client.json';
const SCANNA_BASE_URL = process.env.SCANNA_BASE_URL || process.env.STRATA_BASE_URL || 'http://localhost:3001';
const canonicalNetwork = process.env.NEXT_PUBLIC_NETWORK || 'solana-devnet';
const SOLANA_NETWORK = toX402Network(canonicalNetwork);
const SOLANA_RPC_URL = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com';
const MAX_PAYMENT_PER_REQUEST = BigInt(parseFloat(process.env.MAX_PAYMENT || '0.1') * 10 ** 6); // Default 0.1 USDC
const MCP_DEBUG_RAW_JSON = process.env.MCP_DEBUG_RAW_JSON === 'true'; // When true, append raw JSON to responses

/**
 * Format intent analysis data into human-readable summary
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function formatIntentSummary(data: any, paymentInfo: any, dataSource?: string): string {
  const lines: string[] = [];

  // Header
  lines.push('🔍 Wallet Intent Analysis Report');
  lines.push('═'.repeat(50));
  lines.push('');

  // Wallet Info
  lines.push(`📍 Wallet: ${data.walletAddress}`);
  if (dataSource) {
    const sourceEmoji = dataSource === 'mock' ? '📝' : dataSource === 'gateway' ? '⚡' : '🔴';
    lines.push(`${sourceEmoji} Data Source: ${dataSource === 'mock' ? 'Mock (demo)' : dataSource === 'gateway' ? 'Scanna Intent Gateway' : 'Live Scanna API'}`);
  }
  lines.push('');

  // Persona
  if (data.persona) {
    lines.push(`👤 Persona: ${data.persona.type.replace('_', ' ').toUpperCase()}`);
    lines.push(`   Confidence: ${data.persona.confidence}%`);
    if (data.persona.traits && data.persona.traits.length > 0) {
      lines.push(`   Traits: ${data.persona.traits.join(', ')}`);
    }
    lines.push('');
  }

  // Summary Stats
  if (data.summary) {
    lines.push('📊 Summary Statistics:');
    lines.push(`   Total Transactions: ${data.summary.totalTransactions || 0}`);
    lines.push(`   Total Volume: $${(data.summary.totalVolumeUSD || 0).toFixed(2)} USD`);
    lines.push(`   Risk Score: ${data.summary.riskScore || 0}/100`);
    if (data.summary.activeProtocols && data.summary.activeProtocols.length > 0) {
      lines.push(`   Active Protocols: ${data.summary.activeProtocols.slice(0, 5).join(', ')}`);
    }
    if (data.summary.lastActivityTimestamp) {
      const lastActive = new Date(data.summary.lastActivityTimestamp).toLocaleString();
      lines.push(`   Last Activity: ${lastActive}`);
    }
    lines.push('');
  }

  // Recent Intents
  if (data.recentIntents && data.recentIntents.length > 0) {
    lines.push('📜 Recent Activity (Last 5):');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data.recentIntents.slice(0, 5).forEach((intent: any, i: number) => {
      const timestamp = new Date(intent.timestamp).toLocaleDateString();
      const amount = intent.amountUSD ? ` ($${intent.amountUSD.toFixed(2)})` : '';
      lines.push(`   ${i + 1}. ${intent.type.toUpperCase()}${amount} - ${intent.protocol || 'Unknown'} (${timestamp})`);
    });
    lines.push('');
  }

  // Trends
  if (data.trends && data.trends.length > 0) {
    lines.push('📈 Trends:');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data.trends.forEach((trend: any) => {
      const arrow = trend.trend === 'increasing' ? '↗️' : trend.trend === 'decreasing' ? '↘️' : '→';
      lines.push(`   ${arrow} ${trend.category}: ${trend.count} transactions, $${trend.totalVolumeUSD.toFixed(2)} volume`);
    });
    lines.push('');
  }

  // Payment Receipt
  if (paymentInfo?.transaction) {
    const explorerUrl = getExplorerUrl(paymentInfo.transaction, paymentInfo.network);
    lines.push('💳 Payment Receipt:');
    lines.push(`   Transaction: ${paymentInfo.transaction}`);
    if (explorerUrl) lines.push(`   Explorer: ${explorerUrl}`);
    lines.push(`   Network: ${paymentInfo.network || 'unknown'}`);
    lines.push('');
  } else {
    lines.push('💳 Payment Receipt: (unavailable in response)');
    lines.push('');
  }

  // Debug logging to diagnose payment info
  console.error('💰 Payment info:', paymentInfo);

  return lines.join('\n');
}

/**
 * Format analytics data into human-readable summary
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function formatAnalyticsSummary(data: any): string {
  const lines: string[] = [];

  lines.push('📊 Scanna x402 Analytics');
  lines.push('═'.repeat(50));
  lines.push('');

  // Overall Stats
  lines.push(`📈 Total Transactions: ${data.totalTransactions || 0}`);
  if (data.totalVolume) {
    const volumeUsdc = Number(BigInt(data.totalVolume) / BigInt(10 ** 6));
    lines.push(`💵 Total Volume: ${volumeUsdc.toFixed(2)} USDC`);
  }
  lines.push(`✅ Success Rate: ${(data.successRate || 0).toFixed(1)}%`);
  lines.push('');

  // Price Data
  if (data.priceData) {
    const sourceEmoji = data.priceData.source === 'switchboard' ? '🟢' : data.priceData.source === 'mock' ? '📝' : '🟡';
    lines.push(`${sourceEmoji} Live Prices (${data.priceData.source}):`);
    lines.push(`   SOL: $${data.priceData.solPrice.toFixed(2)}`);
    lines.push(`   USDC: $${data.priceData.usdcPrice.toFixed(4)}`);
    lines.push('');
  }

  // Recent Payments
  if (data.recentPayments && data.recentPayments.length > 0) {
    lines.push(`📜 Recent Payments (Last ${Math.min(data.recentPayments.length, 5)}):`);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data.recentPayments.slice(0, 5).forEach((payment: any, i: number) => {
      const amount = Number(BigInt(payment.amount) / BigInt(10 ** 6)).toFixed(2);
      const status = payment.status === 'settled' ? '✅' : payment.status === 'verified' ? '🔄' : '❌';
      const description = payment.metadata?.description || 'Payment';
      const dataSourceBadge = payment.metadata?.dataSource ? ` [${payment.metadata.dataSource}]` : '';
      lines.push(`   ${i + 1}. ${status} ${amount} USDC - ${description}${dataSourceBadge}`);
    });
  }

  lines.push('');
  lines.push(`🕒 Updated: ${new Date(data.timestamp).toLocaleString()}`);

  return lines.join('\n');
}

/**
 * Load facilitator wallet and create x402 signer
 */
async function loadWalletAndCreateSigner() {
  try {
    console.error('📂 Loading MCP client wallet from:', MCP_CLIENT_WALLET_PATH);

    // Load Solana keypair
    const walletData = JSON.parse(readFileSync(MCP_CLIENT_WALLET_PATH, 'utf-8'));
    const keypair = Keypair.fromSecretKey(new Uint8Array(walletData));

    console.error('✅ MCP client wallet loaded. Public key:', keypair.publicKey.toBase58());

    // Convert secret key to base58 for createSigner
    const privateKeyBase58 = bs58.encode(keypair.secretKey);

    // Create x402 signer for Solana
    const signer = await createSigner(SOLANA_NETWORK, privateKeyBase58);
    console.error('✅ X402 signer created');

    return { signer, publicKey: keypair.publicKey.toBase58() };
  } catch (error) {
    console.error('❌ Failed to load wallet:', error);
    throw new Error(`Failed to load wallet: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Main server initialization
 */
async function main() {
  console.error('🚀 Initializing Scanna MCP Server...');
  console.error('   Network:', SOLANA_NETWORK);
  console.error('   RPC URL:', SOLANA_RPC_URL);
  console.error('   Scanna Base:', SCANNA_BASE_URL);
  console.error('   Max Payment:', `${Number(MAX_PAYMENT_PER_REQUEST) / 10 ** 6} USDC`);

  // Load wallet and create signer
  const { signer, publicKey } = await loadWalletAndCreateSigner();

  // Wrap fetch with automatic payment handling
  const x402Config: X402Config = {
    svmConfig: {
      rpcUrl: SOLANA_RPC_URL
    }
  };

  const fetchWithPayment = wrapFetchWithPayment(
    fetch,
    signer,
    MAX_PAYMENT_PER_REQUEST,
    undefined,
    x402Config
  );

  console.error('✅ Payment-enabled fetch configured');

  // Create MCP server
  const server = new Server(
    {
      name: 'scanna-x402',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // Register available tools
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: 'get_intent',
          description: 'Get wallet intent analysis from Scanna API - provides behavior insights, persona classification, and transaction patterns. This API requires payment (costs $0.05 USDC per request). Payment is handled automatically using x402 on Solana.',
          inputSchema: {
            type: 'object',
            properties: {
              walletAddress: {
                type: 'string',
                description: 'Solana wallet address to analyze (e.g., "DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK")',
              },
              intentType: {
                type: 'string',
                description: 'Optional: Filter by intent type',
                enum: ['swap', 'transfer', 'stake', 'all'],
                default: 'all',
              },
            },
            required: ['walletAddress'],
          },
        },
        {
          name: 'get_analytics',
          description: 'Get payment analytics including total transactions, volume, and success rate. This endpoint is free (no payment required).',
          inputSchema: {
            type: 'object',
            properties: {
              limit: {
                type: 'number',
                description: 'Number of recent payments to include (1-100, default: 10)',
                default: 10,
              },
            },
          },
        },
      ],
    };
  });

  // Handle tool calls
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name } = request.params;

    // Normalize arguments to prevent null/undefined crashes
    const args = (request.params.arguments ?? {}) as { walletAddress?: unknown; intentType?: unknown; limit?: unknown };

    try {
      switch (name) {
        case 'get_intent': {
          const walletAddress = typeof args.walletAddress === 'string' ? args.walletAddress : '';
          const intentType = typeof args.intentType === 'string' ? args.intentType : 'all';

          if (!walletAddress) {
            throw new McpError(ErrorCode.InvalidParams, 'walletAddress parameter is required');
          }

          console.error(`🔍 Getting intent analysis for wallet: ${walletAddress}`);
          console.error(`   Intent type filter: ${intentType}`);

          // Make request with automatic payment handling
          let url = `${SCANNA_BASE_URL}/api/intent?walletAddress=${encodeURIComponent(walletAddress)}`;
          if (intentType !== 'all') {
            url += `&intentType=${encodeURIComponent(intentType)}`;
          }

          const response = await fetchWithPayment(url, { method: 'GET', headers: {} });

          if (!response.ok) {
            throw new Error(`Scanna Intent API returned ${response.status}: ${response.statusText}`);
          }

          const data = await response.json();

          // Decode payment info from response headers
          const paymentResponseHeader = response.headers.get('X-PAYMENT-RESPONSE');
          const paymentInfo = paymentResponseHeader ? decodeXPaymentResponse(paymentResponseHeader) : null;

          console.error('✅ Intent analysis data received');
          console.error(`   Persona: ${data.persona?.type || 'unknown'} (${data.persona?.confidence || 0}% confidence)`);
          console.error(`   Total transactions: ${data.summary?.totalTransactions || 0}`);
          console.error(`   Total volume: $${data.summary?.totalVolumeUSD?.toFixed(2) || '0.00'}`);
          console.error(`   Data source: ${data.metadata?.dataSource || 'unknown'}`);
          if (paymentInfo) {
            console.error('💰 Payment processed:', paymentInfo);
          }

          // Format response
          let responseText = formatIntentSummary(data, paymentInfo, data.metadata?.dataSource);

          // Append raw JSON if debug mode enabled
          if (MCP_DEBUG_RAW_JSON) {
            responseText += '\n\n' + '─'.repeat(50) + '\n';
            responseText += '🔍 DEBUG: Raw JSON Response\n';
            responseText += '─'.repeat(50) + '\n\n';
            responseText += JSON.stringify(
              {
                intentAnalysis: data,
                payment: paymentInfo ? {
                  transaction: paymentInfo.transaction,
                  network: paymentInfo.network,
                  payer: paymentInfo.payer,
                  success: paymentInfo.success,
                } : null,
              },
              null,
              2
            );
          }

          return {
            content: [
              {
                type: 'text',
                text: responseText,
              },
            ],
          };
        }

        case 'get_analytics': {
          const limit = typeof args.limit === 'number' ? args.limit : 10;

          console.error(`📊 Getting analytics (limit: ${limit})`);

          // Analytics endpoint is free (no payment required)
          const url = `${SCANNA_BASE_URL}/api/analytics?limit=${limit}`;
          const response = await fetch(url);

          if (!response.ok) {
            throw new Error(`Analytics API returned ${response.status}: ${response.statusText}`);
          }

          const data = await response.json();

          console.error('✅ Analytics data received');
          console.error(`   Total transactions: ${data.totalTransactions || 0}`);
          console.error(`   Success rate: ${(data.successRate || 0).toFixed(1)}%`);

          // Format response
          let responseText = formatAnalyticsSummary(data);

          // Append raw JSON if debug mode enabled
          if (MCP_DEBUG_RAW_JSON) {
            responseText += '\n\n' + '─'.repeat(50) + '\n';
            responseText += '🔍 DEBUG: Raw JSON Response\n';
            responseText += '─'.repeat(50) + '\n\n';
            responseText += JSON.stringify(data, null, 2);
          }

          return {
            content: [
              {
                type: 'text',
                text: responseText,
              },
            ],
          };
        }

        default:
          throw new McpError(
            ErrorCode.MethodNotFound,
            `Unknown tool: ${name}`
          );
      }
    } catch (error) {
      console.error(`❌ Tool ${name} error:`, error);

      if (error instanceof McpError) {
        throw error;
      }

      throw new McpError(
        ErrorCode.InternalError,
        `Tool execution failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  });

  // Connect stdio transport for Claude Desktop
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('');
  console.error('✅ Scanna MCP Server running');
  console.error('   Wallet:', publicKey);
  console.error('   Ready for Claude Desktop');
  console.error('');
}

// Start server
main().catch((error) => {
  console.error('💥 Fatal error:', error);
  process.exit(1);
});
