import { asc, desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { CreateMissionForm, ResolveMissionForm } from "./forms";

export const dynamic = "force-dynamic";

export default async function MissionsPage() {
  const database = db();
  const [templates, missions, calibrations] = await Promise.all([
    database.select().from(schema.missionTemplates).orderBy(asc(schema.missionTemplates.level)),
    database.select().from(schema.missions).orderBy(desc(schema.missions.createdAt)),
    database.select().from(schema.missionCalibrations),
  ]);

  const open = missions.filter((m) => m.status === "open");
  const closed = missions.filter((m) => m.status !== "open");

  return (
    <main>
      <h2>Neue Mission</h2>
      <div className="card">
        <CreateMissionForm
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
          <p>
            <strong>Wenn</strong> {m.trigger} <strong>bei</strong> {m.location},{" "}
            <strong>dann</strong> {m.action}
          </p>
          <ResolveMissionForm missionId={m.id} />
        </div>
      ))}

      <h2>Abgeschlossen ({closed.length})</h2>
      {closed.length === 0 && <p className="empty">Noch keine.</p>}
      {closed.map((m) => {
        const cal = calibrations.find((c) => c.missionId === m.id);
        return (
          <div className="card" key={m.id}>
            <p className="muted">
              {m.status === "done" ? "erledigt" : "nicht gemacht"} ·{" "}
              {new Date(m.createdAt).toLocaleDateString("de-DE")}
            </p>
            <p>{m.action}</p>
            {cal && m.status === "done" && (
              <p className="muted">
                Erwartet: {cal.predictedDiscomfort ?? "?"} / Erlebt:{" "}
                {cal.actualDiscomfort ?? "?"} ·{" "}
                {cal.fearMaterialized ? "Befürchtung eingetreten" : "Befürchtung nicht eingetreten"}
              </p>
            )}
          </div>
        );
      })}
    </main>
  );
}
