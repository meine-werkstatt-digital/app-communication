/**
 * Ein vorbereitetes Gespräch laden und speichern (E89).
 *
 * Der Browser reagiert sofort und schickt danach jedes Mal den ganzen Weg. Fehlt
 * dem Server etwas, etwa nach einem Funkloch, holt er es damit nach. Kommt
 * derselbe Weg zweimal, ändert der zweite nichts.
 */
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { zeileWenn } from "@/db/bedingt";
import {
  auswertung,
  beendetVon,
  istAltesGespraech,
  istAnfangVon,
  passtZu,
  verlauf,
  wegAus,
  zuege,
} from "@/engine/dialog";
import { USER } from "./access-control";
import { id as newId } from "./id";

/** Alles, was zu einem Gespräch gehört, in einem Zug gelesen. Null: gibt es nicht. */
export async function ladeGespraech(sessionId: string) {
  const database = db();
  const session = and(eq(schema.userSessions.id, sessionId), eq(schema.userSessions.userId, USER));
  const [sessions, turns, dialogs, evaluations, scenarios, personas] = await database.batch([
    database.select().from(schema.userSessions).where(session),
    database
      .select()
      .from(schema.sessionTurns)
      .where(eq(schema.sessionTurns.sessionId, sessionId))
      .orderBy(asc(schema.sessionTurns.turnIndex)),
    database
      .select({ steps: schema.dialogs.steps })
      .from(schema.dialogs)
      .innerJoin(
        schema.userSessions,
        and(
          eq(schema.dialogs.scenarioId, schema.userSessions.scenarioId),
          eq(schema.dialogs.personaId, schema.userSessions.personaId),
        ),
      )
      .where(session),
    database.select().from(schema.evaluations).where(eq(schema.evaluations.sessionId, sessionId)),
    database
      .select({ scenario: schema.scenarios })
      .from(schema.scenarios)
      .innerJoin(schema.userSessions, eq(schema.scenarios.id, schema.userSessions.scenarioId))
      .where(session),
    database
      .select({ persona: schema.personas })
      .from(schema.personas)
      .innerJoin(schema.userSessions, eq(schema.personas.id, schema.userSessions.personaId))
      .where(session),
  ]);
  if (!sessions[0] || !scenarios[0]) return null;

  const steps = dialogs[0]?.steps ?? null;
  const alt = istAltesGespraech(turns);
  return {
    session: sessions[0],
    scenario: scenarios[0].scenario,
    persona: personas[0]?.persona ?? null,
    turns,
    evaluations,
    alt,
    /** Der Dialog, wenn sich dieses Gespräch damit fortsetzen oder neu spielen lässt. */
    steps: steps && !alt && passtZu(steps, turns) ? steps : null,
  };
}

export type SpeicherErgebnis = { ok: true } | { ok: false; status: number; error: string };

const WEITER = "Das Gespräch ist auf dem Server schon weiter.";

export async function speichereWeg(sessionId: string, weg: string[]): Promise<SpeicherErgebnis> {
  const database = db();
  // Kommt zwischen Lesen und Schreiben ein zweites Gerät dazwischen, schreibt die
  // Anweisung nichts. Dann noch einmal lesen und neu entscheiden (E79).
  for (let versuch = 0; versuch < 3; versuch++) {
    const gespraech = await ladeGespraech(sessionId);
    if (!gespraech) return { ok: false, status: 404, error: "Dieses Gespräch gibt es nicht mehr." };
    const { session, steps, turns } = gespraech;
    if (!steps) {
      return {
        ok: false,
        status: 409,
        error: "Dieses Gespräch lässt sich nicht mehr fortsetzen. Starte es neu.",
      };
    }
    if (!zuege(steps, weg)) {
      return { ok: false, status: 400, error: "Diese Antwort gibt es in dem Gespräch nicht." };
    }

    const gespeichert = wegAus(turns);
    if (istAnfangVon(weg, gespeichert)) return { ok: true };
    if (!istAnfangVon(gespeichert, weg) || session.endedAt) {
      return { ok: false, status: 412, error: WEITER };
    }

    const jetzt = new Date();
    const neu = verlauf(steps, weg)
      .slice(turns.length)
      .map((beitrag, i) => ({
        id: newId("trn"),
        sessionId,
        turnIndex: turns.length + i,
        speaker: beitrag.speaker,
        content: beitrag.content,
        optionId: beitrag.optionId ?? null,
        createdAt: jetzt,
      }));
    const [erste, ...weitere] = neu;
    // Ein längerer Weg bringt immer neue Beiträge mit. Fehlen sie, passt der
    // gespeicherte Stand nicht zum Dialog, und geschrieben wird nichts.
    if (!erste) return { ok: false, status: 412, error: WEITER };

    // Der erste Beitrag prüft, dass seit dem Lesen nichts dazukam oder wegfiel.
    // Alles andere hängt an ihm: alles oder nichts.
    const unveraendert = sql`(select count(*) from ${schema.sessionTurns}
        where ${schema.sessionTurns.sessionId} = ${sessionId}) = ${turns.length}
      and exists (select 1 from ${schema.userSessions}
        where ${schema.userSessions.id} = ${sessionId} and ${schema.userSessions.endedAt} is null)`;
    const angenommen = sql`exists (select 1 from ${schema.sessionTurns}
      where ${schema.sessionTurns.id} = ${erste.id})`;

    const ende = beendetVon(steps, weg);
    const befunde = ende ? auswertung(steps, weg, await bewerteteFaehigkeiten(), turns) : [];

    const [erster] = await database.batch([
      database
        .insert(schema.sessionTurns)
        .select(zeileWenn(schema.sessionTurns, erste, unveraendert))
        .returning({ id: schema.sessionTurns.id }),
      ...weitere
        .map((zeile) =>
          database
            .insert(schema.sessionTurns)
            .select(zeileWenn(schema.sessionTurns, zeile, angenommen)),
        ),
      ...befunde.map((befund) =>
        database.insert(schema.evaluations).select(
          zeileWenn(
            schema.evaluations,
            {
              ...befund,
              id: newId("evl"),
              sessionId,
              source: "kuratiert",
              // Ein einzelnes Gespräch belegt wenig, auch wenn die Regel fest ist.
              confidence: "low",
              createdAt: jetzt,
            },
            angenommen,
          ),
        ),
      ),
      ...(ende
        ? [
            database
              .update(schema.userSessions)
              .set({ endedAt: jetzt, endedBy: ende === "persona" ? "persona_exit" : "user" })
              .where(
                and(
                  eq(schema.userSessions.id, sessionId),
                  isNull(schema.userSessions.endedAt),
                  angenommen,
                ),
              ),
          ]
        : []),
    ]);
    if (erster.length) return { ok: true };
  }
  return { ok: false, status: 412, error: WEITER };
}

async function bewerteteFaehigkeiten(): Promise<Set<string>> {
  const rows = await db()
    .select({ id: schema.skills.id })
    .from(schema.skills)
    .where(eq(schema.skills.mvpScored, true));
  return new Set(rows.map((r) => r.id));
}

/** Die Figur, mit der dieses Szenario am seltensten gespielt wurde. Null: Es hat keine. */
export function naechsteFigur(
  personaIds: string[],
  bisher: string[],
  zufall = Math.random,
): string | null {
  const oft = (id: string) => bisher.filter((p) => p === id).length;
  const wenigste = Math.min(...personaIds.map(oft));
  const auswahl = personaIds.filter((id) => oft(id) === wenigste);
  return auswahl[Math.floor(zufall() * auswahl.length)] ?? null;
}
