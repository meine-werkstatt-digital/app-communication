import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { startSession } from "@/lib/actions";
import { upcomingEvents } from "@/lib/lesen";
import { daysUntil, describeTiming, planEvent } from "@/lib/eventprep";
import { datum } from "@/lib/zeit";
import { CreateEventForm, DeleteEventForm } from "./forms";
import { StartKnopf } from "../start-knopf";

export const dynamic = "force-dynamic";
export const metadata = { title: "Veranstaltung" };

/**
 * Event Preparation Mode.
 *
 * Die Auswahl ist eine Regel, kein Modellaufruf: welche Fähigkeiten vor einem
 * Unternehmertag zählen, haengt am Veranstaltungstyp. Damit funktioniert die
 * Vorbereitung auch ohne API-Key.
 */
export default async function EventPage() {
  const database = db();
  const [[event, ...later], scenarios, templates, skills] = await Promise.all([
    upcomingEvents(),
    // Nur die Business-Welt: eine Veranstaltungsvorbereitung, die ein
    // Bargespräch vorschlägt, wäre am Anlass vorbei.
    database
      .select()
      .from(schema.scenarios)
      .where(eq(schema.scenarios.world, "networking_business"))
      .orderBy(asc(schema.scenarios.difficulty), asc(schema.scenarios.id)),
    database.select().from(schema.missionTemplates).orderBy(asc(schema.missionTemplates.id)),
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
    type: event.type,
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
          {datum(event.eventDate, {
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
        <DeleteEventForm eventId={event.id} title={event.title} />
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
              <StartKnopf
                className={index === 0 ? undefined : "secondary"}
                label={`Starten: ${full.title}`}
              >
                Starten
              </StartKnopf>
            </form>
          </div>
        );
      })}

      <h2>Auf der Veranstaltung</h2>
      <p className="muted">
        Zwei Aufgaben für den Tag selbst. Vorlage und Ort werden übernommen, Auslöser,
        Handlung und Vorhersage kommen von dir.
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
            <a
              className="button secondary"
              href={`/missions?${new URLSearchParams({ vorlage: m.id, ort: event.title })}`}
              aria-label={`Diese Mission anlegen: ${m.title}`}
            >
              Diese Mission anlegen
            </a>
          </div>
        );
      })}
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

      {later.length > 0 && (
        <>
          <h2>Danach</h2>
          <p className="muted">
            Die Vorbereitung oben gilt immer der nächsten Veranstaltung.
          </p>
          {later.map((e) => (
            <div className="card" key={e.id}>
              <h3>{e.title}</h3>
              <p className="muted">{datum(e.eventDate, { day: "numeric", month: "long", year: "numeric" })}</p>
              <DeleteEventForm eventId={e.id} title={e.title} />
            </div>
          ))}
        </>
      )}

      <h2>Andere Veranstaltung</h2>
      <div className="card">
        <CreateEventForm />
      </div>
    </main>
  );
}
