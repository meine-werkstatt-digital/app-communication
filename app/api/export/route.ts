import { asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { USER } from "@/lib/access-control";
import { progressFromEvaluations } from "@/lib/progress";
import { tag } from "@/lib/zeit";

/**
 * Vollstaendiger Export der eigenen Daten als JSON.
 *
 * Ausdruecklich dynamisch: eine zwischengespeicherte Antwort waere ein
 * eingefrorener Stand persoenlicher Daten.
 *
 * Die Wissensbasis ist nicht enthalten: sie liegt ohnehin als YAML im
 * Repository und waere im Export nur Ballast.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const database = db();

  // Nur die eigenen Zeilen. Bei einem Nutzer ist das dasselbe Ergebnis wie
  // vorher, aber der Export soll nicht die Stelle sein, an der die Trennung
  // fehlt, wenn es je einen zweiten Nutzer gibt (E41).
  // Unterabfragen statt Listen von Kennungen: D1 verträgt höchstens 100 Werte.
  const eigeneGespraeche = database
    .select({ id: schema.userSessions.id })
    .from(schema.userSessions)
    .where(eq(schema.userSessions.userId, USER));
  const eigeneMissionen = database
    .select({ id: schema.missions.id })
    .from(schema.missions)
    .where(eq(schema.missions.userId, USER));

  // Als batch, damit alles denselben Stand zeigt.
  const [sessions, turns, evaluations, evaluationJobs, missions, calibrations, reflections, events, rueckfragen, kiAnfragen] =
    await database.batch([
      database.select().from(schema.userSessions).where(eq(schema.userSessions.userId, USER)),
      database
        .select()
        .from(schema.sessionTurns)
        .where(inArray(schema.sessionTurns.sessionId, eigeneGespraeche))
        .orderBy(asc(schema.sessionTurns.sessionId), asc(schema.sessionTurns.turnIndex)),
      database
        .select()
        .from(schema.evaluations)
        .where(inArray(schema.evaluations.sessionId, eigeneGespraeche)),
      database
        .select()
        .from(schema.evaluationJobs)
        .where(inArray(schema.evaluationJobs.sessionId, eigeneGespraeche)),
      database.select().from(schema.missions).where(eq(schema.missions.userId, USER)),
      database
        .select()
        .from(schema.missionCalibrations)
        .where(inArray(schema.missionCalibrations.missionId, eigeneMissionen)),
      database.select().from(schema.reflections).where(eq(schema.reflections.userId, USER)),
      database.select().from(schema.events).where(eq(schema.events.userId, USER)),
      database
        .select()
        .from(schema.rueckfragen)
        .where(inArray(schema.rueckfragen.sessionId, eigeneGespraeche)),
      database.select().from(schema.kiAnfragen),
    ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    hinweis:
      "Alle eigenen Daten. Die Wissensbasis ist nicht enthalten, sie liegt als YAML im Repository.",
    sessions,
    turns,
    evaluations,
    evaluationJobs,
    missions,
    calibrations,
    reflections,
    progress: progressFromEvaluations(evaluations),
    events,
    rueckfragen,
    kiAnfragen,
  };

  const date = tag(new Date());
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="kommunikationstraining-${date}.json"`,
      "cache-control": "no-store",
    },
  });
}
