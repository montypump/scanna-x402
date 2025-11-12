# Deployment Guide

This guide covers deploying the Scanna x402 payment facilitator to production environments.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Vercel Deployment](#vercel-deployment)
- [Supabase Configuration](#supabase-configuration)
- [Gateway Deployment](#gateway-deployment)
- [Environment Variables Checklist](#environment-variables-checklist)
- [Post-Deployment Verification](#post-deployment-verification)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

Before deploying, ensure you have:

1. **Wallet Setup**
   - Facilitator wallet with SOL for gas fees
   - Receiver wallet with USDC token account created
   - Keep private keys secure (never commit to git)

2. **Network Selection**
   - `solana-devnet` for testing (free airdrops available)
   - `solana-mainnet-beta` for production (requires real SOL/USDC)

3. **RPC Access**
   - Public RPC: `https://api.mainnet-beta.solana.com` (free, rate-limited)
   - Paid RPC: Recommended for production (QuickNode, Helius, Alchemy)

4. **Accounts Created**
   - [Vercel account](https://vercel.com) (free tier works for testing)
   - [Supabase account](https://supabase.com) (optional, for persistent storage)

---

## Vercel Deployment

### Step 1: Prepare Repository

1. Ensure all changes are committed and pushed to GitHub:
   ```bash
   git add .
   git commit -m "Prepare for deployment"
   git push origin main
   ```

2. Verify build works locally:
   ```bash
   pnpm build
   ```

3. Run environment validation:
   ```bash
   pnpm validate:env
   ```

### Step 2: Import Project to Vercel

1. Go to [Vercel Dashboard](https://vercel.com/dashboard)
2. Click **"Add New..."** → **"Project"**
3. Import your GitHub repository
4. Configure project settings:
   - **Framework Preset:** Next.js
   - **Root Directory:** `./` (default)
   - **Build Command:** `pnpm build` (default)
   - **Output Directory:** `.next` (default)

### Step 3: Configure Environment Variables

In Vercel project settings → Environment Variables, add the following:

#### Required Variables

```bash
# Network Configuration (CRITICAL)
NEXT_PUBLIC_NETWORK=solana-mainnet-beta  # or solana-devnet for testing

# Receiver Address (CRITICAL - where payments are sent)
NEXT_PUBLIC_RECEIVER_ADDRESS=<your-receiver-wallet-public-key>

# Facilitator Wallet (CRITICAL - pays transaction fees)
FACILITATOR_PRIVATE_KEY=<base58-encoded-private-key>
# Alternative: Use WALLET_PATH for file-based wallets (not recommended in production)

# Facilitator URL (CRITICAL - API endpoint)
NEXT_PUBLIC_FACILITATOR_URL=https://your-app.vercel.app/api

# Solana RPC (RECOMMENDED - use paid RPC for reliability)
SOLANA_RPC_URL=https://your-rpc-provider.com
```

#### Optional Variables

```bash
# Scanna Gateway Integration (optional)
SCANNA_GATEWAY_BASE_URL=https://your-gateway.workers.dev
SCANNA_API_KEY=<your-api-key>

# Supabase Storage (optional, for persistent analytics)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>

# Surfpool Mode (DO NOT use in production)
SURFPOOL_MODE=false
```

**Security Notes:**
- Use Vercel's **Environment Variables** UI (encrypted at rest)
- NEVER commit `.env.local` with production keys
- Rotate `FACILITATOR_PRIVATE_KEY` if exposed
- **IMPORTANT:** `SUPABASE_SERVICE_ROLE_KEY` bypasses Row Level Security - server-only, never expose to client!

### Step 4: Deploy

1. Click **"Deploy"** in Vercel
2. Wait for build to complete (~2-5 minutes)
3. Vercel will provide a deployment URL: `https://your-app.vercel.app`

### Step 5: Update NEXT_PUBLIC_FACILITATOR_URL

After first deployment, update the environment variable:

```bash
NEXT_PUBLIC_FACILITATOR_URL=https://your-app.vercel.app/api
```

Then redeploy:
- Go to Vercel Dashboard → Deployments
- Click **"Redeploy"** (necessary for `NEXT_PUBLIC_*` env vars to take effect)

---

## Supabase Configuration

Supabase provides persistent storage for payment analytics. This is **optional** but recommended for production.

### Step 1: Create Supabase Project

1. Go to [Supabase Dashboard](https://supabase.com/dashboard)
2. Click **"New project"**
3. Configure project:
   - **Name:** `scanna-x402-payments`
   - **Database Password:** (save securely)
   - **Region:** Choose closest to your users
   - **Pricing Plan:** Free tier works for testing

### Step 2: Run Database Migrations

1. Install Supabase CLI:
   ```bash
   npm install -g supabase
   ```

2. Link your project:
   ```bash
   supabase link --project-ref <your-project-ref>
   ```

3. Apply migrations (schema in `supabase/migrations/`):
   ```bash
   supabase db push
   ```

   This creates the `payments` table with indexes.

### Step 3: Get API Credentials

1. Go to Supabase Dashboard → Settings → API
2. Copy the following:
   - **Project URL:** `https://your-project.supabase.co`
   - **Service Role Key:** (starts with `eyJ...`) - **WARNING: This is a SECRET with full database access!**

### Step 4: Add to Vercel Environment Variables

```bash
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

**Security Warning:** The service role key bypasses Row Level Security and grants full database access. Keep it secret and never expose to the client!

### Step 5: Verify Connection

After deployment, test database connection:

```bash
curl https://your-app.vercel.app/api/analytics?limit=1
```

If Supabase is configured correctly, you'll see payment records from the database.

**Fallback Behavior:**
- If Supabase is not configured, the app automatically uses filesystem storage (`data/payments.json`)
- No code changes needed - storage backend is auto-detected

---

## Gateway Deployment

The Scanna Intent Gateway is an optional edge proxy that enables external Scanna API integration. It can be deployed on any edge platform.

### Architecture

```
Client → Facilitator → Gateway (Edge Proxy) → Scanna API
                          ↓
                       Injects API Key
```

### Supported Platforms

- **Cloudflare Workers** - Global CDN, 300+ locations
- **Vercel Edge Functions** - Integrated with Next.js deployments
- **Fastly Compute** - Low-latency edge computing
- **AWS Lambda@Edge** - CloudFront edge locations

### Example: Cloudflare Workers Deployment

1. **Create Worker Script:**
   ```javascript
   // scanna-gateway/index.js
   export default {
     async fetch(request, env) {
       const url = new URL(request.url);
       const targetUrl = `https://api.scanna.io${url.pathname}`;

       return fetch(targetUrl, {
         method: request.method,
         headers: {
           'Content-Type': 'application/json',
           'X-API-Key': env.SCANNA_API_KEY, // Injected server-side
         },
         body: request.body,
       });
     }
   };
   ```

2. **Deploy to Cloudflare:**
   ```bash
   npm install -g wrangler
   wrangler login
   wrangler deploy
   ```

3. **Set Environment Variable:**
   ```bash
   wrangler secret put SCANNA_API_KEY
   # Enter your Scanna API key when prompted
   ```

4. **Update Facilitator Config:**
   Add to Vercel environment variables:
   ```bash
   SCANNA_GATEWAY_BASE_URL=https://scanna-gateway.your-domain.workers.dev
   ```

### Smart Fallback

The facilitator automatically falls back to mock data if Gateway is unavailable:

```typescript
// lib/scanna-client.ts
if (gatewayUrl) {
  try {
    return await fetchFromGateway(request);
  } catch (error) {
    console.warn('Gateway failed, using mock data');
    return generateMockData(request);
  }
} else {
  return generateMockData(request);
}
```

This ensures the demo works even without Gateway integration.

---

## Environment Variables Checklist

Use this checklist to verify all required variables are set:

### Critical (App Will Not Start Without These)

- [ ] `NEXT_PUBLIC_NETWORK` - Network identifier (`solana-devnet` or `solana-mainnet-beta`)
- [ ] `NEXT_PUBLIC_RECEIVER_ADDRESS` - Receiver wallet public key
- [ ] `NEXT_PUBLIC_FACILITATOR_URL` - API endpoint URL
- [ ] `FACILITATOR_PRIVATE_KEY` or `WALLET_PATH` - Facilitator wallet credentials

### Recommended for Production

- [ ] `SOLANA_RPC_URL` - Paid RPC endpoint (for reliability)
- [ ] `SUPABASE_URL` - Supabase project URL (for persistent storage)
- [ ] `SUPABASE_SERVICE_ROLE_KEY` - Supabase service role key (for persistent storage, server-only)

### Optional Enhancements

- [ ] `SCANNA_GATEWAY_BASE_URL` - Gateway proxy URL (for live Scanna API integration)
- [ ] `SCANNA_API_KEY` - Scanna API key (if Gateway requires it)

### Development Only (DO NOT Use in Production)

- [ ] `SURFPOOL_MODE=true` - Redirects to local Surfpool (localhost:8899)

### Validation

Run the validation script locally before deploying:

```bash
pnpm validate:env
```

Expected output:
```
✅ Network
✅ Receiver Address
✅ Facilitator URL
✅ Facilitator Wallet
⚠️  Scanna Gateway (optional)

✅ All environment checks passed!
```

---

## Post-Deployment Verification

After deployment, verify everything works:

### 1. Health Check

```bash
curl https://your-app.vercel.app/api/health
```

Expected response:
```json
{
  "status": "ok",
  "timestamp": 1234567890,
  "network": "solana-mainnet-beta",
  "receiverAddress": "CmG...",
  "facilitatorAddress": "DYw...",
  "storage": "supabase"
}
```

### 2. Payment Flow Test

```bash
# Request a paid endpoint (should return 402 Payment Required)
curl -i https://your-app.vercel.app/api/intent?walletAddress=test

# Check for X-PAYMENT-REQUEST header with base64-encoded payment payload
```

### 3. Analytics Dashboard

Visit your deployment URL to view the analytics dashboard:
```
https://your-app.vercel.app/dashboard
```

Verify:
- Recent payments list (empty on fresh deployment)
- Total revenue counter
- API endpoint pricing cards

### 4. MCP Integration Test

Update your Claude Desktop config with production URL:

```json
{
  "mcpServers": {
    "scanna-x402": {
      "command": "node",
      "args": ["/path/to/mcp-server/dist/index.js"],
      "env": {
        "NEXT_PUBLIC_NETWORK": "solana-mainnet-beta",
        "NEXT_PUBLIC_FACILITATOR_URL": "https://your-app.vercel.app/api",
        "WALLET_PATH": "/path/to/wallets/mcp-client.json"
      }
    }
  }
}
```

Ask Claude: "Get consumer intent insights for wallet DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK"

Verify payment completes and data is returned.

### 5. Solana Explorer Verification

Check transactions on-chain:

1. Go to [Solana Explorer](https://explorer.solana.com)
2. Search for your receiver address
3. Verify USDC transfers appear in transaction history
4. Check transaction details show correct amounts

---

## Troubleshooting

### Deployment Fails with Build Error

**Symptom:** Vercel build fails with TypeScript errors

**Solution:**
```bash
# Run locally first
pnpm tsc --noEmit
pnpm build

# Fix any errors, then push and redeploy
```

### "Invalid Receiver Address" Error on Startup

**Symptom:** Logs show "RECEIVER ADDRESS IS STILL A TEMPLATE"

**Solution:**
1. Go to Vercel → Settings → Environment Variables
2. Update `NEXT_PUBLIC_RECEIVER_ADDRESS` with your actual wallet address
3. Redeploy

### Payments Fail with "Insufficient Funds"

**Symptom:** MCP requests return 402 but payment never completes

**Solution:**
```bash
# Check MCP client wallet balances
solana balance $(solana-keygen pubkey wallets/mcp-client.json) --url mainnet-beta
spl-token balance EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v \
  --owner $(solana-keygen pubkey wallets/mcp-client.json) \
  --url mainnet-beta

# Fund with SOL (for gas) and USDC (for payments)
```

### "Transaction Simulation Failed"

**Symptom:** Verify phase returns simulation error

**Solution:**
- Ensure receiver wallet has USDC token account created
- Check facilitator wallet has sufficient SOL for gas fees
- Verify network identifier matches wallet funding (devnet vs mainnet)

### Supabase Connection Fails

**Symptom:** Analytics dashboard empty despite payments

**Solution:**
1. Verify `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in Vercel
2. Check Supabase dashboard for table existence: `payments`
3. Run migrations if missing: `supabase db push`
4. Check Supabase logs for permission errors

### RPC Rate Limiting

**Symptom:** Frequent "429 Too Many Requests" errors

**Solution:**
- Switch to paid RPC provider (QuickNode, Helius, Alchemy)
- Set `SOLANA_RPC_URL` in Vercel environment variables
- Avoid using public RPC in production

### Gateway Integration Fails

**Symptom:** `/api/intent-gateway` returns 503 Service Unavailable

**Solution:**
- Verify `SCANNA_GATEWAY_BASE_URL` is correct
- Check Gateway deployment is running
- Test Gateway directly: `curl https://your-gateway.workers.dev/health`
- App will automatically fall back to mock data if Gateway unavailable

---

## Security Best Practices

1. **Private Key Management**
   - Use Vercel environment variables (encrypted at rest)
   - NEVER commit wallet files or `.env.local` to git
   - Rotate keys if exposed or for production deployments
   - Use minimal SOL in facilitator (only for gas fees)

2. **RPC Security**
   - Use paid RPC with authentication
   - Set rate limits on RPC provider dashboard
   - Monitor RPC usage for unusual spikes

3. **Supabase Security**
   - Use Row Level Security (RLS) policies
   - Restrict public access to read-only operations
   - Never expose service role key in client code

4. **Gateway Security**
   - Keep `SCANNA_API_KEY` in Gateway env only (never in facilitator)
   - Use CORS policies to restrict Gateway access
   - Enable authentication on Gateway if public

5. **Monitoring**
   - Set up Vercel alerts for high error rates
   - Monitor wallet balances (facilitator SOL, MCP client USDC)
   - Check Supabase database size (free tier has limits)
   - Review Solana Explorer for suspicious transactions

---

## Production Checklist

Before going live on mainnet:

- [ ] All environment variables set in Vercel
- [ ] Using `solana-mainnet-beta` network
- [ ] Using paid Solana RPC (not public RPC)
- [ ] Receiver wallet has USDC token account created
- [ ] Facilitator wallet funded with SOL (0.1-0.5 SOL recommended)
- [ ] MCP client wallet funded with SOL + USDC
- [ ] Supabase database configured (optional but recommended)
- [ ] Gateway deployed (optional but recommended)
- [ ] Tested end-to-end payment flow with small amounts
- [ ] Verified transactions appear on Solana Explorer
- [ ] Analytics dashboard shows payments correctly
- [ ] Claude Desktop MCP integration tested
- [ ] Private keys rotated from development wallets
- [ ] Monitoring and alerts configured

---

## Need Help?

- **Documentation:** [GitHub Repository](https://github.com/montypump/scanna-x402)
- **Issues:** [Report a bug](https://github.com/montypump/scanna-x402/issues)
- **x402 Protocol:** [x402 Spec](https://github.com/x402protocol/x402)
- **MCP Protocol:** [MCP Docs](https://modelcontextprotocol.io)

---

**Happy deploying! 🚀**
