import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  // development only: lets phones on the home network (http://192.168.2.x:3000) load the dev server's
  // scripts and hot-reload socket, which Next.js otherwise blocks for any origin but localhost
  allowedDevOrigins: ['192.168.2.*'],
  // the app does not use next/image; this also switches off the /_next/image endpoint
  images: { unoptimized: true },
  // The local data folder (SQLite store, the count-in recording) must never be traced into the standalone
  // build / Docker image. Next.js matches these patterns as substrings of each traced path, so a plain
  // 'data/**' also throws out node_modules/form-data, which axios needs: every API route then fails with
  // "Cannot find module 'form-data'". Keep the leading slash and the file extensions.
  // Guarded by src/lib/server/tracing.test.ts.
  outputFileTracingExcludes: { '*': ['/data/*.sqlite*', '/data/*.wav', '/data/hub/*.json'] },
  serverExternalPackages: ['@churchtools/churchtools-client', 'axios', 'axios-cookiejar-support', 'tough-cookie'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          // the microphone is never used; wake lock keeps the screen on while playing
          { key: 'Permissions-Policy', value: 'microphone=(), camera=(), geolocation=()' },
        ],
      },
      {
        // the service worker must always be revalidated so updates reach the phones
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      },
    ];
  },
};

export default nextConfig;
