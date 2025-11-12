import type { Metadata } from 'next'
// Geist fonts via Fontsource (offline-friendly, no Google CDN dependency)
// Source: https://fontsource.org/fonts/geist (SIL OFL 1.1 License)
import '@fontsource/geist-sans/400.css'
import '@fontsource/geist-sans/500.css'
import '@fontsource/geist-sans/600.css'
import '@fontsource/geist-sans/700.css'
import '@fontsource/geist-mono/400.css'
import '@fontsource/geist-mono/500.css'
import '@fontsource/geist-mono/600.css'
import '@fontsource/geist-mono/700.css'
import './globals.css'
import { runStartupChecks } from '@/lib/startup-checks'

// Run startup validation checks on app initialization
// This ensures configuration is valid before any page loads
runStartupChecks()

export const metadata: Metadata = {
  title: 'Solana x402 Template',
  description: 'This is a Next.js template with Solana payment integration using the x402 protocol.',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  )
}
