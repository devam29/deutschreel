import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@electric-sql/pglite', 'pdf-lib', 'unpdf'],
  images: {
    unoptimized: true,
  },
  // Files the server reads while running: they must travel with the deployment.
  outputFileTracingIncludes: {
    '/api/**/*': [
      './content/friday/**/*',
      './content/grammar/**/*',
      './content/vocab/*.json',
      './src/db/schema.sql',
    ],
  },
  // The local database engine and the course PDFs have no place online.
  outputFileTracingExcludes: {
    '/**/*': ['./syllabus_pdfs/**/*', './_archive/**/*', './.data/**/*'],
  },
  // true on Vercel, so screens can explain what works only on the laptop.
  env: { NEXT_PUBLIC_HOSTED: process.env.VERCEL ? '1' : '' },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' }, // nobody may show the app inside their own page
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, // keep search engines out
          { key: 'Permissions-Policy', value: 'microphone=(self), camera=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
