"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  listen,
  speak,
  speechOutputSupported,
  speechSupported,
  stopSpeaking,
  type Listener,
} from "./voice";

type Turn = { turnIndex: number; speaker: string; content: string };

/**
 * Der sichtbare Teil eines Antwortstroms. Der Server haengt Steuerzeichen an,
 * die der Nutzer nie sehen darf.
 */
function sichtbar(raw: string): string {
  return raw
    .replace("[[ENDE]]", "")
    .replace(/\[\[HINWEIS\]\].*/s, "")
    .replace(/\[\[FEHLER\]\].*/s, "");
}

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
  replaying,
}: {
  sessionId: string;
  initialTurns: Turn[];
  ended: boolean;
  replaying: boolean;
}) {
  const router = useRouter();
  const [turns, setTurns] = useState(initialTurns);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState("");
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(ended);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [voice, setVoice] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [canHear, setCanHear] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  const startedAt = useRef(Date.now());
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const refocus = useRef(false);
  const listener = useRef<Listener | null>(null);

  useEffect(() => {
    setCanSpeak(speechSupported());
    setCanHear(speechOutputSupported());
  }, []);

  // Beim Verlassen der Seite verstummen. Sonst redet die Figur weiter, waehrend
  // schon das Feedback offen ist.
  useEffect(() => stopSpeaking, []);

  useEffect(() => {
    if (busy || finished) return;
    const timer = setInterval(() => {
      setSeconds(Math.floor((Date.now() - startedAt.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [busy, finished]);

  // Während der Antwort ist das Feld gesperrt und verliert den Fokus. Ohne
  // Rückgabe steht man mit der Tastatur wieder am Seitenanfang.
  useEffect(() => {
    if (busy || !refocus.current) return;
    refocus.current = false;
    input.current?.focus({ preventScroll: true });
  }, [busy]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns.length, streaming]);

  const send = useCallback(async () => {
    const message = draft.trim();
    if (!message || busy) return;

    listener.current?.stop();
    listener.current = null;
    setListening(false);

    const responseTimeMs = Date.now() - startedAt.current;
    refocus.current = true;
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
        body: JSON.stringify({ message, responseTimeMs, modality: voice ? "voice" : "text" }),
      });

      if (!res.ok || !res.body) {
        setError(await res.text());
        // Abgelehnt heisst: nichts wurde gespeichert. Der Text gehoert zurueck
        // ins Feld, sonst ist er weg, und loeschen und neu tippen geht nicht.
        setTurns((prev) => prev.slice(0, -1));
        setDraft(message);
        // 409 heisst: dieses Gespraech nimmt nichts mehr an, weil es beendet
        // oder am Laengenlimit ist. Dann gehoert der Weg zum Feedback her.
        if (res.status === 409) setFinished(true);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setStreaming(sichtbar(acc));
      }

      if (acc.includes("[[FEHLER]]")) {
        setError(acc.split("[[FEHLER]]")[1]?.trim() ?? "Unbekannter Fehler");
      }
      setNotice(acc.includes("[[HINWEIS]]") ? (acc.split("[[HINWEIS]]")[1]?.trim() ?? null) : null);

      const reply = sichtbar(acc).trim();
      // Bei einem Abbruch kommt kein Text. Dann keine leere Sprechblase zeigen.
      if (reply) {
        setTurns((prev) => [
          ...prev,
          { turnIndex: prev.length, speaker: "persona", content: reply },
        ]);
        // Erst vorlesen, wenn die Antwort vollstaendig ist. Stueckweise
        // vorgelesen klingt sie zerhackt und der Sinn geht verloren.
        if (readAloud) speak(reply);
      }
      setStreaming("");
      if (acc.includes("[[ENDE]]")) setFinished(true);
      // Der Replay-Fortschritt darüber wird auf dem Server gerendert.
      if (replaying) router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      startedAt.current = Date.now();
      setSeconds(0);
    }
  }, [busy, draft, readAloud, replaying, router, sessionId, voice]);

  function toggleListening() {
    if (listening) {
      listener.current?.stop();
      listener.current = null;
      setListening(false);
      return;
    }
    setError(null);
    // Die Erkennung endet bei Sprechpausen von selbst. Ein neuer Start haengt
    // an, sonst waere Gesagtes zuruecknehmbar.
    const before = draft.trim();
    listener.current = listen({
      onText: (text) => setDraft(before ? `${before} ${text}` : text),
      onError: (message) => {
        setError(message);
        setListening(false);
      },
      onEnd: () => setListening(false),
    });
    setListening(listener.current !== null);
  }

  return (
    <>
      <div className="chat" role="log" aria-label="Gesprächsverlauf">
        {turns.map((t) => (
          <div className={`bubble ${t.speaker}`} key={t.turnIndex}>
            <span className="idx">[{t.turnIndex}]</span>
            <span className="sr-only">{t.speaker === "user" ? "Du: " : "Gegenüber: "}</span>
            {t.content}
          </div>
        ))}
        {streaming && (
          // Erst die fertige Antwort wird vorgelesen, nicht jedes Teilstück.
          <div className="bubble persona" aria-hidden>
            <span className="idx">…</span>
            {streaming}
          </div>
        )}
        <div ref={bottom} />
      </div>

      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}
      {notice && !error && <p className="muted">{notice}</p>}

      {finished ? (
        <div className="card">
          <p>Das Gespräch ist beendet.</p>
          <a className="button" href={`/train/${sessionId}/feedback`}>
            Feedback ansehen
          </a>
        </div>
      ) : (
        <>
          {canHear && (
            <div className="muted" style={{ marginBottom: 8 }}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={readAloud}
                  onChange={(e) => {
                    setReadAloud(e.target.checked);
                    if (!e.target.checked) stopSpeaking();
                  }}
                />
                Die Figur vorlesen lassen
              </label>
              Läuft auf dem Gerät, nichts wird übertragen. Zuhören trainiert etwas
              anderes als mitlesen: du hörst die Antwort nur einmal.
            </div>
          )}

          {canSpeak && (
            <div className="muted" style={{ marginBottom: 8 }}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={voice}
                  onChange={(e) => {
                    setVoice(e.target.checked);
                    if (!e.target.checked && listening) toggleListening();
                  }}
                />
                Sprechen statt tippen
              </label>
              {voice && (
                <span>
                  Dein Browser schickt die Aufnahme zur Erkennung an einen Dienst des
                  Browserherstellers. Für persönliche Gespräche ist das eine bewusste
                  Entscheidung.
                </span>
              )}
            </div>
          )}

          <label htmlFor="beitrag" className="sr-only">
            Deine Antwort
          </label>
          <textarea
            id="beitrag"
            ref={input}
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
            placeholder={
              voice
                ? "Sprich. Was erkannt wird, erscheint hier."
                : "Deine Antwort. Löschen ist bewusst deaktiviert, so wie im echten Gespräch."
            }
            disabled={busy || listening}
            readOnly={voice}
          />
          <div className="row" style={{ alignItems: "center", marginTop: 8 }}>
            <span className={`timer ${seconds >= LATE_AFTER_SECONDS ? "late" : ""}`}>
              {busy ? "Figur antwortet …" : `${seconds}s seit dem letzten Beitrag`}
            </span>
            <span className="actions" style={{ flex: "0 1 auto" }}>
              {voice && (
                <button
                  className={listening ? undefined : "secondary"}
                  onClick={toggleListening}
                  disabled={busy}
                >
                  {listening ? "Aufnahme stoppen" : "Sprechen"}
                </button>
              )}
              <button onClick={() => void send()} disabled={busy || !draft.trim()}>
                Senden
              </button>
              <a className="button secondary" href={`/train/${sessionId}/feedback`}>
                Beenden
              </a>
            </span>
          </div>
          <p className="muted" style={{ marginTop: 8 }}>
            {voice
              ? "Gesprochen zählt mehr als getippt: hier gibt es kein Zurücknehmen, genau wie im echten Gespräch."
              : "Cmd oder Strg plus Enter sendet. Löschen ist deaktiviert."}{" "}
            Ab {LATE_AFTER_SECONDS} Sekunden färbt sich die Zeit: im echten Gespräch hättest
            du diese Pause nicht.
          </p>
        </>
      )}
    </>
  );
}
