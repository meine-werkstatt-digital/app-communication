import { existsSync } from "node:fs";
import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const config: NextConfig = {
  // Grundschutz: nicht in fremde Seiten einbettbar, Adressen von Gesprächen
  // werden nicht an andere Seiten weitergegeben.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

// Gibt `npm run dev` dieselbe lokale Datenbank und dieselben Werte wie `npm start`.
if (process.env.NODE_ENV === "development") {
  if (existsSync(".dev.vars")) process.loadEnvFile(".dev.vars");
  void initOpenNextCloudflareForDev();
}

export default config;
