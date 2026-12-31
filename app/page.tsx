import { asc, desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { istAltesGespraech } from "@/engine/dialog";
import { isFake } from "@/engine/providers";
import { describe, describeRejection, isApproach, summarise } from "@/lib/calibration";
import { daysUntil, describeTiming } from "@/lib/eventprep";
import { endedByLabel, minutesLabel } from "@/lib/labels";
import { bewertungswerte, eigeneBeitraegeOffen, upcomingEvents } from "@/lib/lesen";
import { describeBasis, describeProgress, progressFromEvaluations } from "@/lib/progress";
import { dailyPlan, nextStep, warmupForDay } from "@/lib/daily";
import { practised, strongestGrowth, todaysLever } from "@/lib/radar";
import { datum, datumUhrzeit } from "@/lib/zeit";
import { ResolveMissionForm } from "./missions/forms";
import { Missionssatz } from "./missions/satz";
import { Radar } from "./radar";

export const dynamic = "force-dynamic";

/** So viele offene Missionen stehen da, die übrigen sind eingeklappt. Alle zeigt /missions. */
const OFFENE = 3;
// Die Vorlage aus dem Layout gilt erst für Unterseiten, deshalb hier ausgeschrieben.
export const metadata = { title: { absolute: "Heute · Kommunikationstraining" } };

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
    [event],
  ] = await Promise.all([
    database.select().from(schema.missions).orderBy(desc(schema.missions.createdAt)),
    database.select().from(schema.missionCalibrations),
    database
      .select()
      .from(schema.userSessions)
      .orderBy(desc(schema.userSessions.startedAt)),
    database.select().from(schema.skills),
    bewertungswerte(),
    database.select().from(schema.warmups).orderBy(asc(schema.warmups.id)),
    database
      .select()
      .from(schema.scenarios)
      .orderBy(asc(schema.scenarios.difficulty), asc(schema.scenarios.id)),
    eigeneBeitraegeOffen(),
    // Mit den anderen zusammen, nicht danach: Sonst wartet die Startseite bei
    // jedem Aufruf einen Weg zur Datenbank länger.
    upcomingEvents(),
  ]);

  const missions = allMissions.filter((m) => m.status === "open");
  const progress = progressFromEvaluations(evaluations);
  const spoken = new Set(turns.map((t) => t.sessionId));
  // Nur geöffnet ist nicht geübt: ohne eigenen Beitrag zählt ein Gespräch nirgends.
  const talks = practised(sessions, spoken);
  const latest = talks[0];
  const pageOf = (s: (typeof talks)[number]) => `/train/${s.id}${s.endedAt ? "/feedback" : ""}`;
  // Freie Gespräche mit der KI von vor E89 lassen sich nur noch nachlesen.
  const linkText = (s: (typeof talks)[number]) =>
    s.endedAt
      ? "Feedback ansehen"
      : istAltesGespraech(turns.filter((t) => t.sessionId === s.id))
        ? "Ansehen"
        : "Fortsetzen";

  const now = new Date();
  const steps = dailyPlan({
    now,
    // Abgelaufener Wortlaut beendet ein Gespräch auch, ist aber keine Übung.
    talks: talks.map((s) => ({
      startedAt: s.startedAt,
      endedAt: s.endedBy === "timeout" ? null : s.endedAt,
    })),
    evaluationTimes: evaluations.map((e) => e.createdAt),
    missionTimes: allMissions.map((m) => m.createdAt),
    unresolvedCalibrations: calibrations.filter((c) => c.resolvedAt === null).length,
  });
  const open = nextStep(steps);
  const warmup = warmupForDay(warmups, now);
  // Abgebrochen: Feedback gibt es erst am Ende, also heißt der Knopf wie das, was er tut.
  const abgebrochen =
    open?.id === "feedback" &&
    latest !== undefined &&
    latest.replayFromTurn === null &&
    linkText(latest) === "Fortsetzen";
  const stepLink: Record<string, string> = {
    warmup: "#warmup",
    conversation: "/train",
    feedback: latest ? pageOf(latest) : "/train",
    mission: "/missions",
  };

  const lever = todaysLever({
    scenarios,
    progress,
    openMissionSkillIds: missions.flatMap((m) => m.skillIds ?? []),
    sessions: talks,
    turns,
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

  const ergebnis = (m: (typeof missions)[number]) => (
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
  );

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
          <strong>Testbetrieb.</strong> <code>AI_PROVIDER=fake</code> ist gesetzt. Das Training
          läuft normal, nur Rückfragen an die KI bekommen eine feste Testantwort.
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
        <ul role="list" style={{ listStyle: "none", padding: 0, margin: "0 0 12px" }}>
          {steps.map((s) => (
            <li key={s.id} style={{ marginBottom: 6 }}>
              <span aria-hidden style={{ marginRight: 8 }}>
                {s.done ? "✓" : "○"}
              </span>
              {/* Das Zeichen davor sieht nur, wer sieht. */}
              <span className="sr-only">{s.done ? "Erledigt: " : "Offen: "}</span>
              <span className={s.done ? "muted" : undefined}>
                {s.title} <span className="muted">· {s.minutes} Min · {s.detail}</span>
              </span>
            </li>
          ))}
        </ul>
        {open ? (
          <a className="button" href={stepLink[open.id]}>
            Weiter: {abgebrochen ? "Gespräch fortsetzen" : open.title}
          </a>
        ) : (
          <p className="muted">
            Für heute ist alles geschafft. Mehr ist nicht besser: Jeden Tag ein wenig bringt
            mehr als alles auf einmal.
            {steps.some((s) => !s.done) &&
              " Ein fehlendes Ergebnis trägst du nach, sobald die Mission hinter dir liegt."}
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

      <h2>Erwartung und Wirklichkeit</h2>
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
      {dueForResolution.slice(0, OFFENE).map(ergebnis)}
      {dueForResolution.length > OFFENE && (
        <details className="basis">
          <summary>Weitere offene Missionen ({dueForResolution.length - OFFENE})</summary>
          {dueForResolution.slice(OFFENE).map(ergebnis)}
        </details>
      )}

      <h2>Fähigkeiten</h2>
      <div className="card">
        {progress.length === 0 ? (
          <p className="muted">
            Noch keine ausgewerteten Gespräche. Nach dem ersten steht hier, wie es um deine
            Fähigkeiten steht und ab wann das belastbar ist.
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
              <a className="tap" href={pageOf(s)}>
                {linkText(s)}
              </a>
            </div>
          ))}
          {talks.length > 3 && (
            <details className="card basis">
              <summary>Ältere Gespräche ({talks.length - 3})</summary>
              <ul role="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {talks.slice(3).map((s) => (
                  <li key={s.id}>
                    <a className="tap" href={pageOf(s)}>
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
        . Was
        zählt, sind Missionen in der echten Welt, nicht die Zahl der Übungsgespräche.
      </p>
    </main>
  );
}
