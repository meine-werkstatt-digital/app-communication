/**
 * Datenbankverbindung. Postgres, lokal wie in Produktion.
 *
 * Es gibt bewusst keine eingebettete Ausweichdatenbank. Ein zweiter
 * Datenbankpfad bedeutet zwei Verhalten, zwei Fehlerbilder und Tests, die
 * nicht das pruefen, was spaeter laeuft.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Client = ReturnType<typeof postgres>;

let client: Client | null = null;
let instance: ReturnType<typeof drizzle<typeof schema>> | null = null;

function connectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL fehlt. Lege eine Postgres-Datenbank in einer EU-Region an " +
        "(Neon oder Supabase, Region Frankfurt) und trage die Verbindung in .env ein. " +
        "Vorlage: .env.example",
    );
  }
  return url;
}

/** Liefert die geteilte Verbindung. Wird pro Prozess einmal aufgebaut. */
export function db() {
  if (!instance) {
    client = postgres(connectionString(), {
      max: 5,
      // "existiert bereits" beim Migrieren ist erwartet und keine Meldung wert.
      // Alles andere bleibt sichtbar.
      onnotice: (notice) => {
        if (notice.code === "42P06" || notice.code === "42P07") return;
        console.warn(`[postgres] ${notice.severity}: ${notice.message}`);
      },
    });
    instance = drizzle(client, { schema });
  }
  return instance;
}

/** Schliesst die Verbindung. In Skripten aufrufen, damit der Prozess endet. */
export async function closeDb(): Promise<void> {
  if (!client) return;
  const open = client;
  client = null;
  instance = null;
  await open.end();
}

export { schema };
