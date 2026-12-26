/**
 * Schnittstelle zur KI. Sie beantwortet Rückfragen, mehr nicht (E90).
 *
 * Bewusst eine Methode: Das Training braucht keine KI, und für eine kurze Frage
 * mit kurzer Antwort braucht es weder Stream noch Schema.
 */

/**
 * Verbrauch eines Aufrufs. Null heißt: der Anbieter hat nichts gemeldet. Das ist
 * etwas anderes als null Tokens und wird auch anders angezeigt (E46).
 */
export type Usage = { input: number | null; output: number | null };

/**
 * Längste Wartezeit auf eine Antwort. Ohne Grenze hinge die Seite, wenn der
 * Anbieter die Verbindung annimmt und dann schweigt (E64).
 */
export const ASK_TIMEOUT_MS = 30 * 1000;

/** Längste Wartezeit auf die Modellliste. Sonst hinge /api/health mit dem Anbieter. */
export const MODELS_TIMEOUT_MS = 10 * 1000;

/** Das Modell hat die Antwort zurückgehalten oder nichts Brauchbares geliefert. */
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
  id: "gemini" | "fake";
  model: string;
  /** Sind Zugangsdaten vorhanden? */
  hasCredentials(): boolean;
  /** Eine Frage, eine Antwort. */
  ask(input: { system: string; prompt: string }): Promise<{ text: string; usage: Usage }>;
  /**
   * Prüft, ob es das eingestellte Modell beim Anbieter wirklich gibt. Modellnamen
   * ändern sich, alte werden abgeschaltet.
   */
  verifyModels(): Promise<{ ok: boolean; detail: string }>;
};
