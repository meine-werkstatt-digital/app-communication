import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { nextEvent, startSession } from "@/lib/actions";
import { daysUntil, describeTiming, planEvent, type EventType } from "@/lib/eventprep";
import { CreateEventForm, DeleteEventForm } from "./forms";

export const dynamic = "force-dynamic";

/**
 * Event Preparation Mode.
 *
 * Die Auswahl ist eine Regel, kein Modellaufruf: welche Fähigkeiten vor einem
 * Unternehmertag zählen, haengt am Veranstaltungstyp. Damit funktioniert die
 * Vorbereitung auch ohne API-Key.
 */
export default async function EventPage() {
  const database = db();
  const [event, scenarios, templates, skills] = await Promise.all([
    nextEvent(),
    // Nur die Business-Welt: eine Veranstaltungsvorbereitung, die ein
    // Bargespräch vorschlägt, wäre am Anlass vorbei.
    database
      .select()
      .from(schema.scenarios)
      .where(eq(schema.scenarios.world, "networking_business"))
      .orderBy(asc(schema.scenarios.difficulty)),
    database.select().from(schema.missionTemplates),
    database.select().from(schema.skills),
  ]);

  const skillName = (id: string) => skills.find((s) => s.id === id)?.name ?? id;

  if (!event) {
    return (
      <main>
        <h2>Veranstaltung vorbereiten</h2>
        <p className="muted">
          Trage ein, was ansteht. Daraus wird ein Trainingsplan, zwei Missionen für die
          Veranstaltung selbst und eine kurze Erinnerungsliste.
        </p>
        <div className="card">
          <CreateEventForm />
        </div>
      </main>
    );
  }

  const days = daysUntil(new Date(event.eventDate));
  const plan = planEvent({
    type: event.type as EventType,
    audience: event.audience,
    scenarios: scenarios.map((s) => ({
      id: s.id,
      title: s.title,
      targetSkills: s.targetSkills,
      difficulty: s.difficulty,
      isWinnable: s.isWinnable,
    })),
    missionTemplates: templates.map((t) => ({
      id: t.id,
      level: t.level,
      title: t.title,
      skillIds: t.skillIds,
    })),
  });

  return (
    <main>
      <h2>{event.title}</h2>
      <div className="card">
        <p>
          {new Date(event.eventDate).toLocaleDateString("de-DE", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
          {" · "}
          {describeTiming(days)}
        </p>
        {event.goal && (
          <p className="muted">
            <strong>Ziel:</strong> {event.goal}
          </p>
        )}
        <p>
          {plan.focusSkills.map((id) => (
            <span className="tag" key={id}>
              {skillName(id)}
            </span>
          ))}
        </p>
        {event.audience && (
          <p className="muted">
            <strong>Teilnehmerkreis:</strong> {event.audience}
            <br />
            {plan.recognized.length > 0
              ? `Daraus berücksichtigt: ${plan.recognized.join(", ")}.`
              : "Kein bekanntes Stichwort erkannt. Die Auswahl richtet sich nach der Art der Veranstaltung."}
          </p>
        )}
        <DeleteEventForm eventId={event.id} />
      </div>

      <h2>Trainings davor</h2>
      {plan.trainings.length === 0 && <p className="empty">Keine passenden Szenarien gefunden.</p>}
      {plan.trainings.map((t, index) => {
        const full = scenarios.find((s) => s.id === t.id);
        if (!full) return null;
        return (
          <div className="card" key={t.id}>
            <h3>
              {index + 1}. {full.title}
            </h3>
            <p className="muted">{full.situation}</p>
            <p>
              <span className="tag">Stufe {full.difficulty}</span>
              {full.targetSkills.map((id) => (
                <span className="tag" key={id}>
                  {skillName(id)}
                </span>
              ))}
              {!full.isWinnable && <span className="tag warn">nicht gewinnbar</span>}
            </p>
            <form action={startSession}>
              <input type="hidden" name="scenarioId" value={full.id} />
              <button className={index === 0 ? undefined : "secondary"} type="submit">
                Starten
              </button>
            </form>
          </div>
        );
      })}

      <h2>Auf der Veranstaltung</h2>
      <p className="muted">
        Zwei Aufgaben für den Tag selbst. Lege sie unter Missionen im Wenn-Dann-Format an,
        mit Auslöser und Ort, und gib vorher deine Vorhersage ab.
      </p>
      {plan.missions.map((m) => {
        const full = templates.find((t) => t.id === m.id);
        return (
          <div className="card" key={m.id}>
            <h3>
              Level {m.level}: {m.title}
            </h3>
            {full && <p className="muted">{full.template}</p>}
            {full && (
              <p className="muted">
                <strong>Geschafft, wenn:</strong> {full.successCriterion}
              </p>
            )}
          </div>
        );
      })}
      <p>
        <a className="button" href="/missions">
          Missionen anlegen
        </a>
      </p>

      <h2>Kurz vorher</h2>
      <div className="card">
        <ul>
          {plan.reminders.map((r) => (
            <li key={r.principleId} style={{ marginBottom: 8 }}>
              {r.text} <span className="muted">({r.principleId})</span>
            </li>
          ))}
        </ul>
      </div>

      <h2>Andere Veranstaltung</h2>
      <div className="card">
        <CreateEventForm />
      </div>
    </main>
  );
}
