import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ],
  }],
  // Lues avant toute vérification de connexion, les actions restent petites. Les fichiers passent par /envoi.
  experimental: { serverActions: { bodySizeLimit: "100kb" } },
  serverExternalPackages: ["mysql2", "sharp", "exifr"],
};
export default config;
