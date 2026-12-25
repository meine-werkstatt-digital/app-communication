/**
 * Prüfen und Schreiben in einer Anweisung (E79).
 *
 * Handy und Rechner können gleichzeitig senden, auswerten oder löschen. Erst
 * lesen und dann schreiben ließe eine Lücke dazwischen. Hier steht die
 * Bedingung in der Anweisung, und die Datenbank führt Anweisungen nacheinander
 * aus: Gilt die Bedingung nicht mehr, wird nichts geschrieben.
 */
import { getTableColumns, sql, type SQL } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";

/** Eine Zeile zum Einfügen, aber nur, wenn die Bedingung gilt: `insert(t).select(zeileWenn(...))`. */
export function zeileWenn<T extends SQLiteTable>(
  table: T,
  values: T["$inferInsert"],
  condition: SQL,
): SQL {
  const given = values as Record<string, unknown>;
  const row = Object.entries(getTableColumns(table)).map(([key, column]) => {
    const value = given[key] ?? column.defaultFn?.() ?? column.default ?? null;
    return value === null ? sql`null` : sql`${sql.param(value, column)}`;
  });
  return sql`select ${sql.join(row, sql`, `)} where ${condition}`;
}
