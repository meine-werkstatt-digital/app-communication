import { db, schema } from "@/db";
import { DEFAULT_RETENTION_DAYS, describeRetention, expiredTurns } from "@/lib/retention";
import { DeleteAllForm, PruneForm } from "./forms";

export const dynamic = "force-dynamic";

/**
 * Eigene Daten: Export, Aufbewahrung, Loeschung.
 *
 * Diese Seite gehoert zum Kern, nicht zum Beiwerk. Die App enthaelt
 * Reflexionen ueber reale Gespraeche, Dating-Erfahrungen und geschaeftliche
 * Kontakte. Wer solche Daten sammelt, muss sie auch wieder herausgeben und
 * loeschen koennen (docs/07-architektur.md).
 */
export default async function DataPage() {
  const database = db();
  const [turns, sessions, reflections, missions] = await Promise.all([
    database.select().from(schema.sessionTurns),
    database.select().from(schema.userSessions),
    database.select().from(schema.reflections),
    database.select().from(schema.missions),
  ]);

  const expired = expiredTurns(
    turns.map((t) => ({ id: t.id, createdAt: t.createdAt })),
    DEFAULT_RETENTION_DAYS,
  );

  return (
    <main>
      <h2>Eigene Daten</h2>
      <div className="card">
        <ul>
          <li>{sessions.length} Trainingsgespräche</li>
          <li>{turns.length} gespeicherte Beiträge</li>
          <li>{reflections.length} Reflexionen über reale Gespräche</li>
          <li>{missions.length} Missionen</li>
        </ul>
        <p className="muted">
          Über reale Personen ist nur eine Rolle gespeichert, nie ein Name. Das erzwingt das
          Formular, nicht die Disziplin.
        </p>
      </div>

      <h2>Export</h2>
      <div className="card">
        <p>
          Alles als JSON, lesbar und weiterverwendbar. Die Wissensbasis ist nicht enthalten,
          sie liegt ohnehin als YAML im Repository.
        </p>
        <a className="button" href="/api/export">
          Daten herunterladen
        </a>
      </div>

      <h2>Aufbewahrung</h2>
      <div className="card">
        <p>{describeRetention(expired.length, turns.length, DEFAULT_RETENTION_DAYS)}</p>
        <p className="muted">
          Gesprächsverläufe sind der sensibelste Teil und der am schnellsten wertlose. Was
          zählt, sind Bewertungen und Kalibrierung, nicht der Wortlaut von vor drei Monaten.
        </p>
        {expired.length > 0 && <PruneForm days={DEFAULT_RETENTION_DAYS} />}
      </div>

      <h2>Alles löschen</h2>
      <div className="card">
        <p>
          Löscht Gespräche, Bewertungen, Missionen, Kalibrierungen, Reflexionen,
          Fortschritt und Veranstaltungen. Die Wissensbasis bleibt, sonst wäre die App
          danach leer statt zurückgesetzt.
        </p>
        <p className="muted">Das lässt sich nicht rückgängig machen.</p>
        <DeleteAllForm />
      </div>
    </main>
  );
}
