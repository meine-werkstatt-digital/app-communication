import { asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { USER } from "@/lib/access-control";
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
  const [sessions, missions, reflections, progress, events] = await Promise.all([
    database.select().from(schema.userSessions).where(eq(schema.userSessions.userId, USER)),
    database.select().from(schema.missions).where(eq(schema.missions.userId, USER)),
    database.select().from(schema.reflections).where(eq(schema.reflections.userId, USER)),
    database.select().from(schema.skillProgress),
    database.select().from(schema.events).where(eq(schema.events.userId, USER)),
  ]);

  const sessionIds = sessions.map((s) => s.id);
  const missionIds = missions.map((m) => m.id);

  const [turns, evaluations, calibrations, evaluationJobs] = await Promise.all([
    sessionIds.length
      ? database
          .select()
          .from(schema.sessionTurns)
          .where(inArray(schema.sessionTurns.sessionId, sessionIds))
          .orderBy(asc(schema.sessionTurns.sessionId), asc(schema.sessionTurns.turnIndex))
      : Promise.resolve([]),
    sessionIds.length
      ? database
          .select()
          .from(schema.evaluations)
          .where(inArray(schema.evaluations.sessionId, sessionIds))
      : Promise.resolve([]),
    missionIds.length
      ? database
          .select()
          .from(schema.missionCalibrations)
          .where(inArray(schema.missionCalibrations.missionId, missionIds))
      : Promise.resolve([]),
    sessionIds.length
      ? database
          .select()
          .from(schema.evaluationJobs)
          .where(inArray(schema.evaluationJobs.sessionId, sessionIds))
      : Promise.resolve([]),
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
    progress,
    events,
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
