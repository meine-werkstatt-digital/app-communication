import type { MetadataRoute } from "next";

/**
 * Web App Manifest.
 *
 * Damit lässt sich die App auf dem Handy zum Startbildschirm hinzufügen und
 * läuft dann ohne Browserleiste, wie eine installierte App. Kein App Store,
 * keine native Hülle, keine zweite Codebasis.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kommunikationstraining",
    short_name: "Training",
    description:
      "Persönliches Training für Gesprächsführung, Networking und Business",
    start_url: "/",
    scope: "/",
    display: "standalone",
    // Bewusst keine feste Ausrichtung: Wer das Handy quer in einer Halterung hat, kann
    // es nicht drehen (WCAG 1.3.4).
    background_color: "#fbfaf8",
    theme_color: "#2f5d50",
    lang: "de",
    categories: ["education", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      { name: "Training starten", url: "/train" },
      { name: "Mission anlegen", url: "/missions" },
      { name: "Reflexion", url: "/reflect" },
    ],
  };
}
