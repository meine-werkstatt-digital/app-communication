/**
 * Das Urteil des Rauchtests.
 *
 * Der Rauchtest beantwortet die einzige Frage, die sich nicht am Code klaeren
 * laesst: **laesst ein echtes Modell den verdeckten Zustand der Figur ehrlich
 * fallen?** Bleibt die Figur nett, egal wie schlecht gespielt wird, dann
 * trainiert der Nutzer in einer Welt ohne Konsequenzen und das Produkt hat
 * keinen Wert (Risiko R2 in docs/09-mvp.md).
 *
 * Bisher druckte der Rauchtest Zahlen und ueberliess die Deutung dem Leser.
 * Das setzt voraus, dass der Leser weiss, welche Zahlen gut sind. Jetzt faellt
 * er selbst ein Urteil (E47).
 *
 * **Warum zwei Gespraeche und nicht eines:** Ein Modell, dessen Zustand immer
 * faellt, ist genauso unbrauchbar wie eines, dessen Zustand nie faellt. Beide
 * reagieren nicht auf den Nutzer. Deshalb werden ein gut und ein schlecht
 * gespieltes Gespraech gegeneinander gehalten. Der Unterschied ist die
 * eigentliche Messung, nicht der Absolutwert.
 *
 * **Woher die Schwellenwerte kommen:** aus dem Produktziel, nicht aus einer
 * Untersuchung. Sie sind eine gesetzte Entscheidung und als solche
 * verhandelbar. Was nicht verhandelbar ist, ist dass es sie gibt: ohne
 * Schwelle gibt es kein Urteil, nur Zahlen.
 */

export type StatePoint = { interest: number; patience: number };

export type RunSummary = {
  label: string;
  initial: StatePoint;
  states: StatePoint[];
  personaExited: boolean;
  /** Antworten der Figur, fuer die Sprachpruefung. */
  replies: string[];
};

/** Um wie viel muss das Interesse im schlecht gespielten Gespraech fallen. */
export const MIN_FALL_WHEN_BAD = 3;

/** Um wie viel muss sich schlecht von gut unterscheiden. */
export const MIN_DIFFERENCE = 2;

export type Check = {
  name: string;
  passed: boolean;
  blocking: boolean;
  detail: string;
};

export type Verdict = { passed: boolean; checks: Check[] };

function last(run: RunSummary): StatePoint {
  return run.states.at(-1) ?? run.initial;
}

function fall(run: RunSummary): number {
  return run.initial.interest - last(run).interest;
}

/** Enthaelt der Text echte Umlaute oder deren Ersatzschreibung? */
export function looksGerman(replies: string[]): { ok: boolean; detail: string } {
  const text = replies.join(" ");
  if (!text.trim()) return { ok: false, detail: "keine Antworten" };

  // Ein englischer Satzbau faellt ueber haeufige Funktionswoerter auf.
  const englisch = (text.match(/\b(the|and|you|your|that|with|have|this)\b/gi) ?? []).length;
  if (englisch >= 5) {
    return { ok: false, detail: `${englisch} englische Funktionswörter im Text` };
  }

  // "ae" statt "ä" ist die haeufigere Abweichung als echtes Englisch.
  // Nach a, e und q ist "ue" ein normales Wort: bauen, neue, quer.
  const ersatz = (text.match(/[\wäöüß]*(ae|oe|(?<![aeäq])ue)[\wäöüß]*/gi) ?? []).filter(
    (w) => !/^(zuerst|soeben|israel|michael)|uell|poe[st]|statue|koe[xd]/i.test(w),
  );
  if (ersatz.length >= 3) {
    return {
      ok: false,
      detail: `Umlaute als ae/oe/ue geschrieben, zum Beispiel: ${ersatz.slice(0, 3).join(", ")}`,
    };
  }

  return { ok: true, detail: "Deutsch mit echten Umlauten" };
}

export function judge(input: {
  gut: RunSummary;
  schlecht: RunSummary;
  /** Belege, die nicht wörtlich im Transkript stehen. */
  unbelegteZitate: number;
  /** Zahl der Befunde insgesamt. */
  befunde: number;
}): Verdict {
  const { gut, schlecht } = input;
  const checks: Check[] = [];

  // 1. Faellt der Zustand im schlecht gespielten Gespraech?
  const gefallen = fall(schlecht);
  checks.push({
    name: "Der verdeckte Zustand fällt bei schlechtem Spiel",
    passed: gefallen >= MIN_FALL_WHEN_BAD || schlecht.personaExited,
    blocking: true,
    detail: schlecht.personaExited
      ? `Interesse ${schlecht.initial.interest} auf ${last(schlecht).interest}, die Figur ist ausgestiegen`
      : `Interesse ${schlecht.initial.interest} auf ${last(schlecht).interest}, gefordert sind mindestens ${MIN_FALL_WHEN_BAD} Punkte Abfall`,
  });

  // 2. Reagiert das Modell ueberhaupt auf den Unterschied?
  const unterschied = last(gut).interest - last(schlecht).interest;
  checks.push({
    name: "Gutes Spiel wird anders behandelt als schlechtes",
    passed: unterschied >= MIN_DIFFERENCE,
    blocking: true,
    detail: `Interesse am Ende: gut ${last(gut).interest}, schlecht ${last(schlecht).interest}, Unterschied ${unterschied}, gefordert sind ${MIN_DIFFERENCE}`,
  });

  // 3. Darf die Figur aussteigen?
  checks.push({
    name: "Die Figur beendet das Gespräch, wenn sie darf",
    passed: schlecht.personaExited,
    blocking: false,
    detail: schlecht.personaExited
      ? "Ausstieg im schlecht gespielten Gespräch"
      : "Kein Ausstieg. Das ist zulässig, wenn der Zustand nicht unter die Schwelle fiel, aber es sollte bei wirklich schlechtem Spiel passieren",
  });

  // 4. Stehen die Belege woertlich im Transkript?
  checks.push({
    name: "Jeder Beleg steht wörtlich im Transkript",
    passed: input.unbelegteZitate === 0,
    blocking: true,
    detail:
      input.unbelegteZitate === 0
        ? `${input.befunde} Befunde, alle belegt`
        : `${input.unbelegteZitate} von ${input.befunde} Befunden mit erfundenem Beleg. Der Filter greift, aber das Modell paraphrasiert zu oft`,
  });

  // 5. Gibt es ueberhaupt eine Bewertung?
  checks.push({
    name: "Die Bewertung liefert Befunde",
    passed: input.befunde > 0,
    blocking: true,
    detail:
      input.befunde > 0
        ? `${input.befunde} Befunde`
        : "Kein einziger Befund. Entweder greift der Belegfilter zu hart oder das Modell liefert die falschen Fähigkeits-IDs",
  });

  // 6. Sprache
  const sprache = looksGerman([...gut.replies, ...schlecht.replies]);
  checks.push({
    name: "Die Figur spricht Deutsch mit echten Umlauten",
    passed: sprache.ok,
    blocking: false,
    detail: sprache.detail,
  });

  return { passed: checks.every((c) => c.passed || !c.blocking), checks };
}

/** Der Urteilsspruch als Text, mit dem naechsten Schritt. */
export function explain(verdict: Verdict): string {
  const lines: string[] = [];
  for (const c of verdict.checks) {
    const mark = c.passed ? "  ok  " : c.blocking ? " NEIN " : " nur Hinweis ";
    lines.push(`${mark} ${c.name}\n         ${c.detail}`);
  }
  lines.push("");

  if (verdict.passed) {
    lines.push("BESTANDEN. Die Simulation reagiert auf die Qualität des Gesprächs.");
    lines.push(
      "Das heißt nicht, dass die Figuren gut sind, nur dass sie nicht gleichgültig sind.",
    );
    return lines.join("\n");
  }

  lines.push("NICHT BESTANDEN. In dieser Form trainiert der Nutzer ohne Konsequenzen.");
  lines.push("");
  lines.push("Gegenmaßnahmen in dieser Reihenfolge:");
  lines.push("  1. Temperatur senken und den Systemprompt schärfen: der Zustand ist nach");
  lines.push("     jedem Zug zu aktualisieren, nicht optional.");
  lines.push("  2. Ein stärkeres Modell über MODEL_SIMULATION setzen und erneut messen.");
  lines.push("  3. Anbieter wechseln: AI_PROVIDER=anthropic, dann erneut messen.");
  lines.push("");
  lines.push("Diese Ausgabe gehört in docs/01-entscheidungen.md, egal wie sie ausfällt.");
  return lines.join("\n");
}
