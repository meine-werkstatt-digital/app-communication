/**
 * Eigentuemerschaft an Datensaetzen.
 *
 * Diese App hat einen Nutzer. Trotzdem hat bisher jeder Schreibzugriff nur die
 * ID geprueft, nie den Eigentuemer. Das war der letzte offene Punkt aus der
 * Uebergabe (E41).
 *
 * Warum das auch bei einem Nutzer zaehlt:
 *
 *   1. Der Zugangscode ist ein Riegel, keine Anmeldung. Wer ihn hat, ist "der
 *      Nutzer". Aber eine geratene oder geteilte Session-ID darf trotzdem nicht
 *      reichen, um fremde Daten zu aendern.
 *   2. Die Pruefung jetzt einzubauen kostet ein paar Zeilen. Sie spaeter
 *      nachzuruesten heisst, jede Abfrage der App noch einmal anzufassen.
 *
 * Bewusst nicht gebaut: Rollen, Rechte, Mandanten. Ein Konstante, eine Funktion.
 */
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Der eine Nutzer.
 *
 * Wenn hier jemals mehr als ein Wert steht, muss dieser Wert aus der Sitzung
 * kommen, nicht aus einer Konstante. Bis dahin ist er die eine Stelle, an der
 * "wem gehoert das" beantwortet wird.
 */
export const USER = "me";

/** Gehoert diese Trainingssession dem Nutzer? */
export async function ownsSession(sessionId: string): Promise<boolean> {
  if (!sessionId) return false;
  const row = await db().query.userSessions.findFirst({
    where: and(eq(schema.userSessions.id, sessionId), eq(schema.userSessions.userId, USER)),
  });
  return Boolean(row);
}

/**
 * Wirft, wenn der Datensatz nicht dem Nutzer gehoert oder nicht existiert.
 *
 * Beides mit derselben Meldung, absichtlich: ob eine ID existiert, ist selbst
 * eine Auskunft. Die Server Actions rufen das vor jedem Schreibzugriff auf.
 */
export async function assertOwnSession(sessionId: string): Promise<void> {
  if (!(await ownsSession(sessionId))) throw new Error("Session unbekannt.");
}

/** Wie `assertOwnSession`, aber fuer jede Tabelle mit `id` und `userId`. */
export async function assertOwnRow(
  table: typeof schema.missions | typeof schema.reflections | typeof schema.events,
  rowId: string,
  label: string,
): Promise<void> {
  if (!rowId) throw new Error(`${label} unbekannt.`);
  const rows = await db()
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.id, rowId), eq(table.userId, USER)))
    .limit(1);
  if (rows.length === 0) throw new Error(`${label} unbekannt.`);
}

/**
 * Gehoert die Mission zu dieser Kalibrierung? Kalibrierungen tragen keine
 * userId, sie haengen an der Mission. Deshalb wird die Mission geprueft.
 */
export async function assertOwnMission(missionId: string): Promise<void> {
  await assertOwnRow(schema.missions, missionId, "Mission");
}
