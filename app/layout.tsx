import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kommunikationstraining",
  description: "Persönliches Training für Gesprächsführung, Networking und Business",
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
      </body>
    </html>
  );
}
