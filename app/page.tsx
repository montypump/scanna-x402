import Link from 'next/link'

export default function Home() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex min-h-screen w-full max-w-3xl flex-col items-center justify-between py-32 px-16 bg-white dark:bg-black sm:items-start">
        <div className="w-full">
          <h1 className="text-4xl font-bold mb-4">Scanna x402</h1>
          <p className="text-gray-600 dark:text-gray-400 mb-2">
            AI agents autonomously pay for consumer intent data using x402 on Solana
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-500 mb-8">
            MCP Server + Payment Facilitator • Devnet and Mainnet
          </p>

          <div className="mb-8">
            <h2 className="text-xl font-semibold mb-3">Dashboard</h2>
            <Link
              href="/dashboard"
              className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:opacity-90 transition-opacity"
            >
              View Analytics Dashboard 📊
            </Link>
          </div>

          <div className="mb-8">
            <h2 className="text-xl font-semibold mb-3">Scanna Consumer Intent API</h2>
            <div className="flex flex-col gap-3">
              <Link
                href="/api/intent?walletAddress=DYw8jCTfwHNRJhhmFcbXvVDTqWMEVFBX6ZKUmG5CNSKK"
                className="inline-block px-6 py-3 bg-neutral-800 text-white rounded-lg font-semibold hover:opacity-90 transition-opacity"
              >
                Try Intent API (Demo Wallet) 🔍
              </Link>
              <p className="text-sm text-gray-500 dark:text-gray-500">
                AI-powered wallet intent analysis: $0.05 per lookup
              </p>
              <p className="text-xs text-gray-400 dark:text-gray-600">
                Get wallet behavior insights, persona analysis, and transaction patterns
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
