import { and, inArray, isNull, lt, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { cutoffDate } from "./retention";

/**
 * Löscht den Wortlaut aller Gespräche, deren ältester Beitrag über der Frist
 * liegt, und schließt sie. Benutzt vom täglichen Lauf und vom Knopf unter
 * /daten. Gibt die Zahl der gelöschten Beiträge zurück.
 */
export function pruneExpired(days: number): Promise<number> {
  const cutoff = cutoffDate(days);
  return db().transaction(async (tx) => {
    const old = await tx
      .selectDistinct({ id: schema.sessionTurns.sessionId })
      .from(schema.sessionTurns)
      .where(lt(schema.sessionTurns.createdAt, cutoff));
    const ids = old.map((o) => o.id);

    // Der gemerkte Satz aus einem Replay ist ebenfalls Wortlaut.
    await tx
      .update(schema.userSessions)
      .set({ replayOldText: null })
      .where(
        or(lt(schema.userSessions.startedAt, cutoff), inArray(schema.userSessions.id, ids)),
      );
    if (!ids.length) return 0;

    await tx
      .update(schema.userSessions)
      .set({ endedAt: new Date(), endedBy: "timeout" })
      .where(and(inArray(schema.userSessions.id, ids), isNull(schema.userSessions.endedAt)));
    const removed = await tx
      .delete(schema.sessionTurns)
      .where(inArray(schema.sessionTurns.sessionId, ids))
      .returning({ id: schema.sessionTurns.id });
    return removed.length;
  });
}
