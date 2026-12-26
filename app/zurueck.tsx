"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Lädt nach Zurück und Vor den Stand vom Server.
 *
 * Next zeigt sonst die gemerkte Seite von damals: ein laufendes Gespräch ohne
 * seine Beiträge, oder nach einem Replay die schon ersetzte Bewertung (E67).
 * Safari und manche Handybrowser holen dabei sogar die eingefrorene Seite aus dem
 * Speicher. Dann gibt es kein popstate, sondern pageshow (E86).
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
    const onShow = (event: PageTransitionEvent) => {
      if (navigator.onLine && event.persisted) location.reload();
    };
    addEventListener("popstate", onPop);
    addEventListener("pageshow", onShow);
    return () => {
      removeEventListener("popstate", onPop);
      removeEventListener("pageshow", onShow);
    };
  }, []);
  return null;
}
