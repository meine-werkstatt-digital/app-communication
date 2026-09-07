import { db, schema } from "@/db";

/**
 * Vollstaendiger Export der eigenen Daten als JSON.
 *
 * Die Wissensbasis ist nicht enthalten: sie liegt ohnehin als YAML im
 * Repository und waere im Export nur Ballast.
 */
export async function GET() {
  const database = db();

  const [sessions, turns, evaluations, missions, calibrations, reflections, progress, events] =
    await Promise.all([
      database.select().from(schema.userSessions),
      database.select().from(schema.sessionTurns),
      database.select().from(schema.evaluations),
      database.select().from(schema.missions),
      database.select().from(schema.missionCalibrations),
      database.select().from(schema.reflections),
      database.select().from(schema.skillProgress),
      database.select().from(schema.events),
    ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    hinweis:
      "Alle eigenen Daten. Die Wissensbasis ist nicht enthalten, sie liegt als YAML im Repository.",
    sessions,
    turns,
    evaluations,
    missions,
    calibrations,
    reflections,
    progress,
    events,
  };

  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="kommunikationstraining-${date}.json"`,
      "cache-control": "no-store",
    },
  });
}
