"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/**
 * Knopf, der ein Gespräch startet. Nach einer Pause braucht der Server beim ersten
 * Aufruf spürbar länger. Ohne Rückmeldung tippt man noch einmal und hat zwei
 * Gespräche (E85).
 */
export function StartKnopf({
  className,
  label,
  children,
}: {
  className?: string;
  /** Voller Name für Vorleseprogramme, wenn mehrere gleiche Knöpfe dastehen. */
  label?: string;
  children: ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      aria-label={pending ? undefined : label}
    >
      {pending ? "Wird gestartet …" : children}
    </button>
  );
}
