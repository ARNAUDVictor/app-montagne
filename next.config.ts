import type { NextConfig } from "next";

const config: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "100mb" } },
  serverExternalPackages: ["mysql2", "sharp", "exifr"],
};
export default config;
