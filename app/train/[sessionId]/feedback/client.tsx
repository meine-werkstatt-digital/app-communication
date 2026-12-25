"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type State = "none" | "running" | "done" | "failed";

/**
 * Startet die Bewertung und verfolgt sie.
 *
 * Sie laeuft nicht automatisch, weil sie Geld kosten kann. Sie blockiert die
 * Seite nicht: der Server nimmt den Auftrag an, hier wird der Stand abgefragt
 * (E40).
 */
export function RunEvaluation({
  sessionId,
  initialStatus,
  initialError,
}: {
  sessionId: string;
  initialStatus: State;
  initialError: string | null;
}) {
  const [status, setStatus] = useState<State>(initialStatus);
  const [error, setError] = useState<string | null>(initialError);
  const [seconds, setSeconds] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  // Jeder Start kostet einen Modellaufruf. Ein zweiter Klick, bevor React neu
  // gezeichnet hat, wuerde einen zweiten Auftrag anlegen.
  const starting = useRef(false);

  const poll = useCallback(async () => {
    // Ein Funkloch beim Nachfragen ist kein Fehler der Auswertung.
    const res = await fetch(`/api/sessions/${sessionId}/evaluate`, { cache: "no-store" }).catch(
      () => null,
    );
    // Anmeldung abgelaufen oder Gespräch gelöscht: Nachfragen hilft nicht mehr,
    // der Zähler liefe endlos. Neu laden zeigt, was los ist (E77).
    if (res?.status === 401 || res?.status === 404) window.location.reload();
    if (!res?.ok) return;
    const data = (await res.json()) as { status: State; error: string | null; count: number | null };

    if (data.status === "done") {
      // Neu laden, damit die Befunde vom Server gerendert werden.
      window.location.reload();
      return;
    }
    if (data.status === "failed") {
      setStatus("failed");
      setError(data.error ?? "Die Bewertung ist gescheitert.");
    }
  }, [sessionId]);

  // Solange der Auftrag laeuft, jede zwei Sekunden nachfragen. Der Zaehler ist
  // da, damit sichtbar ist, dass etwas passiert.
  useEffect(() => {
    if (status !== "running") return;
    const tick = setInterval(() => setSeconds((s) => s + 1), 1000);
    timer.current = setInterval(() => void poll(), 2000);
    return () => {
      clearInterval(tick);
      if (timer.current) clearInterval(timer.current);
    };
  }, [status, poll]);

  // Der Knopf verschwindet beim Start. Der Tastaturfokus geht auf die Meldung,
  // sonst landet er am Seitenanfang.
  const started = useRef(false);
  const focusOnStart = useCallback((el: HTMLParagraphElement | null) => {
    if (started.current) el?.focus({ preventScroll: true });
  }, []);

  async function start() {
    if (starting.current) return;
    started.current = true;
    starting.current = true;
    setError(null);
    setSeconds(0);
    setStatus("running");
    try {
      const res = await fetch(`/api/sessions/${sessionId}/evaluate`, { method: "POST" });
      if (res.status === 202) {
        // Angenommen. Der Server hält die Verbindung offen, bis die Bewertung
        // steht. Lesen hält sie am Leben, das Ergebnis holt die Abfrage (E80).
        void res.text().catch(() => {});
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string; status?: State };
      if (!res.ok) {
        setStatus("failed");
        setError(
          data.error ??
            (res.status === 401
              ? "Der Zugang ist abgelaufen. Seite neu laden und Code eingeben."
              : "Bewertung fehlgeschlagen."),
        );
        return;
      }
      if (data.status === "done") window.location.reload();
    } catch {
      setStatus("failed");
      setError("Keine Verbindung. Sobald du wieder Netz hast, noch einmal versuchen.");
    } finally {
      starting.current = false;
    }
  }

  if (status === "running") {
    return (
      <>
        <p role="status" tabIndex={-1} ref={focusOnStart}>
          Wird ausgewertet
          {/* Ohne aria-hidden läse ein Vorleseprogramm jede Sekunde vor. */}
          <span aria-hidden>, seit {seconds} Sekunden</span>. Das dauert je nach Länge des Gesprächs
          bis zu zwei Minuten.
        </p>
        <p className="muted">
          Lass die Seite am besten offen. Gehst du zwischendurch weg, steht die Auswertung
          meist trotzdem beim nächsten Aufruf hier. Falls nicht, startest du sie neu.
        </p>
      </>
    );
  }

  return (
    <>
      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}
      <button onClick={() => void start()}>
        {status === "failed" ? "Noch einmal auswerten" : "Gespräch auswerten"}
      </button>
    </>
  );
}
