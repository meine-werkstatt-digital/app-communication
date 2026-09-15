/**
 * Auswahl des AI-Anbieters.
 *
 * `AI_PROVIDER` entscheidet. Ohne Angabe wird der Anbieter genommen, für den
 * Zugangsdaten vorhanden sind. Sind beide gesetzt, gewinnt Gemini, weil das die
 * bewusste Umstellung war.
 */
import { anthropicProvider } from "./anthropic";
import { fakeProvider } from "./fake";
import { geminiProvider } from "./gemini";
import type { Provider } from "./types";

export type ProviderId = "anthropic" | "gemini" | "fake";

/**
 * Welcher Anbieter gilt.
 *
 * `fake` ruft kein Modell auf und wird deshalb NIE automatisch gewaehlt, auch
 * nicht als Rueckfall ohne Key. Nur wer ihn ausdruecklich eintraegt, bekommt
 * ihn, und `npm run check` und `/api/health` sagen dann laut, dass die App
 * keine echten Antworten liefert.
 */
export function resolveProviderId(
  env: Record<string, string | undefined> = process.env,
): ProviderId {
  const explicit = env.AI_PROVIDER?.trim().toLowerCase();
  if (explicit === "anthropic" || explicit === "gemini" || explicit === "fake") return explicit;
  if (env.GEMINI_API_KEY) return "gemini";
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) return "anthropic";
  return "gemini";
}

let cached: Provider | null = null;
let cachedFor: ProviderId | null = null;

export function provider(): Provider {
  const id = resolveProviderId();
  if (!cached || cachedFor !== id) {
    cached =
      id === "anthropic" ? anthropicProvider() : id === "fake" ? fakeProvider() : geminiProvider();
    cachedFor = id;
  }
  return cached;
}

/** Nur für Tests: erzwingt einen Neuaufbau nach geänderten Variablen. */
export function resetProvider(): void {
  cached = null;
  cachedFor = null;
}

export function hasApiKey(): boolean {
  return provider().hasCredentials();
}

/** Name der Umgebungsvariable, die der aktive Anbieter erwartet. */
export function keyName(): string {
  const id = provider().id;
  if (id === "anthropic") return "ANTHROPIC_API_KEY";
  if (id === "fake") return "AI_PROVIDER";
  return "GEMINI_API_KEY";
}

/**
 * Laeuft die App gerade ohne echtes Modell? Wird an mehreren Stellen sichtbar
 * gemacht, damit ein versehentlich stehengebliebenes AI_PROVIDER=fake nicht
 * unbemerkt in den Betrieb geht.
 */
export function isFake(): boolean {
  return provider().id === "fake";
}

export { ModelRefusedError } from "./types";
export type { Provider, ProviderTurn } from "./types";
