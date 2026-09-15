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
  }): Promise<string>;

  /** Strukturierte Bewertung gegen ein Zod-Schema. */
  evaluate<T>(input: {
    system: string;
    prompt: string;
    schema: z.ZodType<T>;
  }): Promise<T>;

  /**
   * Prüft, ob die eingestellten Modelle beim Anbieter wirklich existieren.
   * Modellnamen ändern sich, alte werden abgeschaltet. Besser die App sagt es,
   * als dass es im Gespräch auffällt.
   */
  verifyModels(): Promise<{ ok: boolean; detail: string }>;
};
