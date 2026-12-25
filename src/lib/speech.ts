/**
 * Auswertung gesprochener Beiträge.
 *
 * Reine Funktionen, kein Modell. Sie werten aus, was die Spracherkennung als
 * Text liefert, plus die gemessene Dauer. Damit sind Sprechtempo und
 * Füllwörter aus docs/07-architektur.md abgedeckt, ohne dass Audio irgendwo
 * gespeichert werden muss.
 *
 * Bewusste Grenze: Pausen innerhalb eines Beitrags sind so nicht messbar. Die
 * Spracherkennung liefert Text, keine Zeitstempel pro Wort.
 */

import { anzahl } from "./labels";

/**
 * Deutsche Füllwörter und Verzögerungslaute.
 *
 * Nur solche, die als Verzögerung dienen. Wörter wie "eigentlich" oder "quasi"
 * können auch inhaltlich gemeint sein und stehen deshalb nicht drin: ein
 * Feedback, das korrekte Sprache anstreicht, wäre schlechter als keins.
 */
const FILLERS = [
  "ähm", "ähem", "äh", "öh", "hm", "hmm", "mhm",
  "halt", "sozusagen", "irgendwie", "also",
];

/**
 * Setzt die erkannten Stücke zu einem Text zusammen.
 *
 * Manche Browser liefern jedes Stück noch einmal samt Vorgänger: "guten",
 * "guten Tag". Beginnt ein Stück mit dem Ende des bisherigen Texts, ersetzt es
 * dieses, sonst stünde alles doppelt im Feld, und löschen geht dort nicht (E76).
 */
export function joinTranscripts(pieces: string[]): string {
  let parts: string[] = [];
  for (const piece of pieces) {
    const next = piece.replace(/\s+/g, " ").trim();
    if (!next) continue;
    const repeated = parts.findIndex((_, i) =>
      `${next} `.toLowerCase().startsWith(`${parts.slice(i).join(" ")} `.toLowerCase()),
    );
    parts = [...(repeated === -1 ? parts : parts.slice(0, repeated)), next];
  }
  return parts.join(" ");
}

export type SpeechStats = {
  words: number;
  seconds: number;
  /** Wörter pro Minute, null wenn die Dauer fehlt oder zu kurz ist. */
  wordsPerMinute: number | null;
  fillers: number;
  /** Anteil Füllwörter an allen Wörtern, null bei leerem Beitrag. */
  fillerRate: number | null;
  /** Welche Füllwörter tatsächlich vorkamen, für den Beleg im Feedback. */
  fillersUsed: string[];
};

/** Kürzeste Dauer, ab der ein Sprechtempo aussagekräftig ist. */
const MIN_SECONDS_FOR_RATE = 3;

/**
 * Darunter besteht die Zeit fast nur aus Pause, etwa weil das Handy zwischendurch
 * weglag. "0 Wörter pro Minute" sagt nichts über das Sprechen.
 */
const MIN_WORDS_PER_MINUTE = 20;

export function analyseSpeech(text: string, durationMs: number | null): SpeechStats {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-zäöüß\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  const used = new Set<string>();
  let fillers = 0;
  for (const token of tokens) {
    if (FILLERS.includes(token)) {
      fillers += 1;
      used.add(token);
    }
  }

  const seconds = durationMs === null ? 0 : durationMs / 1000;
  const rate = seconds >= MIN_SECONDS_FOR_RATE ? (tokens.length / seconds) * 60 : 0;
  return {
    words: tokens.length,
    seconds,
    wordsPerMinute: rate >= MIN_WORDS_PER_MINUTE ? rate : null,
    fillers,
    fillerRate: tokens.length === 0 ? null : fillers / tokens.length,
    fillersUsed: [...used].sort(),
  };
}

/**
 * Ein Satz zum Sprechverhalten, oder null wenn die Datenlage nichts hergibt.
 *
 * Bewusst ohne Zielwert für das Tempo. Es gibt keinen belegten Richtwert für
 * gutes Sprechtempo im Gespräch, und ein erfundener wäre Pseudo-Präzision.
 * Genannt wird nur, was auffällt.
 */
export function describeSpeech(stats: SpeechStats): string | null {
  if (stats.words < 5) return null;

  const parts: string[] = [];
  if (stats.wordsPerMinute !== null) {
    // Die Dauer laeuft ab dem Ende der Antwort der Figur, nicht ab dem ersten
    // Wort. Ohne den Zusatz saehe Nachdenken aus wie langsames Sprechen.
    parts.push(`${Math.round(stats.wordsPerMinute)} Wörter pro Minute, Denkpausen mitgerechnet`);
  }
  if (stats.fillers > 0 && stats.fillerRate !== null) {
    parts.push(
      `${anzahl(stats.fillers, "Füllwort", "Füllwörter")} (${stats.fillersUsed.join(", ")}), das sind ${Math.round(
        stats.fillerRate * 100,
      )} Prozent`,
    );
  }
  return parts.length ? parts.join(", ") + "." : null;
}
