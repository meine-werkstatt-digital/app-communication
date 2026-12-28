"use client";

import { useEffect } from "react";
import { writeDraft } from "@/lib/entwurf";

/**
 * Räumt den Entwurf eines beendeten Gesprächs weg.
 *
 * Wer mitten im Speichern die Seite verlässt, behält den Entwurf (E91). Ist das
 * Gespräch beim Server zu Ende, wird er nicht mehr gebraucht. Bliebe er liegen,
 * könnte er nach einem zweiten Replay an derselben Stelle den verworfenen Teil
 * zurückbringen.
 */
export function EntwurfWeg({ sessionId }: { sessionId: string }) {
  useEffect(() => writeDraft(`gespraech:${sessionId}`, null), [sessionId]);
  return null;
}
