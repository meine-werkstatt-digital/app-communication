import { asc, desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { describeComparison } from "@/lib/calibration";
import { datum } from "@/lib/zeit";
import { CreateMissionForm, DeleteMissionForm, ResolveMissionForm } from "./forms";
import { Missionssatz } from "./satz";

export const dynamic = "force-dynamic";
export const metadata = { title: "Missionen" };

/** So viele abgeschlossene Missionen stehen offen, ältere sind eingeklappt. */
const SHOWN = 10;

export default async function MissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ vorlage?: string; ort?: string }>;
}) {
  const { vorlage, ort } = await searchParams;
  const database = db();
  const [templates, missions, calibrations] = await Promise.all([
    database.select().from(schema.missionTemplates).orderBy(asc(schema.missionTemplates.level), asc(schema.missionTemplates.id)),
    database.select().from(schema.missions).orderBy(desc(schema.missions.createdAt)),
    database.select().from(schema.missionCalibrations),
  ]);

  const open = missions.filter((m) => m.status === "open");
  const closed = missions.filter((m) => m.status !== "open");

  const done = (m: (typeof missions)[number]) => {
    const cal = calibrations.find((c) => c.missionId === m.id);
    return (
      <div className="card" key={m.id}>
        <p className="muted">
          {m.status === "done" ? "erledigt" : "nicht gemacht"} ·{" "}
          {datum(m.createdAt)}
        </p>
        <p>{m.action}</p>
        {cal && m.status === "done" && describeComparison(cal) && (
          <p className="muted">{describeComparison(cal)}</p>
        )}
        {cal?.actualOutcome && (
          <p className="muted">
            <strong>{m.status === "done" ? "Was passiert ist:" : "Was dazwischen kam:"}</strong>{" "}
            {cal.actualOutcome}
          </p>
        )}
        <DeleteMissionForm missionId={m.id} title={m.action} />
      </div>
    );
  };

  return (
    <main>
      <h2>Neue Mission</h2>
      <div className="card">
        <CreateMissionForm
          initialTemplateId={vorlage}
          initialLocation={ort}
          templates={templates.map((t) => ({
            id: t.id,
            level: t.level,
            title: t.title,
            template: t.template,
            successCriterion: t.successCriterion,
            predictionPrompts: t.predictionPrompts,
            skillIds: t.skillIds,
            note: t.note,
          }))}
        />
      </div>

      <h2>Offen ({open.length})</h2>
      {open.length === 0 && <p className="empty">Nichts offen.</p>}
      {open.map((m) => (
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
          <DeleteMissionForm missionId={m.id} title={m.action} />
        </div>
      ))}

      <h2>Abgeschlossen ({closed.length})</h2>
      {closed.length === 0 && <p className="empty">Noch keine.</p>}
      {closed.slice(0, SHOWN).map(done)}
      {closed.length > SHOWN && (
        <details className="basis">
          <summary>Ältere Missionen ({closed.length - SHOWN})</summary>
          {closed.slice(SHOWN).map(done)}
        </details>
      )}
    </main>
  );
}
