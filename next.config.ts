import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["mammoth", "unpdf"],
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
