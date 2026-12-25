import { asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { hasApiKey, isFake, keyName } from "@/engine/providers";
import { describe, describeRejection, isApproach, summarise } from "@/lib/calibration";
import { upcomingEvents } from "@/lib/actions";
import { daysUntil, describeTiming } from "@/lib/eventprep";
import { endedByLabel, minutesLabel } from "@/lib/labels";
import { describeBasis, describeProgress, progressFromEvaluations } from "@/lib/progress";
import { dailyPlan, nextStep, warmupForDay } from "@/lib/daily";
import { practised, strongestGrowth, todaysLever } from "@/lib/radar";
import { datum, datumUhrzeit } from "@/lib/zeit";
import { MIN_USER_TURNS } from "@/lib/evaluation-job";
import { ResolveMissionForm } from "./missions/forms";
import { Missionssatz } from "./missions/satz";
import { Radar } from "./radar";

export const dynamic = "force-dynamic";

export default async function Today() {
  const database = db();

  const [
    allMissions,
    calibrations,
    sessions,
    skills,
    evaluations,
    warmups,
    scenarios,
    turns,
    jobs,
  ] = await Promise.all([
    database.select().from(schema.missions).orderBy(desc(schema.missions.createdAt)),
    database.select().from(schema.missionCalibrations),
    database
      .select()
      .from(schema.userSessions)
      .orderBy(desc(schema.userSessions.startedAt)),
    database.select().from(schema.skills),
    database.select().from(schema.evaluations),
    database.select().from(schema.warmups).orderBy(asc(schema.warmups.id)),
    database
      .select()
      .from(schema.scenarios)
      .orderBy(asc(schema.scenarios.difficulty), asc(schema.scenarios.id)),
    // Nur die eigenen Beiträge und nur diese Spalten. Der ganze Wortlaut samt
    // Figurenzustand wären nach drei Monaten bei jedem Aufruf mehrere Megabyte.
    database
      .select({
        sessionId: schema.sessionTurns.sessionId,
        turnIndex: schema.sessionTurns.turnIndex,
        speaker: schema.sessionTurns.speaker,
        content: schema.sessionTurns.content,
      })
      .from(schema.sessionTurns)
      .where(eq(schema.sessionTurns.speaker, "user")),
    database.select().from(schema.evaluationJobs),
  ]);

  const missions = allMissions.filter((m) => m.status === "open");
  const [event] = await upcomingEvents();
  const progress = progressFromEvaluations(evaluations);
  const spoken = new Set(turns.map((t) => t.sessionId));
  // Nur geöffnet ist nicht geübt: ohne eigenen Beitrag zählt ein Gespräch nirgends.
  const talks = practised(sessions, spoken);
  const evaluated = new Set([
    ...evaluations.map((e) => e.sessionId),
    ...jobs.filter((j) => j.status === "done").map((j) => j.sessionId),
  ]);
  // Unter der Mindestzahl an Beiträgen gäbe es dort nichts auszuwerten.
  const ownTurns = (id: string) =>
    turns.filter((t) => t.sessionId === id).length;
  const toEvaluate = talks.find((s) => !evaluated.has(s.id) && ownTurns(s.id) >= MIN_USER_TURNS);

  const now = new Date();
  const steps = dailyPlan({
    now,
    sessionStarts: talks.map((s) => new Date(s.startedAt)),
    evaluationTimes: evaluations.map((e) => new Date(e.createdAt)),
    finishedJobTimes: jobs.flatMap((j) =>
      j.status === "done" && j.finishedAt ? [new Date(j.finishedAt)] : [],
    ),
    missionTimes: allMissions.map((m) => new Date(m.createdAt)),
    unresolvedCalibrations: calibrations.filter((c) => c.resolvedAt === null).length,
  });
  const open = nextStep(steps);
  const warmup = warmupForDay(warmups, now);
  const stepLink: Record<string, string> = {
    warmup: "#warmup",
    conversation: "/train",
    feedback: toEvaluate ? `/train/${toEvaluate.id}/feedback` : "/train",
    mission: "/missions",
  };

  const lever = todaysLever({
    scenarios,
    progress,
    openMissionSkillIds: missions.flatMap((m) => m.skillIds ?? []),
    sessions: talks,
    turns,
    evaluatedSessionIds: evaluated,
    minUserTurns: MIN_USER_TURNS,
  });
  const growth = strongestGrowth(evaluations);
  const grownIn =
    growth.state === "grown"
      ? (sessions.find((s) => s.id === growth.sessionId)?.scenarioId ?? null)
      : null;

  const summary = summarise(
    calibrations.map((c) => ({
      ...c,
      approach: isApproach(allMissions.find((m) => m.id === c.missionId)?.skillIds ?? []),
    })),
  );
  const rejection = describeRejection(summary);
  const openIds = new Set(missions.map((m) => m.id));
  const dueForResolution = missions.filter((m) => {
    const cal = calibrations.find((c) => c.missionId === m.id);
    return cal && cal.resolvedAt === null;
  });

  // Schwächste zuerst. Der Wert selbst steht nur eingeklappt (E14).
  const standings = progress
    .slice()
    .sort((a, b) => (a.estimate ?? 99) - (b.estimate ?? 99))
    .map((p) => {
      const name = skills.find((s) => s.id === p.skillId)?.name ?? p.skillId;
      const stand = {
        dataPoints: p.dataPoints,
        estimate: p.estimate,
        confidence: p.confidence,
      };
      const shown = p.confidence !== "insufficient" && p.estimate !== null;
      return {
        id: p.skillId,
        basis: describeBasis(name, stand),
        value: shown ? describeProgress(name, stand) : null,
      };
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
          <p>
            Kein <code>{keyName()}</code> gesetzt. Missionen, Kalibrierung und Reflexion
            funktionieren. Simulation und Feedback nicht.
          </p>
          <p style={{ margin: 0 }}>
            Im Projektordner nachholen: <code>npx wrangler secret put {keyName()}</code>. Auf dem
            eigenen Rechner steht der Key in <code>.dev.vars</code>.
          </p>
        </div>
      )}

      <Radar
        firstTime={talks.length === 0}
        lever={lever}
        growth={growth}
        scenarioTitle={(id) => scenarios.find((s) => s.id === id)?.title ?? id}
        skillName={(id) => skills.find((s) => s.id === id)?.name ?? id}
        sessionScenarioId={grownIn}
      />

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
            {warmup.why} · {minutesLabel(warmup.durationSeconds)}, laut
            gesprochen, nicht getippt.
          </p>
        </div>
      )}

      <h2>Kalibrierung</h2>
      <div className="card">
        <p>{describe(summary)}</p>
        {rejection && <p className="muted">{rejection}</p>}
      </div>

      <h2>Offene Missionen{dueForResolution.length ? ` (${dueForResolution.length})` : ""}</h2>
      {dueForResolution.length === 0 && (
        <p className="empty">
          Keine offene Mission. <a href="/missions">Eine anlegen.</a>
        </p>
      )}
      {dueForResolution.map((m) => (
        <div className="card" key={m.id}>
          <Missionssatz
            trigger={m.trigger}
            location={m.location}
            action={m.action}
            createdAt={m.createdAt}
          />
          <ResolveMissionForm
            missionId={m.id}
            predictedFear={calibrations.find((c) => c.missionId === m.id)?.predictedFear ?? null}
          />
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
          <>
            <ul>
              {standings.map((p) => (
                <li key={p.id} className={p.value === null ? "muted" : undefined}>
                  {p.basis}
                </li>
              ))}
            </ul>
            {standings.some((p) => p.value !== null) && (
              <details className="basis">
                <summary>Zahlenwerte anzeigen</summary>
                <ul className="muted">
                  {standings.map((p) => p.value && <li key={p.id}>{p.value}</li>)}
                </ul>
              </details>
            )}
          </>
        )}
      </div>

      {talks.length > 0 && (
        <>
          <h2>Letzte Gespräche</h2>
          {talks.slice(0, 3).map((s) => (
            <div className="card" key={s.id}>
              <h3>{scenarios.find((c) => c.id === s.scenarioId)?.title ?? s.scenarioId}</h3>
              <p className="muted">
                {datumUhrzeit(s.startedAt)} · {endedByLabel(s.endedBy)}
              </p>
              <a className="tap" href={s.endedAt ? `/train/${s.id}/feedback` : `/train/${s.id}`}>
                {s.endedAt ? "Feedback ansehen" : "Fortsetzen"}
              </a>
            </div>
          ))}
          {talks.length > 3 && (
            <details className="card basis">
              <summary>Ältere Gespräche ({talks.length - 3})</summary>
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {talks.slice(3).map((s) => (
                  <li key={s.id}>
                    <a className="tap" href={s.endedAt ? `/train/${s.id}/feedback` : `/train/${s.id}`}>
                      {scenarios.find((c) => c.id === s.scenarioId)?.title ?? s.scenarioId},{" "}
                      {datum(s.startedAt)}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          )}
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
