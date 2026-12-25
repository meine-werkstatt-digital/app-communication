/**
 * Direkter Zugriff auf die lokale D1-Datenbank, an der App vorbei. Für Lagen,
 * die sich über die Oberfläche nicht herstellen lassen: alte Einträge, Störungen.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const DIR = join(
  process.env.E2E_STATE ?? ".wrangler/state",
  "v3/d1/miniflare-D1DatabaseObject",
);

export function datenbank() {
  for (const datei of readdirSync(DIR)) {
    if (!/^[0-9a-f]{64}\.sqlite$/.test(datei)) continue;
    const verbindung = new DatabaseSync(join(DIR, datei));
    verbindung.exec("pragma busy_timeout = 5000");
    if (verbindung.prepare("select 1 from sqlite_master where name = 'user_sessions'").get()) {
      return {
        run: (sql, ...werte) => verbindung.prepare(sql).run(...werte),
        all: (sql, ...werte) => verbindung.prepare(sql).all(...werte),
        close: () => verbindung.close(),
      };
    }
    verbindung.close();
  }
  throw new Error(`Keine lokale Datenbank unter ${DIR}. Einmal npm run seed ausführen.`);
}
