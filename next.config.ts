import type { NextConfig } from "next";

// Static export: the site is plain HTML/JS with no server, no login, no API keys.
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
};

export default nextConfig;
