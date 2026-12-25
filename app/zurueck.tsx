"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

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
  // Noch im selben Schritt wie die neue Adresse. Ein gewöhnlicher Effekt liefe
  // kurz danach, und ein sofortiges Zurück zeigte wieder die gemerkte Seite.
  useLayoutEffect(() => {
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
