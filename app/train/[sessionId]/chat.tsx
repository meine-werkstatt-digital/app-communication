"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  isSpeaking,
  listen,
  speak,
  speechSupported,
  stopSpeaking,
  voiceSource,
  type Listener,
} from "./voice";

import { MAX_MESSAGE_CHARS } from "@/lib/conversation-limits";
import { readDraft, writeDraft } from "@/lib/entwurf";
import { fehlertext } from "@/lib/fehlertext";
import { antwortzeit } from "@/lib/labels";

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

/**
 * Nur vorwärts tippen, wie im echten Gespräch.
 *
 * Erfasst Rückschritt, Ausschneiden, Rückgängig und das Überschreiben einer
 * Auswahl. Korrekturen der Handytastatur am laufenden Wort bleiben möglich,
 * sonst wäre Tippen auf dem Handy kaputt.
 */
function onlyForward(event: InputEvent) {
  const field = event.target as HTMLTextAreaElement;
  const removes = event.inputType.startsWith("delete") || event.inputType.startsWith("history");
  const overwrites =
    event.inputType.startsWith("insert") &&
    event.inputType !== "insertReplacementText" &&
    !event.isComposing &&
    field.selectionStart !== field.selectionEnd;
  if (removes) event.preventDefault();
  if (overwrites) {
    event.preventDefault();
    field.setSelectionRange(field.value.length, field.value.length);
  }
}

/** Ab dieser Sekundenzahl wird die Antwortzeit sichtbar markiert. */
const LATE_AFTER_SECONDS = 20;

/** Ab hier sagt die Seite, dass die Figur länger braucht als sonst. */
const SLOW_AFTER_MS = 12 * 1000;

/**
 * Danach wartet die Seite nicht mehr. Der Server hat dann längst geantwortet oder
 * aufgegeben (REPLY_TIMEOUT_MS), also ist unterwegs die Verbindung verloren
 * gegangen, ohne dass der Browser es merkt. Das kommt auf dem Handy vor (E85).
 */
const GIVE_UP_AFTER_MS = 75 * 1000;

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
  awaitingReply,
}: {
  sessionId: string;
  initialTurns: Turn[];
  ended: boolean;
  replaying: boolean;
  /** Beim Laden war noch eine Antwort unterwegs. */
  awaitingReply: boolean;
}) {
  const router = useRouter();
  const [turns, setTurns] = useState(initialTurns);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState("");
  const [busy, setBusy] = useState(awaitingReply);
  const [finished, setFinished] = useState(ended);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [voice, setVoice] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [voices, setVoices] = useState<ReturnType<typeof voiceSource>>("none");
  const [readAloud, setReadAloud] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [slow, setSlow] = useState(false);
  const startedAt = useRef(Date.now());
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const refocus = useRef(false);
  const listener = useRef<Listener | null>(null);
  const stopping = useRef(false);

  useEffect(() => {
    setCanSpeak(speechSupported());
    setVoices(voiceSource());
  }, []);

  // Neu laden darf einen Satz weder verlieren noch zurücknehmen (E55). Der
  // Stand gehört dazu, sonst tauchte ein alter Satz in einem Replay auf.
  const draftKey = `gespraech:${sessionId}`;
  const restored = useRef(false);
  useEffect(() => {
    // Auf einem langsamen Gerät ist das Feld vor React da. Was dort schon steht,
    // kennt React nicht, und Senden bliebe gesperrt (E62).
    const early = input.current?.value;
    if (early) return setDraft(early);
    const saved = readDraft<{ at: number; text: string }>(draftKey);
    if (!saved || ended) return;
    // Ein anderes Gerät war schneller: der Platz ist belegt, aber nicht von
    // diesem Satz. Dann ist er nie angekommen und gehört zurück ins Feld.
    const taken = initialTurns[saved.at];
    const overtaken = taken?.speaker === "user" && taken.content !== saved.text.trim();
    if (saved.at === initialTurns.length || overtaken) setDraft((d) => d || saved.text);
    // Nur beim Öffnen der Seite.
  }, []);
  useEffect(() => {
    // Der erste Durchlauf kennt den gemerkten Text noch nicht.
    if (!restored.current) {
      restored.current = true;
      return;
    }
    if (!busy) writeDraft(draftKey, draft ? { at: turns.length, text: draft } : null);
  }, [busy, draft, draftKey, turns.length]);

  // Die Antwort laeuft auf dem Server weiter. Nachsehen, bis sie da ist.
  useEffect(() => {
    if (!awaitingReply) return;
    const timer = setTimeout(() => window.location.reload(), 2500);
    return () => clearTimeout(timer);
  }, [awaitingReply]);

  // Beim Verlassen der Seite verstummen. Sonst redet die Figur weiter, waehrend
  // schon das Feedback offen ist. Links laden die Seite neu, dann räumt React
  // nicht auf, deshalb zusätzlich pagehide.
  useEffect(() => {
    window.addEventListener("pagehide", stopSpeaking);
    return () => {
      window.removeEventListener("pagehide", stopSpeaking);
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (busy || finished) return;
    const timer = setInterval(() => {
      // Zuhören ist keine Antwortzeit: erst danach läuft die Uhr (E75).
      const talking = isSpeaking();
      if (talking) startedAt.current = Date.now();
      setSpeaking(talking);
      setVoices(voiceSource());
      setSeconds(Math.floor((Date.now() - startedAt.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [busy, finished]);

  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [busy]);

  // Während der Antwort ist das Feld gesperrt und verliert den Fokus. Ohne
  // Rückgabe steht man mit der Tastatur wieder am Seitenanfang.
  useEffect(() => {
    if (busy || !refocus.current) return;
    refocus.current = false;
    input.current?.focus({ preventScroll: true });
  }, [busy]);

  useEffect(() => {
    // An den Anfang des letzten Beitrags, nicht ans Ende des Verlaufs. Sonst
    // liegt die Antwort auf einem quer gehaltenen Handy oder über einer offenen
    // Tastatur schon außerhalb des Bildes (E74).
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    log.current?.lastElementChild?.scrollIntoView({ behavior: still ? "auto" : "smooth" });
  }, [turns.length, streaming]);

  const send = useCallback(async () => {
    const message = draft.trim();
    if (!message || busy) return;

    // Abbrechen statt stoppen: beim Stoppen liefert der Browser das letzte
    // Ergebnis nach, und der gesendete Satz stuende wieder im Feld.
    listener.current?.cancel();
    listener.current = null;
    setListening(false);
    stopSpeaking();
    setSpeaking(false);

    const responseTimeMs = Date.now() - startedAt.current;
    refocus.current = true;
    setBusy(true);
    setError(null);
    setDraft("");
    setTurns((prev) => [
      ...prev,
      { turnIndex: prev.length, speaker: "user", content: message },
    ]);
    // Nicht angekommen heisst: nichts gespeichert. Der Text gehoert zurueck ins
    // Feld, sonst ist er weg, und loeschen und neu tippen geht nicht.
    const giveBack = (reason: string) => {
      setError(reason);
      setTurns((prev) => prev.slice(0, -1));
      setDraft(message);
      setStreaming("");
    };

    // Ob der Satz angekommen ist, weiß nur der Server. Nach dem Neuladen steht er
    // entweder im Verlauf oder wieder im Feld.
    const reload = (reason: string) => {
      giveBack(reason);
      writeDraft(draftKey, { at: turns.length, text: message });
      window.location.reload();
    };

    const abort = new AbortController();
    const giveUp = setTimeout(() => abort.abort(), GIVE_UP_AFTER_MS);
    try {
      const res = await fetch(`/api/sessions/${sessionId}/turn`, {
        method: "POST",
        signal: abort.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          message,
          responseTimeMs,
          modality: voice ? "voice" : "text",
          turnIndex: turns.length,
        }),
      });

      if (!res.ok || !res.body) {
        // Der Server ist weiter als diese Seite, etwa nach einem Funkloch.
        if (res.status === 412) return reload("Das Gespräch ist schon weiter. Die Seite lädt neu.");
        giveBack(await fehlertext(res, "Der Server hat den Beitrag nicht angenommen."));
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
        giveBack(acc.split("[[FEHLER]]")[1]?.trim() || "Unbekannter Fehler");
        return;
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
        if (readAloud) {
          speak(reply);
          setSpeaking(isSpeaking());
        }
      }
      setStreaming("");
      if (acc.includes("[[ENDE]]")) setFinished(true);
      // Der Replay-Fortschritt darüber wird auf dem Server gerendert.
      if (replaying) router.refresh();
    } catch {
      if (abort.signal.aborted) return reload("Es kam keine Antwort an. Die Seite lädt neu.");
      giveBack(
        "Keine Verbindung. Dein Text steht noch im Feld, sende ihn, sobald du wieder Netz hast.",
      );
    } finally {
      clearTimeout(giveUp);
      setBusy(false);
      startedAt.current = Date.now();
      setSeconds(0);
    }
  }, [busy, draft, draftKey, readAloud, replaying, router, sessionId, turns.length, voice]);

  const attachInput = useCallback((el: HTMLTextAreaElement | null) => {
    input.current = el;
    // React kennt nur eine Nachbildung von beforeinput, deshalb direkt.
    el?.addEventListener("beforeinput", onlyForward);
  }, []);

  function toggleListening() {
    if (listening) {
      // Bis der Browser das Ende meldet, kommt noch der Schluss des Satzes. So
      // lange bleibt der Knopf an, sonst überlappen sich zwei Aufnahmen, und das
      // Mikrofon läuft, während hier "aus" steht (E76). Ein zweiter Tipp bricht ab.
      if (stopping.current) {
        listener.current?.cancel();
        setListening(false);
      } else {
        stopping.current = true;
        listener.current?.stop();
      }
      return;
    }
    stopping.current = false;
    setError(null);
    // Sonst schriebe das Mikrofon die Figur mit, und zurücknehmen geht nicht.
    stopSpeaking();
    setSpeaking(false);
    // Die Erkennung endet bei Sprechpausen von selbst. Ein neuer Start haengt
    // an, sonst waere Gesagtes zuruecknehmbar.
    const before = draft.trim();
    listener.current = listen({
      onText: (text) =>
        setDraft((before ? `${before} ${text}` : text).slice(0, MAX_MESSAGE_CHARS)),
      onError: (message) => {
        setError(message);
        setListening(false);
      },
      onUnavailable: (message) => {
        // Sonst bliebe das Feld gesperrt, und es ginge weder Sprechen noch Tippen.
        setError(message);
        setListening(false);
        setVoice(false);
      },
      onEnd: () => setListening(false),
    });
    setListening(listener.current !== null);
  }

  return (
    <>
      <div className="chat" ref={log} role="log" aria-label="Gesprächsverlauf">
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
      </div>

      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}
      {!busy && !error && !finished && turns.at(-1)?.speaker === "user" && (
        <p className="muted">
          Auf deinen letzten Beitrag kam noch keine Antwort an. Lade die Seite neu oder
          schreib einfach weiter.
        </p>
      )}
      {notice && !error && <p className="muted">{notice}</p>}
      <div role="status">
        {slow && (
          <p className="muted">
            Das dauert länger als sonst. Nach gut einer Minute bricht die App von selbst ab, dein
            Text geht dabei nicht verloren.
          </p>
        )}
      </div>

      {finished ? (
        <div className="card">
          <p>Das Gespräch ist beendet.</p>
          <a className="button" href={`/train/${sessionId}/feedback`}>
            Feedback ansehen
          </a>
        </div>
      ) : (
        <>
          <label htmlFor="beitrag" className="sr-only">
            Deine Antwort
          </label>
          <textarea
            id="beitrag"
            ref={attachInput}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={MAX_MESSAGE_CHARS}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder={
              voice
                ? "Sprich. Was erkannt wird, erscheint hier."
                : "Deine Antwort. Löschen ist bewusst deaktiviert."
            }
            disabled={busy || listening}
            readOnly={voice}
          />
          <div className="row" style={{ alignItems: "center", marginTop: 8 }}>
            <span className={`timer ${seconds >= LATE_AFTER_SECONDS ? "late" : ""}`}>
              {busy ? "Figur antwortet …" : speaking ? "Figur spricht …" : `${antwortzeit(seconds)} seit dem letzten Beitrag`}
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

          {/* Unter dem Feld, damit Antwort und Feld über der Tastatur zusammenbleiben. */}
          {voices === "online" && (
            <p className="muted">
              Vorlesen geht hier nicht: Dein Browser hat keine deutsche Stimme auf dem Gerät.
              Onlinestimmen nutzt die App nicht, sie würden den Text übertragen.
            </p>
          )}
          {voices === "device" && (
            <div className="muted" style={{ marginBottom: 8 }}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={readAloud}
                  onChange={(e) => {
                    setReadAloud(e.target.checked);
                    // Das iPhone liest nur vor, wenn einmal direkt nach einem Tipp
                    // gesprochen wurde. Die Antworten kommen später (E86).
                    if (e.target.checked) speak("Vorlesen ist an.");
                    else stopSpeaking();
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
        </>
      )}
    </>
  );
}
