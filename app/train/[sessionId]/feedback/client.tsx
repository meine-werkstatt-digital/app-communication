"use client";

import { useState } from "react";

/** Startet die Bewertung. Sie laeuft nicht automatisch, weil sie Geld kostet. */
export function RunEvaluation({ sessionId }: { sessionId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/evaluate`, { method: "POST" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Bewertung fehlgeschlagen.");
        return;
      }
      window.location.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {error && <div className="notice">{error}</div>}
      <button onClick={() => void run()} disabled={busy}>
        {busy ? "Wird ausgewertet …" : "Gespräch auswerten"}
      </button>
    </>
  );
}
