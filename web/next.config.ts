import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  async rewrites() {
    const api = (process.env.API_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
    return [
      { source: '/api/:path*', destination: `${api}/api/:path*` },
      { source: '/auth/:path*', destination: `${api}/auth/:path*` },
      { source: '/uploads/:path*', destination: `${api}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
