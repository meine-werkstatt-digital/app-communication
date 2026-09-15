import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { hasApiKey, isFake, keyName } from "@/engine/providers";
import { describe, summarise } from "@/lib/calibration";
import { nextEvent, openMissions } from "@/lib/actions";
import { daysUntil, describeTiming } from "@/lib/eventprep";
import { describeProgress } from "@/lib/progress";
import { dailyPlan, nextStep, warmupForDay } from "@/lib/daily";
import { ResolveMissionForm } from "./missions/forms";

export const dynamic = "force-dynamic";

export default async function Today() {
  const database = db();

  const [missions, calibrations, sessions, progress, skills, evaluations, warmups] =
    await Promise.all([
    openMissions(),
    database.select().from(schema.missionCalibrations),
    database
      .select()
      .from(schema.userSessions)
      .orderBy(desc(schema.userSessions.startedAt)),
    database.select().from(schema.skillProgress),
    database.select().from(schema.skills),
    database.select().from(schema.evaluations),
    database.select().from(schema.warmups),
  ]);

  const event = await nextEvent();

  const now = new Date();
  const steps = dailyPlan({
    now,
    sessionStarts: sessions.map((s) => new Date(s.startedAt)),
    evaluationTimes: evaluations.map((e) => new Date(e.createdAt)),
    missionTimes: missions.map((m) => new Date(m.createdAt)),
    unresolvedCalibrations: calibrations.filter((c) => c.resolvedAt === null).length,
  });
  const open = nextStep(steps);
  const warmup = warmupForDay(warmups, now);
  const stepLink: Record<string, string> = {
    warmup: "#warmup",
    conversation: "/train",
    feedback: "/",
    mission: "/missions",
  };

  const summary = summarise(calibrations);
  const openIds = new Set(missions.map((m) => m.id));
  const dueForResolution = missions.filter((m) => {
    const cal = calibrations.find((c) => c.missionId === m.id);
    return cal && cal.resolvedAt === null;
  });

  return (
    <main>
      {isFake() && (
        <div className="notice">
          <strong>Testbetrieb.</strong> <code>AI_PROVIDER=fake</code> ist gesetzt. Die Figur
          antwortet mit festen Textbausteinen, das Feedback sagt nichts über dich aus. Für
          echtes Training auf <code>gemini</code> umstellen.
        </div>
      )}

      {!isFake() && !hasApiKey() && (
        <div className="notice">
          Kein <code>{keyName()}</code> gesetzt. Missionen, Kalibrierung und Reflexion
          funktionieren. Simulation und Feedback nicht.
        </div>
      )}

      {event && (
        <>
          <h2>Steht an</h2>
          <div className="card">
            <h3>{event.title}</h3>
            <p className="muted">{describeTiming(daysUntil(new Date(event.eventDate)))}</p>
            <a className="button" href="/event">
              Vorbereitung ansehen
            </a>
          </div>
        </>
      )}

      <h2>Heute</h2>

      <div className="card">
        <h3>15 Minuten Training</h3>
        <ul style={{ listStyle: "none", padding: 0, margin: "0 0 12px" }}>
          {steps.map((s) => (
            <li key={s.id} style={{ marginBottom: 6 }}>
              <span aria-hidden style={{ marginRight: 8 }}>
                {s.done ? "✓" : "○"}
              </span>
              <span className={s.done ? "muted" : undefined}>
                {s.title} <span className="muted">· {s.minutes} Min · {s.detail}</span>
              </span>
            </li>
          ))}
        </ul>
        {open ? (
          <a className="button" href={stepLink[open.id]}>
            Weiter: {open.title}
          </a>
        ) : (
          <p className="muted">
            Heute ist alles durch. Mehr ist nicht besser: verteiltes Üben schlägt
            Wiederholung am Stück.
          </p>
        )}
      </div>

      {warmup && (
        <div className="card" id="warmup">
          <h3>Aufwärmen: {warmup.title}</h3>
          <p>{warmup.instruction}</p>
          <p className="muted">
            {warmup.why} · {Math.round(warmup.durationSeconds / 60) || 1} Minute, laut
            gesprochen, nicht getippt.
          </p>
        </div>
      )}

      <h2>Kalibrierung</h2>
      <div className="card">
        <p>{describe(summary)}</p>
        {summary.avgPredictedRejection !== null && (
          <p className="muted">
            Du sagst im Schnitt {Math.round(summary.avgPredictedRejection)} Prozent
            Ablehnungswahrscheinlichkeit voraus. In der Forschung führten 87 Prozent der
            Gesprächsversuche mit Fremden bereits bei der ersten angesprochenen Person zu
            einem Gespräch.
          </p>
        )}
      </div>

      <h2>Offene Missionen{dueForResolution.length ? ` (${dueForResolution.length})` : ""}</h2>
      {dueForResolution.length === 0 && (
        <p className="empty">
          Keine offene Mission. <a href="/missions">Eine anlegen.</a>
        </p>
      )}
      {dueForResolution.map((m) => (
        <div className="card" key={m.id}>
          <p>
            <strong>Wenn</strong> {m.trigger} <strong>bei</strong> {m.location},{" "}
            <strong>dann</strong> {m.action}
          </p>
          <ResolveMissionForm missionId={m.id} />
        </div>
      ))}

      <h2>Fähigkeiten</h2>
      <div className="card">
        {progress.length === 0 ? (
          <p className="muted">
            Noch keine bewerteten Gespräche. Nach der ersten Auswertung steht hier, wie es
            um die einzelnen Fähigkeiten steht, und ab wann das belastbar ist.
          </p>
        ) : (
          <ul>
            {progress
              .slice()
              .sort((a, b) => (a.estimate ?? 99) - (b.estimate ?? 99))
              .map((p) => (
                <li key={p.id} className={p.confidence === "insufficient" ? "muted" : undefined}>
                  {describeProgress(
                    skills.find((s) => s.id === p.skillId)?.name ?? p.skillId,
                    { dataPoints: p.dataPoints, estimate: p.estimate, confidence: p.confidence as never },
                  )}
                </li>
              ))}
          </ul>
        )}
      </div>

      {sessions.length > 0 && (
        <>
          <h2>Letzte Gespräche</h2>
          {sessions.slice(0, 3).map((s) => (
            <div className="card" key={s.id}>
              <p className="muted">
                {new Date(s.startedAt).toLocaleString("de-DE")} ·{" "}
                {s.endedBy === "persona_exit" ? "von der Figur beendet" : s.endedBy ?? "offen"}
              </p>
              <a href={s.endedAt ? `/train/${s.id}/feedback` : `/train/${s.id}`}>
                {s.endedAt ? "Feedback ansehen" : "Fortsetzen"}
              </a>
            </div>
          ))}
        </>
      )}

      <p className="muted" style={{ marginTop: 32 }}>
        {openIds.size === 0
          ? "Keine offene Mission"
          : openIds.size === 1
            ? "Eine offene Mission"
            : `${openIds.size} offene Missionen`}
        . Die
        Zahl abgeschlossener Missionen ist die Hauptmetrik dieser App, nicht die Zahl der
        Trainingssessions.
      </p>
    </main>
  );
}
