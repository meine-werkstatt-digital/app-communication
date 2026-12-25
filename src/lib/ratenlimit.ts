/** Meldet der Anbieter, dass gerade zu viele Anfragen kommen oder das Kontingent leer ist? */
export function istRatenlimit(error: unknown): boolean {
  const text = error instanceof Error ? error.message : String(error);
  return /quota|rate.?limit|429|RESOURCE_EXHAUSTED/i.test(text);
}

const PAUSE_SEKUNDEN = 60;
const VERSUCHE = 3;

/**
 * Wartet eine Minute und versucht es noch einmal, wenn der Anbieter bremst.
 *
 * Nur für den Rauchtest: Kostenlose Keys erlauben wenige Anfragen je Minute, und
 * er stellt gut ein Dutzend hintereinander. In der App wartet niemand so lange,
 * dort steht stattdessen eine Meldung.
 */
export async function mitGeduld<T>(
  tun: () => Promise<T>,
  pause: (sekunden: number) => Promise<void> = (s) => new Promise((r) => setTimeout(r, s * 1000)),
): Promise<T> {
  for (let versuch = 1; ; versuch++) {
    try {
      return await tun();
    } catch (error) {
      if (versuch >= VERSUCHE || !istRatenlimit(error)) throw error;
      console.log(`\n   Der Anbieter bremst. Weiter in ${PAUSE_SEKUNDEN} Sekunden, bitte laufen lassen.`);
      await pause(PAUSE_SEKUNDEN);
    }
  }
}
