import { db, schema } from "@/db";
import { anfragenHeute, grenzeProTag } from "@/lib/kontingent";
import { anzahl } from "@/lib/labels";
import { describeRetention, expiredTurns, retentionDays } from "@/lib/retention";
import { describeUsage, summarize } from "@/lib/usage";
import { DeleteAllForm, PruneForm } from "./forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Eigene Daten" };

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
  const grenze = grenzeProTag();
  const verbrauch = (t: typeof schema.rueckfragen | typeof schema.evaluationJobs) =>
    database.select({ inputTokens: t.inputTokens, outputTokens: t.outputTokens }).from(t);
  const [turns, sessions, reflections, missions, rueckfragen, jobs, heute] = await Promise.all([
    // Ohne den Wortlaut: gezählt wird hier nur.
    database
      .select({
        sessionId: schema.sessionTurns.sessionId,
        speaker: schema.sessionTurns.speaker,
        createdAt: schema.sessionTurns.createdAt,
        inputTokens: schema.sessionTurns.inputTokens,
        outputTokens: schema.sessionTurns.outputTokens,
      })
      .from(schema.sessionTurns),
    database.$count(schema.userSessions),
    database.$count(schema.reflections),
    database.$count(schema.missions),
    verbrauch(schema.rueckfragen),
    verbrauch(schema.evaluationJobs),
    anfragenHeute(),
  ]);

  const frist = retentionDays();
  const expired = expiredTurns(turns, frist);

  // Rückfragen, dazu die freien Gespräche und Auswertungen von vor E89. Vorbereitete
  // Beiträge der Figur kosten nichts und melden nichts, sie zählen nicht mit.
  const usage = summarize([
    ...rueckfragen,
    ...turns.filter((t) => t.inputTokens !== null || t.outputTokens !== null),
    ...jobs,
  ]);

  return (
    <main>
      <h2>Eigene Daten</h2>
      <div className="card">
        <ul>
          <li>{anzahl(sessions, "Trainingsgespräch", "Trainingsgespräche")}</li>
          <li>{anzahl(rueckfragen.length, "Rückfrage", "Rückfragen")} an die KI</li>
          <li>{anzahl(turns.length, "gespeicherter Beitrag", "gespeicherte Beiträge")}</li>
          <li>{anzahl(reflections, "Reflexion", "Reflexionen")} über reale Gespräche</li>
          <li>{anzahl(missions, "Mission", "Missionen")}</li>
        </ul>
        <p className="muted">
          Über reale Personen gehört nur eine Rolle hierher, nie ein Name. Die Formulare
          lehnen verbreitete Namen, Telefonnummern und E-Mail-Adressen ab. Seltene Namen
          ohne Anrede erkennen sie nicht.
        </p>
      </div>

      <h2>Trainingsfiguren</h2>
      <div className="card">
        <p>
          Manche Figuren beruhen auf Annahmen. Du hast sie freigegeben. Kommt dir im Training
          eine falsch vor, notiere es hier.
        </p>
        <a className="button secondary" href="/personas">
          Figuren durchgehen
        </a>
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

      <h2>Verbrauch</h2>
      <div className="card">
        <p>{describeUsage(usage)}</p>
        {grenze !== null && (
          <p>
            Heute {heute} von höchstens {grenze} Rückfragen an die KI. Darüber ist bis zum
            nächsten Tag Schluss.
          </p>
        )}
        <p className="muted">
          Das Training selbst braucht keine KI. Verbrauch entsteht nur, wenn du eine Rückfrage
          stellst. Was er kostet, steht in der Konsole deines KI-Anbieters. Hier steht bewusst
          kein Betrag, weil Preise sich ändern.
        </p>
      </div>

      <h2>Aufbewahrung</h2>
      <div className="card">
        <p>{describeRetention(expired.length, turns.length, frist)}</p>
        <p className="muted">
          Gesprächsverläufe sind der sensibelste Teil und der am schnellsten wertlose. Was
          zählt, sind Bewertungen und Kalibrierung, nicht der Wortlaut von vor drei Monaten.
        </p>
        {expired.length > 0 && <PruneForm days={frist} />}
      </div>

      <h2>Alles löschen</h2>
      <div className="card">
        <p>
          Löscht Gespräche, Rückfragen, Bewertungen, Missionen, Kalibrierungen, Reflexionen,
          Fortschritt und Veranstaltungen, dazu Entwürfe und die Notizen zu den Figuren in
          diesem Browser. Die Wissensbasis bleibt, sonst wäre die App danach leer statt
          zurückgesetzt. Auch der Zähler der heutigen Rückfragen bleibt, damit die
          Tagesgrenze gilt.
        </p>
        <p className="muted">Das lässt sich nicht rückgängig machen.</p>
        <DeleteAllForm />
      </div>
    </main>
  );
}
