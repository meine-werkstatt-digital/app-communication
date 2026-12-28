import { and, inArray, isNull, lt, or } from "drizzle-orm";
import { db, schema, type Database } from "@/db";
import { cutoffDate } from "./retention";

/**
 * Löscht den Wortlaut aller Gespräche, deren ältester Beitrag über der Frist
 * liegt, und schließt sie. Benutzt vom täglichen Lauf und vom Knopf unter
 * /daten. Gibt die Zahl der gelöschten Beiträge zurück.
 */
export async function pruneExpired(days: number, database: Database = db()): Promise<number> {
  const cutoff = cutoffDate(days);
  const old = database
    .select({ id: schema.sessionTurns.sessionId })
    .from(schema.sessionTurns)
    .where(lt(schema.sessionTurns.createdAt, cutoff));

  // Die Beiträge zuletzt: an ihnen erkennen die Schritte davor die Gespräche.
  const [, , , removed] = await database.batch([
    // Der gemerkte Satz aus einem Replay ist ebenfalls Wortlaut.
    database
      .update(schema.userSessions)
      .set({ replayOldText: null })
      .where(or(lt(schema.userSessions.startedAt, cutoff), inArray(schema.userSessions.id, old))),
    database
      .update(schema.userSessions)
      .set({ endedAt: new Date(), endedBy: "timeout" })
      .where(and(inArray(schema.userSessions.id, old), isNull(schema.userSessions.endedAt))),
    // Auch eigene Fragen an die KI sind Wortlaut. Sie gehen mit ihrem Gespräch,
    // auch wenn sie selbst jünger sind: Ohne den Verlauf stünden sie allein da (E60).
    database
      .delete(schema.rueckfragen)
      .where(or(lt(schema.rueckfragen.createdAt, cutoff), inArray(schema.rueckfragen.sessionId, old))),
    database
      .delete(schema.sessionTurns)
      .where(inArray(schema.sessionTurns.sessionId, old))
      .returning({ id: schema.sessionTurns.id }),
  ]);
  return removed.length;
}
