import type { NextConfig } from "next";

const config: NextConfig = {
  // Baut einen eigenstaendigen Server unter .next/standalone. Damit laeuft die
  // App in einem schlanken Container, unabhaengig vom Hoster. Auf Vercel stoert
  // die Einstellung nicht.
  output: "standalone",
  serverExternalPackages: ["postgres", "yaml"],
};

export default config;
