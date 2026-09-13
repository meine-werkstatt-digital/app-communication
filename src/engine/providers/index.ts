/**
 * Auswahl des AI-Anbieters.
 *
 * `AI_PROVIDER` entscheidet. Ohne Angabe wird der Anbieter genommen, für den
 * Zugangsdaten vorhanden sind. Sind beide gesetzt, gewinnt Gemini, weil das die
 * bewusste Umstellung war.
 */
import { anthropicProvider } from "./anthropic";
import { geminiProvider } from "./gemini";
import type { Provider } from "./types";

export type ProviderId = "anthropic" | "gemini";

export function resolveProviderId(
  env: Record<string, string | undefined> = process.env,
): ProviderId {
  const explicit = env.AI_PROVIDER?.trim().toLowerCase();
  if (explicit === "anthropic" || explicit === "gemini") return explicit;
  if (env.GEMINI_API_KEY) return "gemini";
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) return "anthropic";
  return "gemini";
}

let cached: Provider | null = null;
let cachedFor: ProviderId | null = null;

export function provider(): Provider {
  const id = resolveProviderId();
  if (!cached || cachedFor !== id) {
    cached = id === "anthropic" ? anthropicProvider() : geminiProvider();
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
  return provider().id === "anthropic" ? "ANTHROPIC_API_KEY" : "GEMINI_API_KEY";
}

export { ModelRefusedError } from "./types";
export type { Provider, ProviderTurn } from "./types";
