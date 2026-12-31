import type { Metadata, Viewport } from "next";
import "./globals.css";
import { MerktTipps } from "./doppeltipp";
import { Nav } from "./nav";
import { RegisterServiceWorker } from "./register-sw";
import { FrischNachZurueck } from "./zurueck";

export const metadata: Metadata = {
  // Jede Seite nennt sich selbst. Sonst hießen alle Tabs und alle Einträge im
  // Verlauf gleich, und ein Vorleseprogramm sagte nach jedem Wechsel dasselbe.
  title: { default: "Kommunikationstraining", template: "%s · Kommunikationstraining" },
  description: "Persönliches Training für Gesprächsführung, Networking und Business",
  appleWebApp: { capable: true, title: "Training", statusBarStyle: "default" },
  // Eine private App gehört in keine Suchmaschine.
  robots: { index: false, follow: false },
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

/**
 * Auf einem langsamen Gerät ist die Seite bedienbar, bevor React es ist. Wer
 * dann schon speichert, dessen Klick wird vermerkt und nachgeholt, sobald das
 * Formular bereit ist (useEarlySubmit in save-form.tsx).
 */
const EARLY_SUBMIT = `addEventListener("submit",function(e){var f=e.target;if(f.hasAttribute("data-frueh")&&!f.bereit){e.preventDefault();e.stopImmediatePropagation();f.fruehGesendet=true}},true)`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <script dangerouslySetInnerHTML={{ __html: EARLY_SUBMIT }} />
        <a className="skip" href="#inhalt">
          Zum Inhalt springen
        </a>
        <div className="shell">
          <header className="top">
            <h1>Kommunikationstraining</h1>
            <Nav />
          </header>
          <div id="inhalt" tabIndex={-1}>
            {children}
          </div>
        </div>
        <RegisterServiceWorker />
        <FrischNachZurueck />
        <MerktTipps />
      </body>
    </html>
  );
}
