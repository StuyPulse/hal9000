import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  transpilePackages: ["@wildcard/shared"],
  // Leave experimental.useOffline off: it holds every link tap until the internet returns, so the
  // pages saved on the device could never open.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};
export default nextConfig;
