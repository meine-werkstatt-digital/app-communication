"use client";

import { useEffect } from "react";

/**
 * Meldet den Service Worker an. Ohne ihn lässt sich die App auf Android nicht
 * zum Startbildschirm hinzufügen.
 *
 * Fehler werden bewusst verschluckt: schlägt die Anmeldung fehl, funktioniert
 * die App vollständig weiter, nur eben nicht installierbar.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
