import { db, schema } from "@/db";
import { anfragenHeute, grenzeProTag } from "@/lib/kontingent";
import { anzahl } from "@/lib/labels";
import { describeRetention, expiredTurns, retentionDays } from "@/lib/retention";
import { describeUsage, perSession, summarize } from "@/lib/usage";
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
  const grenze = grenzeProTag();
  const [turns, sessions, reflections, missions, jobs, heute] = await Promise.all([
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
    database.select().from(schema.evaluationJobs),
    anfragenHeute(),
  ]);

  const frist = retentionDays();
  const expired = expiredTurns(turns, frist);

  // Verbrauch aus beiden Modellwegen: Gespraechszuege und Bewertungen.
  const calls = [...turns.filter((t) => t.speaker === "persona"), ...jobs];
  const usage = summarize(calls);
  // Nur geöffnete Gespräche und solche mit gelöschtem Wortlaut haben keinen
  // Verbrauch. Mitgezählt drückten sie den Schnitt.
  const measured = new Set(calls.filter((c) => c.inputTokens !== null).map((c) => c.sessionId)).size;

  return (
    <main>
      <h2>Eigene Daten</h2>
      <div className="card">
        <ul>
          <li>{anzahl(sessions, "Trainingsgespräch", "Trainingsgespräche")}</li>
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
        {perSession(usage, measured) && (
          <p>{perSession(usage, measured)}</p>
        )}
        {grenze !== null && (
          <p>
            Heute {heute} von höchstens {grenze} Anfragen an die KI. Darüber ist bis zum nächsten Tag
            Schluss, damit keine Kosten unbemerkt auflaufen.
          </p>
        )}
        <p className="muted">
          Bewusst ohne Eurobetrag. Preise ändern sich häufiger als diese App, und eine
          veraltete Zahl hier wäre schlechter als keine, weil sie geglaubt würde. Die
          Abrechnung steht in der Konsole deines AI-Anbieters. Zu beachten: bei jedem Zug
          geht der ganze bisherige Verlauf mit, ein langes Gespräch kostet deshalb
          überproportional mehr als ein kurzes.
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
