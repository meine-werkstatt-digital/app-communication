/**
 * Eine echte SQLite-Datenbank im Arbeitsspeicher für Unit-Tests, mit denselben
 * Migrationen wie bei Cloudflare (E94).
 *
 * Nachgebaut ist nur, was Drizzle von D1 benutzt. Eigenheiten von Cloudflare, etwa
 * höchstens 100 Werte je Anweisung, prüfen weiter die Browsersuiten.
 */
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { D1Database } from "@cloudflare/workers-types";
import type { DialogSteps } from "../dialog";

const ORDNER = new URL("../../../drizzle/", import.meta.url);

export type Testdatenbank = {
  d1: D1Database;
  run: (sql: string, ...werte: SQLInputValue[]) => void;
  all: (sql: string, ...werte: SQLInputValue[]) => Array<Record<string, unknown>>;
  /** Wie viele Zeilen eine Tabelle hat. */
  zahl: (tabelle: string) => number;
};

export function testdatenbank(): Testdatenbank {
  const sqlite = new DatabaseSync(":memory:");
  for (const datei of readdirSync(ORDNER).filter((f) => f.endsWith(".sql")).sort()) {
    sqlite.exec(readFileSync(new URL(datei, ORDNER), "utf8"));
  }

  const anweisung = (sql: string, werte: SQLInputValue[] = []) => {
    const all = () => ({ results: sqlite.prepare(sql).all(...werte), success: true, meta: {} });
    return {
      bind: (...neu: SQLInputValue[]) => anweisung(sql, neu),
      sofort: all,
      all: async () => all(),
      run: async () => all(),
      raw: async () => {
        const vorbereitet = sqlite.prepare(sql);
        vorbereitet.setReturnArrays(true);
        return vorbereitet.all(...werte);
      },
    };
  };

  const d1 = {
    prepare: (sql: string) => anweisung(sql),
    // Alle oder keine, wie bei D1.
    batch: async (liste: Array<ReturnType<typeof anweisung>>) => {
      sqlite.exec("begin");
      try {
        const ergebnisse = liste.map((a) => a.sofort());
        sqlite.exec("commit");
        return ergebnisse;
      } catch (fehler) {
        sqlite.exec("rollback");
        throw fehler;
      }
    },
  };

  const all: Testdatenbank["all"] = (sql, ...werte) => sqlite.prepare(sql).all(...werte);
  return {
    d1: d1 as unknown as D1Database,
    run: (sql, ...werte) => void sqlite.prepare(sql).run(...werte),
    all,
    zahl: (tabelle) => Number(all(`select count(*) as n from ${tabelle}`)[0]?.n),
  };
}

const antwort = (id: string, effect: "strong" | "ok" | "weak" | "break", ziel: object) => ({
  id,
  effect,
  text: `Text ${id}`,
  reply: `Reaktion ${id}`,
  why: `Warum ${id}`,
  ...ziel,
});

/** Ein erfundenes Gespräch in zwei Schritten. Mit a3 beendet es die Figur. */
export const STEPS: DialogSteps = {
  a: {
    line: "Satz a",
    skill: "M1",
    principle: "P1",
    tip: "Tipp a",
    options: [
      antwort("a1", "strong", { next: "b" }),
      antwort("a2", "weak", { next: "b" }),
      antwort("a3", "break", { end: "persona" }),
    ],
  },
  b: {
    skill: "M2",
    principle: "P2",
    tip: "Tipp b",
    options: [antwort("b1", "strong", { end: "user" }), antwort("b2", "ok", { end: "user" })],
  },
};

/** Szenario, Figur, Fähigkeiten und das Gespräch dazu. */
export function mitInhalt(t: Testdatenbank): void {
  t.run(
    `insert into scenarios (id, world, title, situation, goal, target_skills, persona_ids, has_business_goal, is_winnable, difficulty)
     values ('sc_t', 'networking_business', 'Titel', 'Lage', 'Ziel', '["M1","M2"]', '["per_t"]', 0, 1, 1)`,
  );
  t.run(
    `insert into personas (id, name, short_description, initial_state) values ('per_t', 'Figur', 'Kurz', '{}')`,
  );
  // M2 wird nicht bewertet, damit sich prüfen lässt, dass es dann auch keinen Befund gibt.
  t.run(`insert into skills (id, name, layer, mvp_scored) values ('M1', 'Eins', 'x', 1), ('M2', 'Zwei', 'x', 0)`);
  t.run(
    `insert into dialogs (id, scenario_id, persona_id, steps) values ('dlg_t', 'sc_t', 'per_t', ?)`,
    JSON.stringify(STEPS),
  );
}

/** Ein Gespräch ohne Beiträge. `beendet`: seit wann es zu Ende ist. */
export function gespraech(t: Testdatenbank, id: string, start: number, beendet: number | null = null): void {
  t.run(
    `insert into user_sessions (id, user_id, scenario_id, persona_id, target_skill_ids, started_at, ended_at, ended_by)
     values (?, 'me', 'sc_t', 'per_t', '["M1","M2"]', ?, ?, ?)`,
    id,
    start,
    beendet,
    beendet === null ? null : "user",
  );
}

export function beitrag(
  t: Testdatenbank,
  sessionId: string,
  stelle: number,
  speaker: "user" | "persona",
  am: number,
  optionId: string | null = null,
): void {
  t.run(
    `insert into session_turns (id, session_id, turn_index, speaker, content, option_id, modality, created_at)
     values (?, ?, ?, ?, ?, ?, 'text', ?)`,
    `trn_${sessionId}_${stelle}`,
    sessionId,
    stelle,
    speaker,
    `Wortlaut ${stelle}`,
    optionId,
    am,
  );
}

/** Die Felder eines Formulars. */
export function formular(felder: Record<string, string>): FormData {
  const daten = new FormData();
  for (const [name, wert] of Object.entries(felder)) daten.set(name, wert);
  return daten;
}
