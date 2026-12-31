"use client";

import { useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { HaengtFest } from "./haengt-fest";

/**
 * Knopf, der ein Gespräch startet. Nach einer Pause braucht der Server beim ersten
 * Aufruf spürbar länger. Ohne Rückmeldung tippt man noch einmal und hat zwei
 * Gespräche (E85).
 */
export function StartKnopf({
  className,
  label,
  haengt = "Lade die Seite neu und tippe noch einmal.",
  children,
}: {
  className?: string;
  /** Voller Name für Vorleseprogramme, wenn mehrere gleiche Knöpfe dastehen. */
  label?: string;
  /** Was hilft, wenn der Server nicht antwortet. */
  haengt?: string;
  children: ReactNode;
}) {
  const { pending } = useFormStatus();
  const [ohneNetz, setOhneNetz] = useState(false);
  return (
    <>
      <button
        type="submit"
        className={className}
        disabled={pending}
        aria-label={pending ? undefined : label}
        // Ohne Netz ersetzte das Senden die ganze Seite durch die Fehlerseite.
        onClick={(e) => {
          if (!navigator.onLine) e.preventDefault();
          setOhneNetz(!navigator.onLine);
        }}
      >
        {pending ? "Wird gestartet …" : children}
      </button>
      <HaengtFest aktiv={pending}>{haengt}</HaengtFest>
      {ohneNetz && (
        <p className="muted" role="alert">
          Keine Verbindung. Bitte später noch einmal tippen.
        </p>
      )}
    </>
  );
}
