import { Address } from 'viem'
import { paymentMiddleware, Resource, Network } from 'x402-next'
import { NextRequest } from 'next/server'

// Note: Startup validation is done in API routes (lib/startup-checks.ts)
// Cannot run validation here due to Edge Runtime limitations

/**
 * Convert canonical Solana network identifiers to x402-next Network format
 *
 * x402-next v0.7.1 expects:
 *   - "solana" for mainnet (NOT "solana-mainnet-beta")
 *   - "solana-devnet" for devnet
 *
 * We use canonical identifiers internally for wallet compatibility and SURFPOOL_MODE,
 * but must map to x402 format at the middleware boundary.
 */
function toX402Network(canonicalNetwork: string): Network {
  const networkMap: Record<string, Network> = {
    'solana-mainnet-beta': 'solana' as Network,
    'solana-devnet': 'solana-devnet' as Network,
    'solana': 'solana' as Network, // Pass through if already in x402 format
  }

  return networkMap[canonicalNetwork] || ('solana' as Network)
}

const address = process.env.NEXT_PUBLIC_RECEIVER_ADDRESS as Address
const canonicalNetwork = process.env.NEXT_PUBLIC_NETWORK || 'solana-mainnet-beta'
const network = toX402Network(canonicalNetwork)
const facilitatorUrl = process.env.NEXT_PUBLIC_FACILITATOR_URL as Resource
const cdpClientKey = process.env.NEXT_PUBLIC_CDP_CLIENT_KEY as string

const x402PaymentMiddleware = paymentMiddleware(
  address,
  {
    // Scanna Consumer Intent API - AI-powered wallet behavior insights
    '/api/intent': {
      price: '$0.05',
      config: {
        description: 'Scanna Consumer Intent API - Wallet behavior insights',
      },
      network,
    },
    // Intent Gateway Proxy - Routes through to Scanna Intent Gateway
    '/api/intent-gateway': {
      price: '$0.03',
      config: {
        description: 'Scanna Intent Gateway - Routes to external Scanna API proxy',
      },
      network,
    },
  },
  {
    url: facilitatorUrl, // Points to local facilitator: http://localhost:3001/api
  },
  {
    cdpClientKey,
    appLogo: '/logos/scanna.png',
    appName: 'Scanna x402',
    sessionTokenEndpoint: '/api/x402/session-token',
  },
)

export const middleware = (req: NextRequest) => {
  const delegate = x402PaymentMiddleware as unknown as (
    request: NextRequest,
  ) => ReturnType<typeof x402PaymentMiddleware>
  return delegate(req)
}

// Configure which paths the middleware should run on
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (metadata files)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
    '/', // Include the root path explicitly
  ],
}
