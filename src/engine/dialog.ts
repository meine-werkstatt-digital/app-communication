/**
 * Das Training selbst: vorbereitete Gespräche mit Antwortvorschlägen (E89).
 *
 * Alles hier ist reine Rechnung ohne Datenbank, Netz und KI. Browser und Server
 * benutzen dieselben Funktionen: Der Browser reagiert sofort, der Server prüft
 * den Weg noch einmal und speichert ihn.
 *
 * Der ganze Stand eines Gesprächs ist der Weg: die Kennungen der gewählten
 * Antworten in ihrer Reihenfolge, zum Beispiel ["a1", "b2"].
 */

/** strong wirkt, ok geht, weak schwächt, break kippt das Gespräch. */
export type Effect = "strong" | "ok" | "weak" | "break";

export type DialogOption = {
  id: string;
  effect: Effect;
  /** Was du sagst. */
  text: string;
  /** Was die Figur darauf sagt oder tut. */
  reply: string;
  /** Warum das wirkt oder nicht wirkt. */
  why: string;
  /** Nächster Schritt, oder wer das Gespräch beendet. */
  next?: string;
  end?: "user" | "persona";
};

export type DialogStep = {
  /** Erzählung: was gerade passiert. */
  scene?: string;
  /** Satz der Figur vor deiner Antwort. */
  line?: string;
  skill: string;
  principle: string;
  /** Der eine nächste Schritt fürs echte Gespräch. */
  tip: string;
  options: DialogOption[];
};

/** Der erste Schritt ist der Anfang. */
export type DialogSteps = Record<string, DialogStep>;

export type Beitrag = {
  speaker: "scene" | "persona" | "user";
  content: string;
  optionId?: string;
};

export type Zug = { stepId: string; step: DialogStep; option: DialogOption };

/** Die Züge eines Wegs. Null, wenn der Weg so nicht möglich ist. */
export function zuege(steps: DialogSteps, weg: string[]): Zug[] | null {
  const liste: Zug[] = [];
  let stepId: string | undefined = Object.keys(steps)[0];
  for (const id of weg) {
    const step: DialogStep | undefined = stepId ? steps[stepId] : undefined;
    const option: DialogOption | undefined = step?.options.find((o) => o.id === id);
    if (!stepId || !step || !option) return null;
    liste.push({ stepId, step, option });
    stepId = option.next;
  }
  return liste;
}

/** Der Schritt, der jetzt dran ist. Null, wenn das Gespräch zu Ende ist. */
export function offenerSchritt(steps: DialogSteps, weg: string[]): (DialogStep & { id: string }) | null {
  const letzter = zuege(steps, weg)?.at(-1);
  const id = letzter ? letzter.option.next : Object.keys(steps)[0];
  return id && steps[id] ? { id, ...steps[id] } : null;
}

/** Wer das Gespräch beendet hat. Null, solange es läuft. */
export function beendetVon(steps: DialogSteps, weg: string[]): "user" | "persona" | null {
  return zuege(steps, weg)?.at(-1)?.option.end ?? null;
}

const vorspann = (step: DialogStep): Beitrag[] => [
  ...(step.scene ? [{ speaker: "scene" as const, content: step.scene }] : []),
  ...(step.line ? [{ speaker: "persona" as const, content: step.line }] : []),
];

/**
 * Das Gespräch zum Weg. Ein längerer Weg hängt nur an, er ändert nichts davor.
 * Deshalb genügt es, beim Speichern die neuen Beiträge zu ergänzen.
 */
export function verlauf(steps: DialogSteps, weg: string[]): Beitrag[] {
  return (zuege(steps, weg) ?? []).flatMap(({ step, option }) => [
    ...vorspann(step),
    { speaker: "user" as const, content: option.text, optionId: option.id },
    { speaker: "persona" as const, content: option.reply },
  ]);
}

type Gespeichert = { speaker: string; content: string; optionId: string | null };

/** Der gespeicherte Weg: die gewählten Antworten in ihrer Reihenfolge. */
export const wegAus = (turns: Gespeichert[]): string[] =>
  turns.flatMap((t) => (t.speaker === "user" && t.optionId ? [t.optionId] : []));

/** Ein freies Gespräch mit der KI von vor E89. Nur noch zum Nachlesen. */
export const istAltesGespraech = (turns: Gespeichert[]): boolean =>
  turns.some((t) => t.speaker === "user" && t.optionId === null);

/**
 * Lässt sich das gespeicherte Gespräch mit diesem Dialog fortsetzen? Nein, wenn der
 * Dialog seitdem überarbeitet wurde. Kleine Änderungen am Wortlaut stören nicht.
 */
export function passtZu(steps: DialogSteps, turns: Gespeichert[]): boolean {
  const weg = wegAus(turns);
  if (!zuege(steps, weg)) return false;
  const soll = [...verlauf(steps, weg), ...auftakt(steps, weg)];
  return turns.every(
    (t, i) => soll[i]?.speaker === t.speaker && (soll[i].optionId ?? null) === t.optionId,
  );
}

/** Beginnt der längere Weg mit dem kürzeren? */
export const istAnfangVon = (kurz: string[], lang: string[]): boolean =>
  kurz.length <= lang.length && kurz.every((id, i) => id === lang[i]);

/** Was vor der nächsten Antwort zu sehen ist. */
export function auftakt(steps: DialogSteps, weg: string[]): Beitrag[] {
  const step = offenerSchritt(steps, weg);
  return step ? vorspann(step) : [];
}

/**
 * Gemischte Reihenfolge der Antworten, gleich bei jedem Neuladen. Sonst stünde
 * die beste Antwort immer an derselben Stelle.
 */
export function gemischt(options: DialogOption[], samen: string): DialogOption[] {
  // FNV-1a mit Nachmischen: klein, ohne Abhängigkeit, überall gleich.
  const wert = (text: string) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    return (h ^ (h >>> 13)) >>> 0;
  };
  return options
    .map((option) => ({ option, rang: wert(`${samen}:${option.id}`) }))
    .sort((a, b) => a.rang - b.rang)
    .map(({ option }) => option);
}

export const WIRKUNG: Record<Effect, string> = {
  strong: "Das wirkt",
  ok: "Geht, da ist mehr drin",
  weak: "Das schwächt das Gespräch",
  break: "Hier kippt es",
};

/** Nur zum Rechnen, nie im Text sichtbar (E14). */
const WERT: Record<Effect, number> = { strong: 9, ok: 6, weak: 3, break: 1 };

export type Befund = {
  skillId: string;
  principleId: string;
  observation: string;
  quote: string;
  nextStep: string;
  alternative: string | null;
  score: number;
  replayFromTurn: number | null;
};

/**
 * Auswertung nach festen Regeln: je Fähigkeit ein Befund, belegt mit der
 * schwächsten Wahl. War alles stark, mit der letzten.
 *
 * `gespeichert`: was schon im Transkript steht. Wurde der Dialog seitdem überarbeitet,
 * gilt dessen Wortlaut, sonst stünde das Zitat nirgends (Regel 1 in CLAUDE.md, E95).
 */
export function auswertung(
  steps: DialogSteps,
  weg: string[],
  bewertet: ReadonlySet<string>,
  gespeichert: ReadonlyArray<{ content: string }> = [],
): Befund[] {
  const stellen = verlauf(steps, weg).flatMap((b, i) => (b.speaker === "user" ? [i] : []));
  const jeSkill = new Map<string, Array<Zug & { turn: number }>>();
  (zuege(steps, weg) ?? []).forEach((zug, i) => {
    const turn = stellen[i];
    if (turn === undefined || !bewertet.has(zug.step.skill)) return;
    const liste = jeSkill.get(zug.step.skill) ?? [];
    liste.push({ ...zug, turn });
    jeSkill.set(zug.step.skill, liste);
  });
  return [...jeSkill].map(([skillId, liste]) => {
    const beleg = liste.reduce((a, b) => (WERT[b.option.effect] <= WERT[a.option.effect] ? b : a));
    const stark = beleg.option.effect === "strong";
    return {
      skillId,
      principleId: beleg.step.principle,
      observation: beleg.option.why,
      quote: gespeichert[beleg.turn]?.content ?? beleg.option.text,
      nextStep: beleg.step.tip,
      alternative: stark ? null : (beleg.step.options.find((o) => o.effect === "strong")?.text ?? null),
      score: liste.reduce((summe, z) => summe + WERT[z.option.effect], 0) / liste.length,
      replayFromTurn: stark ? null : beleg.turn,
    };
  });
}
