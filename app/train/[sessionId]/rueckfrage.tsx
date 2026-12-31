"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Effect } from "@/engine/dialog";
import { readDraft, writeDraft } from "@/lib/entwurf";
import { fehlertext } from "@/lib/fehlertext";
import { pruefeFrage } from "@/lib/frage";
import { tippAngekommen } from "../../frueh";
import { useEarlySubmit } from "../../save-form";

export type GestellteFrage = { id: string; stepId: string; question: string; answer: string };

/** Etwas mehr als die längste Wartezeit des Servers auf die KI. */
const WARTEN_MS = 45 * 1000;

const WAS_SAGEN = "Was könnte ich hier sagen?";

function vorschlaege(gewaehlt: Effect | null): string[] {
  if (!gewaehlt) return [WAS_SAGEN];
  const gut = gewaehlt === "strong" || gewaehlt === "ok";
  return [
    gut ? "Warum funktioniert diese Formulierung?" : "Warum funktioniert diese Formulierung nicht?",
    WAS_SAGEN,
  ];
}

/**
 * Die einzige Stelle, an der die App eine KI fragt, und nur nach einem Tipp auf
 * eine Frage (E90).
 */
export function Rueckfrage({
  sessionId,
  weg,
  gewaehlt,
  bisher,
  bereit,
  onAntwort,
}: {
  sessionId: string;
  weg: string[];
  /** Wie die gewählte Antwort gewirkt hat. Null: noch nicht gewählt. */
  gewaehlt: Effect | null;
  bisher: GestellteFrage[];
  bereit: boolean;
  onAntwort: (frage: GestellteFrage) => void;
}) {
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  // Bewusst ohne React-Zustand: Was vor dem Laden von React getippt wurde, steht im
  // Feld und zählt trotzdem (E62).
  const feld = useRef<HTMLTextAreaElement>(null);
  const formular = useRef<HTMLFormElement>(null);
  const schluessel = `frage:${sessionId}`;
  useEarlySubmit(formular);

  useEffect(() => {
    if (feld.current && !feld.current.value) feld.current.value = readDraft<string>(schluessel) ?? "";
  }, [schluessel]);

  /**
   * Räumt die beantwortete Frage weg, aber nichts, was inzwischen getippt wurde. Das Feld
   * wird neu gesucht: Wer schon weiter ist, hat ein anderes mit demselben Entwurf (E95).
   */
  function raeume(frage: string) {
    if (readDraft<string>(schluessel) === frage) writeDraft(schluessel, null);
    const jetzt = document.querySelector<HTMLTextAreaElement>("#frage");
    if (jetzt?.value === frage) jetzt.value = "";
  }

  async function stelle(frage: string, eigene: boolean) {
    if (laeuft) return;
    const geprueft = pruefeFrage(frage);
    if (!geprueft.ok) return setFehler(geprueft.error);
    setLaeuft(true);
    setFehler(null);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/rueckfrage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ weg, gewaehlt: gewaehlt !== null, frage: geprueft.frage }),
        signal: AbortSignal.timeout(WARTEN_MS),
      });
      if (!res.ok) return setFehler(await fehlertext(res, "Die Frage kam nicht durch."));
      onAntwort((await res.json()) as GestellteFrage);
      if (eigene) raeume(frage);
    } catch {
      setFehler("Keine Verbindung. Deine Frage steht noch da, das Training läuft weiter.");
    } finally {
      setLaeuft(false);
    }
  }

  const absenden = (event: FormEvent) => {
    event.preventDefault();
    void stelle(feld.current?.value ?? "", true);
  };

  return (
    <details className="card basis rueckfrage" open={bisher.length > 0 || undefined}>
      <summary>Rückfrage an die KI</summary>
      <div role="log" aria-label="Antworten der KI">
        {bisher.map((f) => (
          <div key={f.id} className="gefragt">
            <p>
              <strong>{f.question}</strong>
            </p>
            <p className="ki-antwort">{f.answer}</p>
          </div>
        ))}
      </div>
      {bereit ? (
        <>
          <div className="actions">
            {vorschlaege(gewaehlt).map((v) => (
              <button
                key={v}
                type="button"
                className="secondary"
                // Nicht disabled: Dabei verliert der Knopf den Fokus, und mit Tastatur oder
                // Vorleseprogramm steht man wieder am Seitenanfang. stelle() bremst selbst.
                aria-disabled={laeuft}
                data-frueh
                onClick={() => {
                  tippAngekommen();
                  void stelle(v, false);
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <form ref={formular} data-frueh onSubmit={absenden}>
            <label htmlFor="frage">Oder eigene kurze Frage</label>
            <textarea
              id="frage"
              ref={feld}
              rows={2}
              onChange={(e) => writeDraft(schluessel, e.target.value || null)}
            />
            <button type="submit" aria-disabled={laeuft} style={{ marginTop: 8 }}>
              Frage stellen
            </button>
          </form>
          <p role="status">{laeuft && "Die KI antwortet …"}</p>
          {fehler && (
            <div className="notice" role="alert">
              {fehler}
            </div>
          )}
          <p className="muted">
            Frage und Gesprächsstelle gehen an Google. Nenne keine Namen. Die KI kann falsch
            liegen.
          </p>
        </>
      ) : (
        <p className="muted">
          Dafür fehlt noch der Zugang zur KI (<code>GEMINI_API_KEY</code>). Das Training läuft auch
          ohne.
        </p>
      )}
    </details>
  );
}
