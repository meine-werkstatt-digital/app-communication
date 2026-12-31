"use client";

import { useEffect, useState, type ReactNode } from "react";

/** So lange darf der Server brauchen, auch beim ersten Aufruf nach einer Pause. */
const ZU_LANGE_MS = 20 * 1000;

/**
 * Bleibt eine Verbindung unterwegs still stehen, käme sonst nie eine Meldung (E99). Noch
 * einmal senden hilft nicht: Next stellt jede weitere Aktion hinter die hängende.
 */
export function HaengtFest({ aktiv, children }: { aktiv: boolean; children: ReactNode }) {
  const [zuLange, setZuLange] = useState(false);
  useEffect(() => {
    if (!aktiv) return;
    const timer = setTimeout(() => setZuLange(true), ZU_LANGE_MS);
    return () => {
      clearTimeout(timer);
      setZuLange(false);
    };
  }, [aktiv]);
  if (!aktiv || !zuLange) return null;
  return (
    <div className="notice" role="alert">
      <p>Der Server antwortet nicht. {children}</p>
      <button type="button" className="secondary" onClick={() => window.location.reload()}>
        Seite neu laden
      </button>
    </div>
  );
}
