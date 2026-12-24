/**
 * Änderungen an einem Gespräch laufen nacheinander (E59).
 *
 * Handy und Rechner können gleichzeitig senden, auswerten oder löschen. Ohne
 * Sperre lesen beide denselben Stand und schreiben beide: doppelt gespeichert
 * und doppelt bezahlt. Die Sperre liegt auf der Zeile des Gesprächs und endet
 * mit der Transaktion.
 *
 * Innerhalb von `work` nur `tx` benutzen, nie `db()`: am Transaktions-Pooler
 * gibt es eine einzige Verbindung, ein zweiter Zugriff würde ewig warten. Aus
 * demselben Grund gehört kein Modellaufruf hinein.
 */
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

type Database = ReturnType<typeof db>;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Session = typeof schema.userSessions.$inferSelect;

/** `work` bekommt `null`, wenn es das Gespräch nicht mehr gibt. */
export function withSessionLock<T>(
  sessionId: string,
  work: (tx: Tx, session: Session | null) => Promise<T>,
): Promise<T> {
  return db().transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(schema.userSessions)
      .where(eq(schema.userSessions.id, sessionId))
      .for("update");
    return work(tx, session ?? null);
  });
}
