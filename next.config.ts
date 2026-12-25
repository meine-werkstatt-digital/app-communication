import { existsSync } from "node:fs";
import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

/**
 * Die Seiten laden nichts von fremden Servern und schicken nichts dorthin. Käme
 * trotz allem fremder Code auf die Seite, könnte er die Texte nirgends abliefern.
 * Eingebettete Skripte bleiben erlaubt, Next braucht sie (E82).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  // Grundschutz: nicht in fremde Seiten einbettbar, Adressen von Gesprächen
  // werden nicht an andere Seiten weitergegeben, Mikrofon nur für die App selbst.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          // Der Entwicklungsserver braucht mehr Rechte, als hier erlaubt sind.
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Content-Security-Policy", value: CSP }]
            : []),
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
