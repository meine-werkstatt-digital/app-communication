import type { NextConfig } from "next";

const config: NextConfig = {
  // Baut einen eigenstaendigen Server unter .next/standalone. Damit laeuft die
  // App in einem schlanken Container, unabhaengig vom Hoster. Auf Vercel stoert
  // die Einstellung nicht.
  output: "standalone",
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
  serverExternalPackages: ["postgres", "yaml"],
};

export default config;
