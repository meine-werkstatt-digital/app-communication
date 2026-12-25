/**
 * Datenbank: Cloudflare D1, also SQLite (E78).
 *
 * Lokal läuft dieselbe Datenbank in Cloudflares eigener Laufzeit. Es gibt
 * bewusst keinen zweiten Weg (E17).
 *
 * D1 kennt keine offenen Transaktionen, nur `batch`: mehrere Anweisungen auf
 * einmal, alle oder keine. Was zusammengehört, gehört deshalb in einen `batch`,
 * und was nur unter einer Bedingung gelten soll, trägt sie in der Anweisung
 * selbst (src/db/bedingt.ts, E79). Eine Anweisung verträgt außerdem höchstens
 * 100 Werte. Listen von Kennungen deshalb als Unterabfrage, nie mit `inArray`.
 */
import type { D1Database } from "@cloudflare/workers-types";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

const connect = (d1: D1Database) => drizzle(d1, { schema });
export type Database = ReturnType<typeof connect>;

let last: { d1: D1Database; database: Database } | null = null;

/** Der Zeitplan läuft außerhalb einer Anfrage und gibt die Datenbank selbst mit. */
export function db(d1: D1Database = getCloudflareContext().env.DB): Database {
  if (last?.d1 !== d1) last = { d1, database: connect(d1) };
  return last.database;
}

export { schema };
