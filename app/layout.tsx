import type { Metadata, Viewport } from "next";
import "./globals.css";
import { RegisterServiceWorker } from "./register-sw";

export const metadata: Metadata = {
  title: "Kommunikationstraining",
  description: "Persönliches Training für Gesprächsführung, Networking und Business",
  appleWebApp: { capable: true, title: "Training", statusBarStyle: "default" },
  icons: { apple: "/apple-icon-180.png" },
  other: {
    // Next rendert das moderne mobile-web-app-capable. Ab iOS 26 oeffnen
    // Startbildschirm-Apps ohnehin im Vollbild, aeltere iOS-Versionen brauchen
    // aber noch den alten Namen. Beides zu setzen kostet nichts.
    "apple-mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Zoomen bleibt erlaubt. Es abzuschalten spart nichts und sperrt Menschen aus,
  // die vergrößern müssen.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf8" },
    { media: "(prefers-color-scheme: dark)", color: "#161513" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <div className="shell">
          <header className="top">
            <h1>Kommunikationstraining</h1>
            <nav>
              <a href="/">Heute</a>
              <a href="/train">Training</a>
              <a href="/event">Event</a>
              <a href="/missions">Missionen</a>
              <a href="/reflect">Reflexion</a>
              <a href="/daten">Daten</a>
            </nav>
          </header>
          {children}
        </div>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
