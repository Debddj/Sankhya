import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: {
    resolveAlias: {
      fs: { browser: "./src/lib/empty-node.ts" },
      path: { browser: "./src/lib/empty-node.ts" },
      crypto: { browser: "./src/lib/empty-node.ts" },
    },
  },
};

export default nextConfig;
