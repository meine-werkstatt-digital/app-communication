"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import {
  WIRKUNG,
  auftakt,
  beendetVon,
  gemischt,
  istAnfangVon,
  offenerSchritt,
  verlauf,
  zuege,
  type DialogSteps,
} from "@/engine/dialog";
import { readDraft, writeDraft } from "@/lib/entwurf";
import { fehlertext } from "@/lib/fehlertext";
import { replayStage } from "@/lib/replay";
import { ReplayStatus } from "./replay-status";
import { Rueckfrage, type GestellteFrage } from "./rueckfrage";
import { Beitraege } from "./verlauf";
import { speak, stopSpeaking, voiceSource } from "./voice";

/** So oft versucht die Seite von selbst, Ungespeichertes nachzureichen. */
const NOCHMAL_MS = 15 * 1000;

/** Danach gilt die Verbindung als verloren. Das kommt auf dem Handy vor (E85). */
const SPEICHERN_MS = 20 * 1000;

/** So lange wartet die Seite nach dem Laden auf eine Stimme, einmal je Sekunde. */
const STIMME_VERSUCHE = 30;

/**
 * Der Server nimmt diesen Weg nie an: Ein anderes Gerät war schneller, das Gespräch
 * ist weg, oder der Dialog kennt die Antwort nicht mehr. Dann gilt sein Stand.
 */
const VERWORFEN = [400, 404, 409, 412];

/** Der Zugang ist abgelaufen. Wiederholen hilft erst nach dem Anmelden. */
const ABGEMELDET = 401;

/** Zwei Tipps so kurz nacheinander an derselben Stelle sind ein Doppeltipp. */
const DOPPELTIPP_MS = 500;
const DOPPELTIPP_PX = 40;

type Entwurf = { weg: string[]; replayVon: number | null };

/**
 * Das Training: lesen, eine Antwort wählen, sofort sehen, wie sie wirkt.
 *
 * Der ganze Dialog ist schon da. Jede Wahl wirkt deshalb ohne Wartezeit und auch
 * ohne Netz. Gespeichert wird im Hintergrund (E89).
 */
export function Training({
  sessionId,
  steps,
  gespeichert,
  replay,
  rueckfragen,
  kiBereit,
}: {
  sessionId: string;
  steps: DialogSteps;
  /** Der Weg, den der Server kennt. */
  gespeichert: string[];
  replay: { fromTurn: number; oldText: string | null } | null;
  rueckfragen: GestellteFrage[];
  /** Ist ein Key für die KI da? Das Training braucht keinen. */
  kiBereit: boolean;
}) {
  const [weg, setWeg] = useState(gespeichert);
  /** Nach der Wahl steht erst die Rückmeldung da, dann mit "Weiter" der nächste Schritt. */
  const [rueckmeldung, setRueckmeldung] = useState(
    () => beendetVon(steps, gespeichert) !== null,
  );
  const [fragen, setFragen] = useState(rueckfragen);
  const [stimme, setStimme] = useState<ReturnType<typeof voiceSource>>("none");
  const [vorlesen, setVorlesen] = useState(false);
  const { stand, fehler, speichern } = useSpeichern(sessionId, gespeichert, replay?.fromTurn ?? null);

  const ziel = useRef<HTMLHeadingElement>(null);
  const gespraech = useRef<HTMLDivElement>(null);
  const bewegt = useRef(false);
  const doppeltipp = useDoppeltipp();

  // Eine Wahl, die den Server nicht erreicht hat, übersteht das Neuladen (E55).
  // Nach einem Replay gilt sie nicht mehr, sonst käme der verworfene Teil zurück.
  useEffect(() => {
    const entwurf = readDraft<Entwurf>(`gespraech:${sessionId}`);
    if (
      entwurf &&
      entwurf.replayVon === (replay?.fromTurn ?? null) &&
      entwurf.weg.length > gespeichert.length &&
      istAnfangVon(gespeichert, entwurf.weg) &&
      zuege(steps, entwurf.weg)
    ) {
      setWeg(entwurf.weg);
      setRueckmeldung(true);
      speichern(entwurf.weg);
    } else writeDraft(`gespraech:${sessionId}`, null);
    // Nur beim Öffnen der Seite.
  }, []);

  // Manche Browser nennen ihre Stimmen erst kurz nach dem Laden. Ist eine da,
  // muss niemand mehr nachsehen: Sonst liefe die Uhr, solange die Seite offen ist.
  useEffect(() => {
    let versuche = 0;
    const pruefe = () => {
      const quelle = voiceSource();
      setStimme(quelle);
      versuche++;
      if (quelle === "device" || versuche >= STIMME_VERSUCHE) clearInterval(timer);
    };
    const timer = setInterval(pruefe, 1000);
    pruefe();
    return () => clearInterval(timer);
  }, []);

  // Beim Verlassen verstummen. Links laden die Seite neu, dann räumt React nicht
  // auf, deshalb zusätzlich pagehide.
  useEffect(() => {
    window.addEventListener("pagehide", stopSpeaking);
    return () => {
      window.removeEventListener("pagehide", stopSpeaking);
      stopSpeaking();
    };
  }, []);

  // Nach jedem Tipp verschwindet der Knopf. Ohne das hier stünde man mit Tastatur
  // oder Vorleseprogramm wieder am Seitenanfang.
  useEffect(() => {
    if (!bewegt.current) return;
    ziel.current?.focus({ preventScroll: true });
    // Nach der Wahl an die eigene Antwort, sonst liegt sie auf dem Handy über dem
    // Bild. Beim nächsten Schritt an das, was die Figur sagt.
    const neu = rueckmeldung ? 2 : Math.max(1, auftakt(steps, weg).length);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const beitraege = gespraech.current?.children;
    beitraege?.[beitraege.length - neu]?.scrollIntoView({ behavior: still ? "auto" : "smooth" });
  }, [weg, rueckmeldung, steps]);

  const zug = zuege(steps, weg)?.at(-1);
  const schritt = offenerSchritt(steps, weg);
  const ende = beendetVon(steps, weg);
  const beitraege = [...verlauf(steps, weg), ...(rueckmeldung ? [] : auftakt(steps, weg))];
  const effekt = (id: string) => zuege(steps, weg)?.find((z) => z.option.id === id)?.option.effect;

  const vorlesenWennAn = (text: string | undefined) => {
    stopSpeaking();
    if (vorlesen && text) speak(text);
  };

  const waehle = (event: MouseEvent, optionId: string) => {
    if (doppeltipp(event)) return;
    const neu = [...weg, optionId];
    bewegt.current = true;
    setWeg(neu);
    setRueckmeldung(true);
    vorlesenWennAn(zuege(steps, neu)?.at(-1)?.option.reply);
    speichern(neu);
  };

  const weiter = (event: MouseEvent) => {
    if (doppeltipp(event)) return;
    bewegt.current = true;
    setRueckmeldung(false);
    vorlesenWennAn(schritt?.line);
  };

  const stelle = rueckmeldung ? zug?.stepId : schritt?.id;

  return (
    <>
      <ReplayStatus
        stage={replayStage(
          replay?.fromTurn ?? null,
          beitraege.map((b, turnIndex) => ({ ...b, turnIndex })),
          ende !== null,
        )}
      />

      <div className="chat" ref={gespraech} role="log" aria-label="Gesprächsverlauf">
        <Beitraege beitraege={beitraege} effekt={effekt} />
      </div>

      {rueckmeldung && zug ? (
        <div className={`card wirkung ${zug.option.effect}`}>
          <h3 ref={ziel} tabIndex={-1}>
            {WIRKUNG[zug.option.effect]}
          </h3>
          <p>{zug.option.why}</p>
          <p>
            <strong>Fürs echte Gespräch:</strong> {zug.step.tip}
          </p>
          <details className="basis">
            <summary>Warum die anderen Antworten anders wirken</summary>
            {zug.step.options
              .filter((o) => o.id !== zug.option.id)
              .map((o) => (
                <div key={o.id} className="andere">
                  <p>
                    <strong>{WIRKUNG[o.effect]}:</strong> {o.text}
                  </p>
                  <p className="muted">{o.why}</p>
                </div>
              ))}
          </details>
          {ende ? (
            <>
              <p>
                {ende === "persona"
                  ? "Die Figur hat das Gespräch beendet."
                  : "Damit ist das Gespräch zu Ende."}
              </p>
              {stand === "gespeichert" ? (
                <a
                  className="button"
                  href={`/train/${sessionId}/feedback`}
                  onClick={(e) => doppeltipp(e) && e.preventDefault()}
                >
                  Feedback ansehen
                </a>
              ) : (
                <button disabled>{fehler ? "Noch nicht gespeichert" : "Wird gespeichert …"}</button>
              )}
            </>
          ) : (
            <button onClick={weiter}>Weiter</button>
          )}
        </div>
      ) : schritt ? (
        <section aria-labelledby="antworten">
          <h3 id="antworten" ref={ziel} tabIndex={-1}>
            Wie antwortest du?
          </h3>
          <div className="antworten">
            {gemischt(schritt.options, `${sessionId}:${schritt.id}`).map((o) => (
              <button key={o.id} className="secondary antwort" onClick={(e) => waehle(e, o.id)}>
                {o.text}
              </button>
            ))}
          </div>
          {weg.length === 0 && (
            <p className="muted">
              Sag deine Wahl einmal laut, bevor du tippst. Die Sätze sind Beispiele: Im echten
              Gespräch zählen deine eigenen Worte.
            </p>
          )}
        </section>
      ) : null}

      <div role="status">
        {fehler && (
          <div className="notice">
            <p>Noch nicht gespeichert. {fehler.text}</p>
            {fehler.endgueltig ? (
              <a className="button" href={`/train/${sessionId}`}>
                Seite neu laden
              </a>
            ) : (
              <button className="secondary" onClick={() => speichern(weg)}>
                Jetzt speichern
              </button>
            )}
          </div>
        )}
      </div>

      {stelle && (
        <Rueckfrage
          // Neue Stelle, neues Feld.
          key={`${stelle}:${rueckmeldung}`}
          sessionId={sessionId}
          weg={weg}
          gewaehlt={rueckmeldung ? (zug?.option.effect ?? null) : null}
          bisher={fragen.filter((f) => f.stepId === stelle)}
          bereit={kiBereit}
          onAntwort={(neu) => setFragen((alle) => [...alle, neu])}
        />
      )}

      {stimme === "online" && (
        <p className="muted">
          Vorlesen geht hier nicht: Dein Browser hat keine deutsche Stimme auf dem Gerät.
          Onlinestimmen nutzt die App nicht, sie würden den Text übertragen.
        </p>
      )}
      {stimme === "device" && !ende && (
        <div className="muted">
          <label className="check">
            <input
              type="checkbox"
              checked={vorlesen}
              onChange={(e) => {
                setVorlesen(e.target.checked);
                // Das iPhone liest nur vor, wenn einmal direkt nach einem Tipp
                // gesprochen wurde (E86).
                if (e.target.checked) speak("Vorlesen ist an.");
                else stopSpeaking();
              }}
            />
            Die Figur vorlesen lassen
          </label>
          Läuft auf dem Gerät, nichts wird übertragen.
        </div>
      )}
    </>
  );
}

/**
 * Erkennt den zweiten Tipp eines Doppeltipps. Nach dem ersten liegt schon etwas anderes
 * unter dem Finger: Nach "Weiter" war das eine Antwort, und die lässt sich im Gespräch
 * nicht zurücknehmen (E96). Tastatur und Vorleseprogramm haben keine Stelle und zählen nie.
 */
function useDoppeltipp() {
  const letzter = useRef<{ x: number; y: number; um: number } | null>(null);
  return useCallback((event: MouseEvent): boolean => {
    if (event.detail === 0) return false;
    const vorher = letzter.current;
    letzter.current = { x: event.clientX, y: event.clientY, um: event.timeStamp };
    return (
      vorher !== null &&
      event.timeStamp - vorher.um < DOPPELTIPP_MS &&
      Math.hypot(event.clientX - vorher.x, event.clientY - vorher.y) < DOPPELTIPP_PX
    );
  }, []);
}

/**
 * Speichert im Hintergrund, immer den neuesten Weg und nie zwei zugleich. Klappt es
 * nicht, geht das Training weiter, und die Seite versucht es wieder.
 */
function useSpeichern(sessionId: string, gespeichert: string[], replayVon: number | null) {
  const [stand, setStand] = useState<"gespeichert" | "offen">("gespeichert");
  const [fehler, setFehler] = useState<{ text: string; endgueltig: boolean } | null>(null);
  const soll = useRef(gespeichert);
  const laeuft = useRef(false);
  /** Die Seite wird gerade verlassen oder neu geladen. */
  const geht = useRef(false);
  const schluessel = `gespraech:${sessionId}`;

  // Beim Neuladen lebt die alte Seite noch kurz weiter und bekommt die Antwort auf
  // ihr Speichern. Löschte sie dann den Entwurf, stünde die neue Seite ohne die
  // Wahl da, wenn der Server sie beim Rendern noch nicht kannte (E91). Der Entwurf
  // bleibt deshalb liegen, und die neue Seite entscheidet: Kennt der Server die
  // Wahl schon, räumt sie ihn weg, sonst reicht sie ihn nach.
  useEffect(() => {
    const verlassen = () => {
      geht.current = true;
    };
    const zurueck = () => {
      geht.current = false;
    };
    window.addEventListener("beforeunload", verlassen);
    window.addEventListener("pagehide", verlassen);
    window.addEventListener("pageshow", zurueck);
    return () => {
      window.removeEventListener("beforeunload", verlassen);
      window.removeEventListener("pagehide", verlassen);
      window.removeEventListener("pageshow", zurueck);
    };
  }, []);

  const senden = useCallback(async () => {
    if (laeuft.current) return;
    laeuft.current = true;
    try {
      for (;;) {
        const weg = soll.current;
        const res = await fetch(`/api/sessions/${sessionId}/weg`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ weg }),
          signal: AbortSignal.timeout(SPEICHERN_MS),
        });
        if (!res.ok) {
          const verworfen = VERWORFEN.includes(res.status);
          if (verworfen) writeDraft(schluessel, null);
          // Abgemeldet: Die Wahl bleibt im Entwurf und ist nach dem Anmelden wieder
          // da. Nur das Wiederholen alle paar Sekunden hört auf.
          setFehler({
            text: await fehlertext(res, "Der Server hat den Stand nicht angenommen."),
            endgueltig: verworfen || res.status === ABGEMELDET,
          });
          return;
        }
        if (weg === soll.current) break;
      }
      if (!geht.current) writeDraft(schluessel, null);
      setStand("gespeichert");
      setFehler(null);
    } catch {
      setFehler({
        text: "Keine Verbindung. Du kannst weitermachen, die App holt das Speichern nach.",
        endgueltig: false,
      });
    } finally {
      laeuft.current = false;
    }
  }, [schluessel, sessionId]);

  const speichern = useCallback(
    (weg: string[]) => {
      soll.current = weg;
      writeDraft(schluessel, { weg, replayVon } satisfies Entwurf);
      setStand("offen");
      void senden();
    },
    [replayVon, schluessel, senden],
  );

  useEffect(() => {
    if (!fehler || fehler.endgueltig) return;
    const timer = setInterval(() => void senden(), NOCHMAL_MS);
    const sofort = () => void senden();
    window.addEventListener("online", sofort);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", sofort);
    };
  }, [fehler, senden]);

  return { stand, fehler, speichern };
}
