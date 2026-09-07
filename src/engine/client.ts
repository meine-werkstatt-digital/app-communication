import Anthropic from "@anthropic-ai/sdk";

/** Zentrales Modell. Bewusst an einer Stelle, nicht ueber Dateien verstreut. */
export const MODEL = "claude-opus-5";

let client: Anthropic | null = null;

export function anthropic(): Anthropic {
  client ??= new Anthropic();
  return client;
}

/**
 * Ohne Key laufen Missionen, Kalibrierung und Reflexion weiter. Nur Simulation
 * und Feedback brauchen ihn. Die UI fragt das ab und sagt es dem Nutzer,
 * statt an einer Stelle unverstaendlich zu scheitern.
 */
export function hasApiKey(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}
