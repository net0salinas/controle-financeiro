import type { NextConfig } from 'next';

// Export estático: o mesmo build serve para a web (Vercel/PWA) e, depois,
// para o aplicativo desktop (Electron carregando a pasta exportada).
const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true
};

export default nextConfig;
