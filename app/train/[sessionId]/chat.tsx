"use client";

import { useEffect, useRef, useState } from "react";

type Turn = { turnIndex: number; speaker: string; content: string };

/** Ab dieser Sekundenzahl wird die Antwortzeit sichtbar markiert. */
const LATE_AFTER_SECONDS = 20;

/**
 * Gesprächsansicht.
 *
 * Zwei Dinge sind hier Absicht und kein Bedienfehler: die laufende Antwortzeit
 * und das fehlende Loeschen. Tippen erlaubt unbegrenztes Nachdenken und
 * Umformulieren, ein echtes Gespräch nicht. Ohne diese beiden Einschraenkungen
 * trainiert der Nutzer Aufsätze statt Gespräche (docs/09-mvp.md, Risiko R1).
 */
export function Chat({
  sessionId,
  initialTurns,
  ended,
}: {
  sessionId: string;
  initialTurns: Turn[];
  ended: boolean;
}) {
  const [turns, setTurns] = useState(initialTurns);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState("");
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(ended);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const startedAt = useRef(Date.now());
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (busy || finished) return;
    const timer = setInterval(() => {
      setSeconds(Math.floor((Date.now() - startedAt.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [busy, finished]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns.length, streaming]);

  async function send() {
    const message = draft.trim();
    if (!message || busy) return;

    const responseTimeMs = Date.now() - startedAt.current;
    setBusy(true);
    setError(null);
    setDraft("");
    setTurns((prev) => [
      ...prev,
      { turnIndex: prev.length, speaker: "user", content: message },
    ]);

    try {
      const res = await fetch(`/api/sessions/${sessionId}/turn`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, responseTimeMs }),
      });

      if (!res.ok || !res.body) {
        setError(await res.text());
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setStreaming(acc.replace("[[ENDE]]", "").replace(/\[\[FEHLER\]\].*/s, ""));
      }

      if (acc.includes("[[FEHLER]]")) {
        setError(acc.split("[[FEHLER]]")[1]?.trim() ?? "Unbekannter Fehler");
      }

      const reply = acc.replace("[[ENDE]]", "").replace(/\[\[FEHLER\]\].*/s, "").trim();
      // Bei einem Abbruch kommt kein Text. Dann keine leere Sprechblase zeigen.
      if (reply) {
        setTurns((prev) => [
          ...prev,
          { turnIndex: prev.length, speaker: "persona", content: reply },
        ]);
      }
      setStreaming("");
      if (acc.includes("[[ENDE]]")) setFinished(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      startedAt.current = Date.now();
      setSeconds(0);
    }
  }

  return (
    <>
      <div className="chat">
        {turns.map((t) => (
          <div className={`bubble ${t.speaker}`} key={t.turnIndex}>
            <span className="idx">[{t.turnIndex}]</span>
            {t.content}
          </div>
        ))}
        {streaming && (
          <div className="bubble persona">
            <span className="idx">…</span>
            {streaming}
          </div>
        )}
        <div ref={bottom} />
      </div>

      {error && <div className="notice">{error}</div>}

      {finished ? (
        <div className="card">
          <p>Das Gespräch ist beendet.</p>
          <a className="button" href={`/train/${sessionId}/feedback`}>
            Feedback ansehen
          </a>
        </div>
      ) : (
        <>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Rückschritt und Auswahl-Löschen unterbinden: nur vorwärts tippen.
              if (e.key === "Backspace" || e.key === "Delete") e.preventDefault();
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="Deine Antwort. Löschen ist bewusst deaktiviert, so wie im echten Gespräch."
            disabled={busy}
          />
          <div className="row" style={{ alignItems: "center", marginTop: 8 }}>
            <span className={`timer ${seconds >= LATE_AFTER_SECONDS ? "late" : ""}`}>
              {busy ? "Figur antwortet …" : `${seconds}s seit dem letzten Beitrag`}
            </span>
            <span style={{ flex: "0 0 auto", display: "flex", gap: 8 }}>
              <button onClick={() => void send()} disabled={busy || !draft.trim()}>
                Senden
              </button>
              <a className="button secondary" href={`/train/${sessionId}/feedback`}>
                Beenden
              </a>
            </span>
          </div>
          <p className="muted" style={{ marginTop: 8 }}>
            Cmd oder Strg plus Enter sendet. Ab {LATE_AFTER_SECONDS} Sekunden färbt sich die
            Zeit: im echten Gespräch hättest du diese Pause nicht.
          </p>
        </>
      )}
    </>
  );
}
