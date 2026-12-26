/**
 * Auswahl des KI-Anbieters. Das ist Gemini, außer in Tests.
 *
 * `fake` ruft kein Modell auf und gilt nur, wenn er ausdrücklich in `AI_PROVIDER`
 * steht, nie als Rückfall ohne Key. `npm run check` und `/api/health` melden ihn
 * dann laut (E42).
 */
import { fakeProvider } from "./fake";
import { geminiProvider } from "./gemini";
import type { Provider } from "./types";

export function provider(env: Record<string, string | undefined> = process.env): Provider {
  return env.AI_PROVIDER?.trim().toLowerCase() === "fake" ? fakeProvider() : geminiProvider(env);
}

export const hasApiKey = (): boolean => provider().hasCredentials();

export const isFake = (): boolean => provider().id === "fake";

export type { Provider } from "./types";
