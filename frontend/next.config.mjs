/** @type {import('next').NextConfig} */
const isStatic = process.env.STATIC_EXPORT === "1";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig = {
  basePath,
  assetPrefix: basePath || undefined,
  reactStrictMode: true,
  // static export → deploy anywhere (Vercel/Netlify/GitHub Pages) in demo mode;
  // standalone → small Docker image talking to the FastAPI backend
  output: isStatic ? "export" : "standalone",
  trailingSlash: isStatic,
  images: { unoptimized: true },
  eslint: { ignoreDuringBuilds: true },
  poweredByHeader: false,
  // pdf.js (bank-statement PDF import) optionally requires node-only modules; stub them for the browser
  webpack: (config) => {
    config.resolve.alias = { ...(config.resolve.alias || {}), canvas: false, encoding: false };
    return config;
  },
};

export default nextConfig;
