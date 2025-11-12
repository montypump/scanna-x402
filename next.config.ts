import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.giphy.com',
      },
    ],
  },
  // Only mark peer dependencies as external (not Switchboard itself)
  serverExternalPackages: [
    'tweetnacl',
    'yaml',
  ],
  // Empty Turbopack config to acknowledge we're using it
  turbopack: {},
}

export default nextConfig
