'use client';

/**
 * Scanna x402 Dashboard
 *
 * Displays real-time payment analytics and transaction history
 * Supports canonical Solana networks: solana-devnet, solana-mainnet-beta
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface PaymentAnalytics {
  totalTransactions: number;
  totalVolume: string;
  successRate: number;
  recentPayments: Array<{
    id: string;
    signature: string;
    sender: string;
    recipient: string;
    amount: string;
    token: string;
    status: string;
    timestamp: number;
    txHash?: string;
    network: string;
    metadata?: {
      resource?: string;
      description?: string;
      scheme?: string;
      dataSource?: 'mock' | 'gateway' | 'scanna';
    };
  }>;
  timestamp: number;
  priceData?: {
    usdcPrice: number;
    solPrice: number;
    timestamp: number;
    source: 'switchboard' | 'mock' | 'fallback';
  };
}

export default function Dashboard() {
  const [analytics, setAnalytics] = useState<PaymentAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [network, setNetwork] = useState<string>('solana-mainnet-beta');

  const fetchAnalytics = async () => {
    try {
      const response = await fetch('/api/analytics?limit=20');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      const data = await response.json();
      setAnalytics(data);
      setError(null);
    } catch (err) {
      console.error('Failed to fetch analytics:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Get network from environment (canonical Solana identifier)
    setNetwork(process.env.NEXT_PUBLIC_NETWORK || 'solana-mainnet-beta');

    // Initial fetch
    fetchAnalytics();

    // Auto-refresh every 10 seconds
    const interval = setInterval(fetchAnalytics, 10000);

    return () => clearInterval(interval);
  }, []);

  const getExplorerUrl = (signature: string, networkType: string) => {
    if (networkType === 'solana-devnet') {
      return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
    } else {
      // solana-mainnet-beta or any mainnet variant
      return `https://explorer.solana.com/tx/${signature}`;
    }
  };

  const formatTimestamp = (timestamp: number) => {
    return new Date(timestamp).toLocaleString();
  };

  const formatAmount = (amount: string, token: string) => {
    const atomicAmount = BigInt(amount);
    const decimals = 6; // USDC/CASH have 6 decimals
    const divisor = BigInt(10 ** decimals);
    const wholeUnits = Number(atomicAmount / divisor);
    const fractionalUnits = Number(atomicAmount % divisor);
    const formatted = `${wholeUnits}.${fractionalUnits.toString().padStart(decimals, '0')}`;
    return `${formatted} ${token.split('/').pop()?.toUpperCase() || token}`;
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      verified: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
      settled: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
      failed: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
      pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
    };

    return (
      <span
        className={`px-2 py-1 rounded-full text-xs font-medium ${
          styles[status] || 'bg-gray-100 text-gray-800'
        }`}
      >
        {status}
      </span>
    );
  };

  const getNetworkBadge = (networkType: string) => {
    const badges: Record<string, { label: string; color: string }> = {
      'solana-devnet': { label: 'Devnet', color: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200' },
      'solana-mainnet-beta': { label: 'Mainnet', color: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' },
    };

    // Check if SURFPOOL_MODE is active (client-side check via network config)
    const isSurfpool = networkType === 'solana-mainnet-beta' && process.env.NEXT_PUBLIC_APP_URL?.includes('localhost');
    const badge = isSurfpool
      ? { label: 'Surfpool (Local)', color: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200' }
      : badges[networkType] || { label: networkType, color: 'bg-gray-100 text-gray-800' };

    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${badge.color}`}>
        {badge.label}
      </span>
    );
  };

  const getDataSourceBadge = (dataSource?: 'mock' | 'gateway' | 'scanna') => {
    if (!dataSource) return null;

    const badges: Record<string, { label: string; color: string; emoji: string }> = {
      mock: {
        label: 'Mock',
        color: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
        emoji: '📝'
      },
      gateway: {
        label: 'Gateway',
        color: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
        emoji: '⚡'
      },
      scanna: {
        label: 'Live',
        color: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
        emoji: '🔴'
      },
    };

    const badge = badges[dataSource];

    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${badge.color}`} title={`Data source: ${dataSource}`}>
        {badge.emoji} {badge.label}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-black">
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent align-[-0.125em] motion-reduce:animate-[spin_1.5s_linear_infinite]"></div>
          <p className="mt-4 text-gray-600 dark:text-gray-400">Loading analytics...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-black">
        <div className="text-center max-w-md">
          <h2 className="text-2xl font-bold text-red-600 mb-4">Error Loading Dashboard</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">{error}</p>
          <button
            onClick={fetchAnalytics}
            className="px-6 py-3 bg-neutral-800 text-white rounded-lg font-semibold hover:opacity-90 transition-opacity"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black py-8 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-bold mb-2">Scanna x402</h1>
              <p className="text-gray-600 dark:text-gray-400">
                Real-time payment analytics and transaction history
              </p>
            </div>
            <div className="flex gap-2">
              {getNetworkBadge(network)}
              <Link
                href="/"
                className="px-4 py-2 bg-neutral-800 text-white rounded-lg font-semibold hover:opacity-90 transition-opacity"
              >
                Home
              </Link>
            </div>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white dark:bg-neutral-900 rounded-lg shadow-lg p-6">
            <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-2">
              Total Transactions
            </h3>
            <p className="text-3xl font-bold">{analytics?.totalTransactions || 0}</p>
          </div>

          <div className="bg-white dark:bg-neutral-900 rounded-lg shadow-lg p-6">
            <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-2">
              Total Volume
            </h3>
            <p className="text-3xl font-bold">
              {analytics?.totalVolume
                ? formatAmount(analytics.totalVolume, 'USDC')
                : '0 USDC'}
            </p>
          </div>

          <div className="bg-white dark:bg-neutral-900 rounded-lg shadow-lg p-6">
            <h3 className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-2">
              Success Rate
            </h3>
            <p className="text-3xl font-bold">
              {analytics?.successRate?.toFixed(1) || '0.0'}%
            </p>
          </div>
        </div>

        {/* Live Prices (Switchboard Oracle) */}
        {analytics?.priceData && (
          <div className="bg-white dark:bg-neutral-900 rounded-lg shadow-lg p-6 mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold">Live Prices</h2>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2 py-1 rounded-full text-xs font-medium ${
                    analytics.priceData.source === 'switchboard'
                      ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                      : analytics.priceData.source === 'mock'
                      ? 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200'
                      : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200'
                  }`}
                >
                  Source: {analytics.priceData.source === 'switchboard' ? 'Switchboard' : analytics.priceData.source === 'mock' ? 'Mock' : 'Fallback'}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex items-center justify-between p-4 bg-zinc-50 dark:bg-neutral-800 rounded-lg">
                <div>
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-1">
                    SOL/USD
                  </p>
                  <p className="text-3xl font-bold">${analytics.priceData.solPrice.toFixed(2)}</p>
                </div>
                <div className="text-4xl">☀️</div>
              </div>
              <div className="flex items-center justify-between p-4 bg-zinc-50 dark:bg-neutral-800 rounded-lg">
                <div>
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-400 mb-1">
                    USDC/USD
                  </p>
                  <p className="text-3xl font-bold">${analytics.priceData.usdcPrice.toFixed(4)}</p>
                </div>
                <div className="text-4xl">💵</div>
              </div>
            </div>
            <p className="mt-4 text-xs text-gray-500 dark:text-gray-400">
              {analytics.priceData.source === 'switchboard'
                ? 'Live oracle data from Switchboard On-Demand feeds'
                : analytics.priceData.source === 'mock'
                ? 'Mock prices (Switchboard disabled or feeds not configured)'
                : 'Fallback prices (Switchboard feeds unavailable)'}
            </p>
          </div>
        )}

        {/* Recent Payments */}
        <div className="bg-white dark:bg-neutral-900 rounded-lg shadow-lg p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold">Recent Payments</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Auto-refreshes every 10s
            </p>
          </div>

          {analytics?.recentPayments && analytics.recentPayments.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b dark:border-neutral-700">
                  <tr>
                    <th className="text-left py-3 px-2 text-sm font-medium text-gray-600 dark:text-gray-400">
                      Status
                    </th>
                    <th className="text-left py-3 px-2 text-sm font-medium text-gray-600 dark:text-gray-400">
                      Time
                    </th>
                    <th className="text-left py-3 px-2 text-sm font-medium text-gray-600 dark:text-gray-400">
                      Amount
                    </th>
                    <th className="text-left py-3 px-2 text-sm font-medium text-gray-600 dark:text-gray-400">
                      Sender
                    </th>
                    <th className="text-left py-3 px-2 text-sm font-medium text-gray-600 dark:text-gray-400">
                      Resource
                    </th>
                    <th className="text-left py-3 px-2 text-sm font-medium text-gray-600 dark:text-gray-400">
                      Source
                    </th>
                    <th className="text-left py-3 px-2 text-sm font-medium text-gray-600 dark:text-gray-400">
                      Transaction
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.recentPayments.map((payment) => (
                    <tr
                      key={payment.id}
                      className="border-b dark:border-neutral-800 hover:bg-gray-50 dark:hover:bg-neutral-800"
                    >
                      <td className="py-3 px-2">{getStatusBadge(payment.status)}</td>
                      <td className="py-3 px-2 text-sm">
                        {formatTimestamp(payment.timestamp)}
                      </td>
                      <td className="py-3 px-2 font-mono text-sm">
                        {formatAmount(payment.amount, payment.token)}
                      </td>
                      <td className="py-3 px-2 font-mono text-xs">
                        {payment.sender.slice(0, 8)}...{payment.sender.slice(-6)}
                      </td>
                      <td className="py-3 px-2 text-sm">
                        {payment.metadata?.description || 'N/A'}
                      </td>
                      <td className="py-3 px-2">
                        {getDataSourceBadge(payment.metadata?.dataSource)}
                      </td>
                      <td className="py-3 px-2">
                        {payment.signature ? (
                          <a
                            href={getExplorerUrl(payment.signature, payment.network)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 text-sm font-mono"
                          >
                            {payment.signature.slice(0, 8)}...
                          </a>
                        ) : (
                          <span className="text-gray-400 text-sm">Pending</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-12">
              <p className="text-gray-600 dark:text-gray-400 mb-4">
                No payments recorded yet
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-500">
                Try accessing the{' '}
                <Link href="/api/intent?walletAddress=DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK" className="text-blue-600 hover:underline">
                  Scanna Intent API
                </Link>{' '}
                to make your first payment
              </p>
            </div>
          )}
        </div>

        {/* API Info */}
        <div className="mt-8 bg-white dark:bg-neutral-900 rounded-lg shadow-lg p-6">
          <h2 className="text-2xl font-bold mb-4">API Endpoints</h2>
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <code className="px-3 py-1 bg-blue-100 dark:bg-blue-900 rounded text-sm font-mono">
                GET
              </code>
              <div>
                <p className="font-mono text-sm">/api/intent?walletAddress=ADDRESS</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Scanna Consumer Intent API - Wallet behavior insights ($0.05 per request)
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">
                  Data source: Mock (toggles to Gateway when SCANNA_GATEWAY_BASE_URL is set)
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <code className="px-3 py-1 bg-blue-100 dark:bg-blue-900 rounded text-sm font-mono">
                ALL
              </code>
              <div>
                <p className="font-mono text-sm">/api/intent-gateway/...</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Scanna Intent Gateway Proxy - Direct Gateway access ($0.03 per request)
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">
                  Returns 503 if Gateway URL not configured. Preserves rate-limit headers when live.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <code className="px-3 py-1 bg-green-100 dark:bg-green-900 rounded text-sm font-mono">
                GET
              </code>
              <div>
                <p className="font-mono text-sm">/api/analytics</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Payment analytics and statistics (free)
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <code className="px-3 py-1 bg-green-100 dark:bg-green-900 rounded text-sm font-mono">
                GET
              </code>
              <div>
                <p className="font-mono text-sm">/api/supported</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Supported payment schemes and networks (free)
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Configuration Section */}
        <div className="mt-8 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950 dark:to-purple-950 rounded-lg shadow-lg p-6 border border-blue-200 dark:border-blue-800">
          <div className="flex items-start gap-3">
            <span className="text-2xl">⚙️</span>
            <div>
              <h2 className="text-xl font-bold mb-2">Scanna API Configuration</h2>
              <p className="text-sm text-gray-700 dark:text-gray-300 mb-3">
                The Scanna Intent API runs in <strong>mock mode by default</strong>, providing deterministic demo data.
                To connect to real Scanna API data:
              </p>
              <ul className="list-disc list-inside text-sm text-gray-600 dark:text-gray-400 space-y-1">
                <li>Deploy your own Scanna Intent Gateway (edge proxy)</li>
                <li>Obtain a Scanna API key (contact Scanna for access)</li>
                <li>Set <code className="bg-gray-200 dark:bg-gray-800 px-1 rounded">SCANNA_GATEWAY_BASE_URL</code> in <code className="bg-gray-200 dark:bg-gray-800 px-1 rounded">.env.local</code></li>
                <li>Configure <code className="bg-gray-200 dark:bg-gray-800 px-1 rounded">SCANNA_API_KEY</code> for authentication</li>
              </ul>
              <p className="text-xs text-gray-500 dark:text-gray-500 mt-3">
                Mock mode works out of the box - no configuration needed. Automatic fallback to mock data if Gateway fails.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-gray-600 dark:text-gray-400">
          <p>
            Scanna x402 Payment Facilitator • Network: {network} • Last updated:{' '}
            {analytics?.timestamp ? formatTimestamp(analytics.timestamp) : 'N/A'}
          </p>
        </div>
      </div>
    </div>
  );
}
