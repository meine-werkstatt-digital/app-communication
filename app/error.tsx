"use client";

/**
 * Letztes Netz für unerwartete Fehler. Ohne diese Seite zeigt Next.js eine
 * englische Meldung ohne Ausweg.
 */
export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  return (
    <main>
      <h2>Das hat nicht geklappt</h2>
      <p>
        Es ist ein Fehler aufgetreten. Bereits Gespeichertes bleibt erhalten. Prüfe die
        Verbindung und versuche es noch einmal.
      </p>
      <p className="actions">
        {/* Neu laden statt reset(): das zeichnet nur neu und holt vom Server nichts (E63). */}
        <button type="button" onClick={() => window.location.reload()}>
          Noch einmal versuchen
        </button>
        <a className="button secondary" href="/">
          Zur Startseite
        </a>
      </p>
      {error.digest && <p className="muted">Kennung für das Serverlog: {error.digest}</p>}
    </main>
  );
}
