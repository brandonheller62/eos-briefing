import type { NextConfig } from "next";

// Server-rendered so prices can be fetched live on each request (see src/lib/live.ts). No login, no API keys.
const nextConfig: NextConfig = {
  images: { unoptimized: true },
};

export default nextConfig;
