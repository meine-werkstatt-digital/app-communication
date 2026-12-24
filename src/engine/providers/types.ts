/**
 * Gemeinsame Schnittstelle für AI-Anbieter.
 *
 * Warum überhaupt eine Abstraktion, statt den Anbieter einfach zu tauschen:
 *
 * Das größte bekannte Risiko dieses Projekts ist, dass die simulierte Figur zu
 * nett bleibt und ihr verdeckter Zustand nicht fällt (Risiko R2 in
 * `docs/09-mvp.md`). Welches Modell das besser aushält, weiß vorher niemand.
 * Mit einer Abstraktion ist der Vergleich ein Umgebungsvariablen-Wechsel und
 * der Rückweg offen. Ohne sie wäre jeder Vergleich ein Umbau.
 *
 * Die Abstraktion ist bewusst dünn: zwei Methoden, keine Optionen, die nur ein
 * Anbieter kann. Was sich nicht sauber abbilden lässt, gehört nicht hinein.
 */
import type { z } from "zod";

export type ProviderTurn = { role: "user" | "assistant"; content: string };

/**
 * Verbrauch eines Aufrufs.
 *
 * Wird mitgeschrieben, weil der Nutzer pro Aufruf zahlt und weil bei jedem Zug
 * der gesamte Verlauf mitgeht. Was eine Sitzung wirklich kostet, laesst sich
 * nur messen, nicht schaetzen (E46).
 *
 * Null heisst: der Anbieter hat nichts gemeldet. Das ist etwas anderes als
 * null Tokens und wird auch anders angezeigt.
 */
export type Usage = { input: number | null; output: number | null };

export const NO_USAGE: Usage = { input: null, output: null };

/**
 * Längste Wartezeit auf ein Modell. Ohne Grenze hinge das Gespräch, wenn der
 * Anbieter die Verbindung annimmt und dann schweigt (E64).
 *
 * Ein Zug bleibt unter der Laufzeit seiner Route (60 Sekunden).
 */
export const TURN_TIMEOUT_MS = 50 * 1000;

/**
 * Zeit für eine ganze Bewertung, die mögliche Nachfrage eingeschlossen.
 *
 * Auf Vercel endet die Funktion nach 60 Sekunden (maxDuration). Ohne kürzere
 * Grenze stirbt sie mitten im Aufruf, und die Seite erfährt es erst nach zehn
 * Minuten (E66). Anderswo gibt es diese Grenze nicht.
 */
export function evaluationTimeoutMs(env: Record<string, string | undefined> = process.env): number {
  return env.VERCEL ? 50 * 1000 : 4 * 60 * 1000;
}

/** Das Modell hat die Antwort zurückgehalten oder nichts geliefert. */
export class ModelRefusedError extends Error {
  constructor(
    message: string,
    /** Roher Grund des Anbieters, für die Diagnose. */
    readonly reason?: string,
  ) {
    super(message);
    this.name = "ModelRefusedError";
  }
}

export type Provider = {
  id: "anthropic" | "gemini" | "fake";
  /** Modell für die Simulation, ein Aufruf pro Gesprächszug. */
  simulationModel: string;
  /** Modell für die Bewertung, ein Aufruf am Ende. */
  evaluationModel: string;
  /** Sind Zugangsdaten vorhanden? */
  hasCredentials(): boolean;

  /**
   * Streamt einen Gesprächszug. `onText` bekommt die Stücke, der Rückgabewert
   * ist der vollständige Rohtext.
   */
  streamTurn(input: {
    system: string;
    history: ProviderTurn[];
    onText: (delta: string) => void;
    /** Wird einmal am Ende mit dem gemeldeten Verbrauch aufgerufen. */
    onUsage?: (usage: Usage) => void;
  }): Promise<string>;

  /** Strukturierte Bewertung gegen ein Zod-Schema. */
  evaluate<T>(input: {
    system: string;
    prompt: string;
    schema: z.ZodType<T>;
    /** Bricht den Aufruf ab, wenn die Zeit für die Bewertung um ist. */
    signal: AbortSignal;
    onUsage?: (usage: Usage) => void;
  }): Promise<T>;

  /**
   * Prüft, ob die eingestellten Modelle beim Anbieter wirklich existieren.
   * Modellnamen ändern sich, alte werden abgeschaltet. Besser die App sagt es,
   * als dass es im Gespräch auffällt.
   */
  verifyModels(): Promise<{ ok: boolean; detail: string }>;
};
