import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@electric-sql/pglite', 'pdf-lib', 'unpdf'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
