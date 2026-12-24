"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Lädt nach Zurück und Vor den Stand vom Server.
 *
 * Next zeigt sonst die gemerkte Seite von damals: ein laufendes Gespräch ohne
 * seine Beiträge, oder nach einem Replay die schon ersetzte Bewertung (E67).
 * Ohne Verbindung ist die alte Seite besser als keine.
 */
export function FrischNachZurueck() {
  const pathname = usePathname();
  const current = useRef(pathname);
  useEffect(() => {
    current.current = pathname;
  }, [pathname]);
  useEffect(() => {
    // Auch der Sprung zum Inhalt löst das Ereignis aus, die Seite bleibt gleich.
    const onPop = () => {
      if (navigator.onLine && location.pathname !== current.current) location.reload();
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  return null;
}
