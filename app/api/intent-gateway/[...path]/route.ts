/**
 * Scanna Intent Gateway Proxy Route
 *
 * This route forwards requests to the Scanna Intent Gateway (edge proxy)
 * and preserves all headers, especially rate-limit and x402 payment headers.
 *
 * Path: /api/intent-gateway/[...path]
 * Example: /api/intent-gateway/intent → https://intent-gateway.your-domain.com/intent
 *
 * Features:
 * - Forwards all HTTP methods (GET, POST, etc.)
 * - Preserves request/response headers (rate limits, X-PAYMENT-RESPONSE)
 * - Logs errors and Gateway responses for debugging
 * - Protected by x402 middleware (configured in middleware.ts)
 * - Falls back to mock if Gateway unavailable (via lib/scanna-client.ts)
 */

import { NextRequest, NextResponse } from 'next/server';
import { getScannaApiUrl } from '@/lib/scanna-client';

/**
 * Rate-limit headers to preserve from Gateway responses
 */
const RATE_LIMIT_HEADERS = [
  'X-RateLimit-Limit',
  'X-RateLimit-Remaining',
  'X-RateLimit-Reset',
  'Retry-After',
  'RateLimit-Limit',
  'RateLimit-Remaining',
  'RateLimit-Reset',
];

/**
 * x402 payment headers to preserve
 */
const PAYMENT_HEADERS = [
  'X-PAYMENT-RESPONSE',
  'X-Payment-Signature',
  'X-Payment-Status',
];

/**
 * Handle all HTTP methods (GET, POST, PUT, DELETE, etc.)
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return handleProxyRequest(request, await params);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return handleProxyRequest(request, await params);
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return handleProxyRequest(request, await params);
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return handleProxyRequest(request, await params);
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return handleProxyRequest(request, await params);
}

/**
 * Proxy request to Scanna Intent Gateway
 */
async function handleProxyRequest(
  request: NextRequest,
  params: { path: string[] }
): Promise<Response> {
  const gatewayUrl = getScannaApiUrl();
  // API key is server-only (never exposed to client)
  const apiKey = process.env.SCANNA_API_KEY;

  // If Gateway URL not configured, return placeholder response
  if (!gatewayUrl) {
    console.log('[Proxy] ⚠️  Gateway URL not configured');
    return NextResponse.json(
      {
        error: 'Gateway proxy not configured',
        message: 'Set SCANNA_GATEWAY_BASE_URL to enable Gateway integration',
        hint: 'The /api/intent endpoint uses mock data when Gateway is unavailable',
      },
      { status: 503 }
    );
  }

  try {
    // Build target URL from path params
    const targetPath = params.path.join('/');
    const { searchParams } = new URL(request.url);
    const queryString = searchParams.toString();
    const targetUrl = `${gatewayUrl}/${targetPath}${queryString ? `?${queryString}` : ''}`;

    console.log('[Proxy] 🔄 Forwarding request to Gateway');
    console.log('[Proxy] Method:', request.method);
    console.log('[Proxy] Target:', targetUrl);

    // Prepare headers for Gateway request
    const headers = new Headers();

    // Add API key if configured
    if (apiKey) {
      headers.set('X-API-Key', apiKey);
    }

    // Forward Content-Type from original request if present
    const requestContentType = request.headers.get('Content-Type');
    if (requestContentType) {
      headers.set('Content-Type', requestContentType);
    }

    // Forward selected headers from original request
    const forwardHeaders = ['User-Agent', 'Accept', 'Accept-Language'];
    forwardHeaders.forEach((name) => {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    });

    // Prepare request body if present
    let body: string | undefined;
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      body = await request.text();
      console.log('[Proxy] Body length:', body.length, 'bytes');
    }

    // Forward request to Gateway
    const gatewayResponse = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      signal: AbortSignal.timeout(15000), // 15s timeout
    });

    console.log('[Proxy] Gateway response status:', gatewayResponse.status);

    // Get response body as ArrayBuffer for true passthrough (supports all content types)
    const responseBody = await gatewayResponse.arrayBuffer();

    // Build response headers, preserving all important headers from Gateway
    const responseHeaders = new Headers();

    // Preserve Gateway's Content-Type (critical for non-JSON responses)
    const contentType = gatewayResponse.headers.get('Content-Type') || 'application/json';
    responseHeaders.set('Content-Type', contentType);

    // Preserve Content-Length if present
    const contentLength = gatewayResponse.headers.get('Content-Length');
    if (contentLength) {
      responseHeaders.set('Content-Length', contentLength);
    }

    // Preserve Content-Encoding if present
    const contentEncoding = gatewayResponse.headers.get('Content-Encoding');
    if (contentEncoding) {
      responseHeaders.set('Content-Encoding', contentEncoding);
    }

    // Preserve rate-limit headers
    RATE_LIMIT_HEADERS.forEach((name) => {
      const value = gatewayResponse.headers.get(name);
      if (value) {
        responseHeaders.set(name, value);
        console.log(`[Proxy] Rate limit header: ${name} = ${value}`);
      }
    });

    // Preserve payment headers
    PAYMENT_HEADERS.forEach((name) => {
      const value = gatewayResponse.headers.get(name);
      if (value) {
        responseHeaders.set(name, value);
        console.log(`[Proxy] Payment header: ${name} = ${value}`);
      }
    });

    // Log rate-limit status if present
    const rateLimitRemaining = gatewayResponse.headers.get('X-RateLimit-Remaining');
    const rateLimitReset = gatewayResponse.headers.get('X-RateLimit-Reset');
    if (rateLimitRemaining && rateLimitReset) {
      const resetDate = new Date(parseInt(rateLimitReset) * 1000);
      console.log(`[Proxy] Rate limit: ${rateLimitRemaining} requests remaining (resets at ${resetDate.toISOString()})`);
    }

    console.log(`[Proxy] Response size: ${responseBody.byteLength} bytes, Content-Type: ${contentType}`);

    // Return Gateway response with true passthrough (no JSON re-encoding)
    // Uses native Response constructor instead of NextResponse.json() to preserve exact bytes
    return new Response(responseBody, {
      status: gatewayResponse.status,
      statusText: gatewayResponse.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    // Handle errors (network, timeout, etc.)
    console.error('[Proxy] ❌ Gateway request failed:', error);

    if (error instanceof Error) {
      // Check for timeout
      if (error.name === 'AbortError') {
        return NextResponse.json(
          {
            error: 'Gateway timeout',
            message: 'Gateway did not respond within 15 seconds',
            gatewayUrl: gatewayUrl,
          },
          { status: 504 }
        );
      }

      // Network or other errors
      return NextResponse.json(
        {
          error: 'Gateway request failed',
          message: error.message,
          gatewayUrl: gatewayUrl,
          hint: 'Check Gateway deployment status and network connectivity',
        },
        { status: 502 }
      );
    }

    // Unknown error
    return NextResponse.json(
      {
        error: 'Unknown Gateway error',
        message: 'An unexpected error occurred while contacting the Gateway',
      },
      { status: 500 }
    );
  }
}
