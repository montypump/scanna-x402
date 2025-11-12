# Scanna Consumer Intent API Integration

## Overview

The **Scanna Consumer Intent API** provides AI-powered wallet behavior insights, persona classification, and transaction pattern analysis for Solana wallets. This integration demonstrates autonomous AI agent payments for valuable data APIs using the x402 protocol.

**Current Status:** ✅ Phase 1 ships in this repository - Mock Mode with Smart Fallback
**Deployment:** Deterministic mock data with optional Scanna Intent Gateway integration (Phase 2)

---

## Architecture

```
┌─────────────────┐
│  Claude Desktop │
│   (MCP Client)  │
└────────┬────────┘
         │ get_intent tool
         │ x402-fetch
         ▼
┌─────────────────┐
│  MCP Server     │
│ (Payment Wallet)│
└────────┬────────┘
         │ GET /api/intent
         │ + x402 payment
         ▼
┌─────────────────┐      ⚙️ Phase 2 (Optional):
│ Scanna x402     │      ┌───────────────────┐
│ Facilitator     │─────▶│ Scanna Intent     │
│ (Next.js)       │ proxy│ Gateway (edge)    │
└─────────────────┘      └────────┬──────────┘
         │                         │
         │ Smart Fallback:         │ Mock data
         │ Mock if Gateway fails   ▼ (deterministic)
         ▼                   ┌──────────────┐
  ┌──────────────┐          │  Faker-based │
  │ lib/scanna-  │          │  Generator   │
  │ client.ts    │          └──────────────┘
  └──────────────┘
```

---

## API Endpoint Specification

### GET /api/intent

**Description:** Retrieve wallet intent analysis including persona classification, recent intents, trends, and behavioral summary.

**Pricing:** $0.05 USDC per request

**Query Parameters:**

| Parameter       | Type   | Required | Default | Description                                      |
|-----------------|--------|----------|---------|--------------------------------------------------|
| walletAddress   | string | Yes      | -       | Solana wallet address (base58, 32-44 chars)      |
| intentType      | enum   | No       | 'all'   | Filter by type: 'swap','transfer','stake','all'  |
| timeRange       | enum   | No       | -       | Time window: '24h', '7d', '30d', '90d'           |
| chain           | enum   | No       | 'solana'| Blockchain: 'solana', 'ethereum', 'all'          |

**Example Request:**

```bash
curl http://localhost:3001/api/intent?walletAddress=DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK&intentType=swap
```

**Response Structure:**

```typescript
{
  walletAddress: string;
  persona: {
    type: 'defi_trader' | 'nft_collector' | 'hodler' | 'yield_farmer' | 'degen' | 'whale';
    confidence: number; // 0-100
    traits: string[];
  };
  recentIntents: Array<{
    id: string;
    timestamp: number;
    type: 'swap' | 'transfer' | 'stake' | 'nft_purchase' | 'lending';
    tokenIn?: string;
    tokenOut?: string;
    amountUSD: number;
    protocol?: string;
    signature?: string;
  }>;
  trends: Array<{
    category: string;
    count: number;
    totalVolumeUSD: number;
    averageValueUSD: number;
    trend: 'increasing' | 'decreasing' | 'stable';
  }>;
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
    description: 'Scanna Intent API request'; // For analytics
    resource: string; // Request path
    scheme: 'exact';
    token: 'USDC';
    price: '$0.05';
  };
  paid: true; // Indicates paid request
}
```

---

## Payment Metadata

**Critical:** The response metadata must match the analytics system expectations for proper tracking.

```typescript
metadata: {
  description: 'Scanna Intent API request',  // MUST match analytics display
  resource: `/api/intent?walletAddress=${walletAddress}`,
  scheme: 'exact',
  token: 'USDC',
  price: '$0.05',
}
```

This metadata appears in:
- `/api/analytics` responses
- Dashboard payment tables
- MCP server logs

---

## Environment Configuration

### Required Environment Variables

```bash
# Network Configuration (canonical Solana identifiers)
NEXT_PUBLIC_NETWORK=solana-devnet
SURFPOOL_MODE=false

# Wallet Configuration
WALLET_PATH=wallets/facilitator.json
NEXT_PUBLIC_RECEIVER_ADDRESS=your_wallet_address_here

# Facilitator Configuration
NEXT_PUBLIC_APP_URL=http://localhost:3001
NEXT_PUBLIC_FACILITATOR_URL=http://localhost:3001/api
```

### Scanna Intent Gateway Integration (Optional)

```bash
# Scanna Intent Gateway Base URL (SERVER-ONLY - for edge proxy)
# When set: Routes intent API calls through your deployed Scanna Intent Gateway
# When empty: Uses deterministic mock data (default fallback)
#
# The Gateway can be deployed on any edge runtime:
#   - Cloudflare Workers
#   - Vercel Edge Functions
#   - Fastly Compute
#   - AWS Lambda@Edge
#   - Any other edge compute platform
#
# Examples:
#   Development: http://localhost:8787 (Gateway dev mode)
#   Staging: https://intent-gateway-staging.your-domain.com
#   Production: https://intent-gateway.your-domain.com
#
# SCANNA_GATEWAY_BASE_URL=

# Scanna API Key (SERVER-ONLY - never use NEXT_PUBLIC_ prefix!)
# Required when your Scanna Intent Gateway enforces API key authentication
# Get from: Your Scanna API dashboard or Gateway configuration
#
# SCANNA_API_KEY=your_scanna_api_key_here
```

**Configuration Options**:
- ✅ Mock mode works out of the box (deterministic data)
- ✅ Filter support (intentType, timeRange, chain)
- ✅ Smart fallback to mock on Gateway failure
- ⚙️ Deploy your own Scanna Intent Gateway for production data (optional)

---

## MCP Integration

### Tool Definition

```javascript
{
  name: 'get_intent',
  description: 'Get wallet intent analysis from Scanna API...',
  inputSchema: {
    type: 'object',
    properties: {
      walletAddress: {
        type: 'string',
        description: 'Solana wallet address to analyze',
      },
      intentType: {
        type: 'string',
        enum: ['swap', 'transfer', 'stake', 'all'],
        default: 'all',
      },
    },
    required: ['walletAddress'],
  },
}
```

### Usage Example (Claude Desktop)

**User:** "Get intent analysis for wallet DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK"

**Claude:** Uses `get_intent` tool, x402-fetch automatically handles the $0.05 USDC payment, returns persona, intents, trends, and payment receipt.

---

## Dual-Mode Implementation (Mock + Gateway)

### Phase 1: Mock Data (Fallback Mode)

**Location:** `lib/scanna-client.ts`

**Behavior:**
- Generates deterministic mock data based on wallet address
- Simulates realistic persona classifications and transaction patterns
- Provides consistent results for demo purposes
- Active when `SCANNA_GATEWAY_BASE_URL` is not set or Gateway fails

**Mock Data Features:**
- 6 persona types with confidence scores (defi_trader, nft_collector, hodler, yield_farmer, degen, whale)
- 10+ mock protocols (Jupiter, Raydium, Orca, Marinade, etc.)
- Deterministic transaction history (same wallet → same data)
- Trend analysis with realistic patterns
- Zod schema validation

---

## ⚙️ Phase 2: Scanna Intent Gateway Integration (Optional)

### Architecture with Custom Gateway

**Setup:** Deploy your own Scanna Intent Gateway (edge proxy) for production Scanna API integration

**The Gateway can be deployed on any edge runtime:**
- **Cloudflare Workers** - Recommended for global distribution
- **Vercel Edge Functions** - Integrated with Next.js deployments
- **Fastly Compute** - Low-latency edge computing
- **AWS Lambda@Edge** - CloudFront edge locations
- **Any other edge compute platform** that supports serverless functions

**Flow:**
1. Next.js facilitator receives `/api/intent` request (with x402 payment)
2. Facilitator checks `SCANNA_GATEWAY_BASE_URL` environment variable
3. If set, proxy request to your Scanna Intent Gateway
4. Gateway fetches real data from Scanna API or generates mock data
5. Gateway processes and returns response with `metadata.dataSource='gateway'`
6. **Smart Fallback:** If Gateway fails (network error, timeout, invalid response) → automatic fallback to facilitator mock mode

**Gateway Benefits:**
- Edge compute for low-latency responses
- Authentication layer for Scanna API keys (keeps keys server-side)
- Multi-chain data aggregation
- Custom business logic and data transformation

---

## Testing

### Manual API Testing

```bash
# Start dev server
pnpm dev

# Test intent API (should return 402 Payment Required)
curl http://localhost:3001/api/intent?walletAddress=DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK

# Check analytics (verify "Scanna Intent API request" appears)
curl http://localhost:3001/api/analytics?limit=5
```

### MCP Testing (Claude Desktop)

1. Rebuild MCP server: `pnpm --dir mcp-server build`
2. Restart Claude Desktop
3. Ask: "Get intent analysis for wallet DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK"
4. Verify payment processed ($0.05 USDC)
5. Check dashboard for transaction

### Expected Output

```json
{
  "intentAnalysis": {
    "walletAddress": "DYw8j...",
    "persona": {
      "type": "defi_trader",
      "confidence": 87,
      "traits": ["High-frequency swaps", "Multiple DEX usage"]
    },
    "summary": {
      "totalTransactions": 42,
      "totalVolumeUSD": 12450.75,
      "activeProtocols": ["Jupiter", "Raydium", "Orca"]
    }
  },
  "payment": {
    "transaction": "5KG7...",
    "network": "solana-devnet",
    "success": true
  }
}
```

---

## Implementation Files

### Core Files

- `lib/scanna-client.ts` - API client, mock data, types
- `lib/types.ts` - TypeScript type exports
- `app/api/intent/route.ts` - Next.js API route (paid endpoint)
- `middleware.ts` - x402 payment configuration
- `mcp-server/src/index.ts` - MCP tool integration

### Frontend

- `app/page.tsx` - Homepage demo section
- `app/dashboard/page.tsx` - Analytics dashboard

### Documentation

- `docs/SCANNA_INTEGRATION.md` (this file)
- `.env.example` - Environment variable reference

---

## Security Considerations

1. **Wallet Management:**
   - Never commit wallet files to git
   - Use minimal SOL in facilitator wallet (gas fees only)
   - Rotate keys if exposed

2. **API Keys:**
   - Use `SCANNA_API_KEY` (server-only, never NEXT_PUBLIC_SCANNA_API_KEY)
   - NEXT_PUBLIC_* variables are inlined into client bundles (security risk!)
   - Store secrets in Vercel environment variables
   - Use separate keys for dev/prod

3. **Rate Limiting:**
   - Current implementation: No rate limiting (mock data)
   - Future gateway: Implement per-wallet rate limits
   - Monitor for abuse patterns

4. **Data Privacy:**
   - Mock data is deterministic but safe (no real wallet analysis)
   - Production: Ensure GDPR/privacy compliance
   - Consider caching strategies for frequently queried wallets

---

## Troubleshooting

### "Invalid Solana wallet address format"
- Ensure address is base58-encoded, 32-44 characters
- Check for typos or whitespace

### "Scanna Intent API returned 402"
- Expected behavior for unpaid requests
- Check MCP client wallet has USDC + SOL
- Verify facilitator is running on correct port

### "Analytics shows 'Weather API' instead of 'Scanna Intent API'"
- Check payment metadata in `app/api/intent/route.ts`
- Ensure `description: 'Scanna Intent API request'` is set
- Clear old payments from storage (`data/payments.json`)

### Mock data not changing
- Mock data is deterministic by design (same wallet = same data)
- Try different wallet addresses for varied results
- Check `lib/scanna-client.ts` for generation logic

---

## Deployment Status

1. ✅ **Phase 1 ships in this repository:** Mock API implementation with Zod validation
   - Deterministic mock data generation
   - Smart fallback when Gateway unavailable
   - Filter support (intentType, timeRange, chain)
   - Production-ready out of the box
2. ⚙️ **Phase 2 (Optional - BYO Gateway):** Deploy your own Scanna Intent Gateway
   - Set `SCANNA_GATEWAY_BASE_URL` to your Gateway URL
   - Configure Scanna API key if using real data
   - Automatic fallback to mock if Gateway fails
3. 🚀 **Production Ready:** Works in mock mode or with custom Gateway

---

## Next Steps for Production

1. **Test with mock data**: Works out of the box, no configuration needed
2. **Test end-to-end flow**: Call `get_intent` tool from Claude Desktop
3. **Optional Gateway deployment**:
   - Deploy your own Scanna Intent Gateway (Cloudflare Workers, Vercel Edge, Fastly Compute, etc.)
   - Get Scanna API key from [scanna.xyz](https://scanna.xyz/) (if using real data)
   - Configure authentication in your Gateway
   - Set `SCANNA_GATEWAY_BASE_URL` and `SCANNA_API_KEY` in `.env.local`
   - Monitor performance and costs

**Gateway Deployment Guide:**
- Choose your edge platform (Cloudflare Workers, Vercel Edge Functions, Fastly Compute, AWS Lambda@Edge)
- Create a new edge function that proxies requests to Scanna API
- Inject `SCANNA_API_KEY` server-side in the Gateway
- Return responses with `metadata.dataSource='gateway'` for tracking
- Configure CORS and security headers as needed
- Deploy and set `SCANNA_GATEWAY_BASE_URL` in your facilitator `.env.local`

---

## References

- [x402 Protocol Specification](https://github.com/x402protocol/x402)
- [MCP Protocol Documentation](https://modelcontextprotocol.io)
- [Scanna](https://scanna.xyz/) - Consumer intent data platform
- Edge Platform Docs:
  - [Cloudflare Workers](https://developers.cloudflare.com/workers/)
  - [Vercel Edge Functions](https://vercel.com/docs/functions/edge-functions)
  - [Fastly Compute](https://www.fastly.com/products/edge-compute)
  - [AWS Lambda@Edge](https://aws.amazon.com/lambda/edge/)

---

**Last Updated:** 2025-11-11
**Status:** ✅ Phase 1 ships in repo - Phase 2 (optional Gateway integration) available

---

## Troubleshooting & Technical Notes

### X-PAYMENT-RESPONSE Header Implementation

**Issue**: Payment receipts not displaying transaction details in Claude Desktop

**Cause**: The `/api/settle` endpoint must return fields matching x402 protocol standard:
- `transaction` (not `txHash`)
- `network` (not `networkId`)
- `payer` (required field)

The x402-next middleware automatically builds the `X-PAYMENT-RESPONSE` header from the settle response.
If field names don't match, the header will contain undefined values.

**Solution**: Settle endpoint now returns both x402 standard fields and legacy fields for backwards compatibility.

**Files**:
- `app/api/settle/route.ts` - Returns x402 standard fields
- `lib/types.ts` - SettleResponse interface includes both formats
- `app/api/intent/route.ts` - Relies on middleware (no custom header code)

**Verification**:
```bash
# Test settle response format
curl -X POST http://localhost:3001/api/settle \
  -H "Content-Type: application/json" \
  -d '{ "x402Version": 1, "paymentPayload": {...}, "paymentRequirements": {...} }'

# Check response includes:
{
  "success": true,
  "transaction": "...",  // ✅ x402 standard
  "network": "...",      // ✅ x402 standard
  "payer": "...",        // ✅ x402 standard
  "txHash": "...",       // Legacy (same as transaction)
  "networkId": "..."     // Legacy (same as network)
}
```

### Gateway URL Configuration

**Optional Environment Variable** (only needed if deploying custom Scanna Intent Gateway):
```bash
# In .env.local
# Leave empty to use mock mode (default)
# SCANNA_GATEWAY_BASE_URL=https://intent-gateway.your-domain.com
```

**How It Works**:
1. `lib/scanna-client.ts` checks if `SCANNA_GATEWAY_BASE_URL` is set
2. If set: Calls Gateway directly (bypasses internal proxy to avoid "terminated" error)
3. If not set or fails: Falls back to deterministic mock data
4. Gateway response validated with Zod before returning

**Gateway Call Pattern**:
```typescript
// Direct call (no proxy)
const targetUrl = new URL('/api/intent', process.env.SCANNA_GATEWAY_BASE_URL);
const response = await fetch(targetUrl.toString(), {
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': apiKey // Optional
  },
  signal: AbortSignal.timeout(10000)
});
```

**Avoid Self-Referential Calls**:
The internal proxy route (`/api/intent-gateway/*`) is behind x402 paywall. Server-side
code must call Gateway directly to avoid 402 responses and "terminated" errors.

### Switchboard Oracle Fallback

**Current State**: Running in fallback mode (v3.2.0 SDK breaking changes)

**Behavior**:
- First call: Single warning logged
- Subsequent calls: Silent fallback to mock prices (SOL=$125, USDC=$1)
- No stack trace spam

**Implementation**:
```typescript
// lib/switchboard.ts
let loggedSwitchboardError = false;

async function readFeed(feedPubkey: string) {
  try {
    // ... fetch logic
  } catch (err) {
    if (!loggedSwitchboardError) {
      console.error('⚠️ Switchboard disabled (SDK upgrade needed)');
      loggedSwitchboardError = true;
    }
    return null;
  }
}
```

**Future Work**: Upgrade to Switchboard SDK v3.2.0 with Anchor Program instance pattern.

---

**Last Updated**: 2025-11-11
**Status**: Production-ready with mock mode (default) and optional Gateway integration

