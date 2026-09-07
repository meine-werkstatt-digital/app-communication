"use client";

import { useState } from "react";
import { createMission, resolveMission } from "@/lib/actions";

type Template = {
  id: string;
  level: number;
  title: string;
  template: string;
  successCriterion: string;
  predictionPrompts: string[];
  skillIds: string[];
  note: string | null;
};

/**
 * Anlegen einer Mission. Die drei Wenn-Dann-Felder sind required, damit das
 * Format erzwungen und nicht nur vorgeschlagen wird (Prinzip P7).
 */
export function CreateMissionForm({ templates }: { templates: Template[] }) {
  const [selected, setSelected] = useState<Template | null>(null);

  return (
    <form action={createMission}>
      <label htmlFor="template">Vorlage</label>
      <select
        id="template"
        name="templateId"
        onChange={(e) =>
          setSelected(templates.find((t) => t.id === e.target.value) ?? null)
        }
        defaultValue=""
      >
        <option value="">Ohne Vorlage</option>
        {templates.map((t) => (
          <option key={t.id} value={t.id}>
            Level {t.level}: {t.title}
          </option>
        ))}
      </select>

      {selected && (
        <>
          <p className="muted" style={{ marginTop: 12 }}>
            {selected.template}
          </p>
          <p className="muted">
            <strong>Geschafft, wenn:</strong> {selected.successCriterion}
          </p>
          {selected.note && <p className="muted">{selected.note}</p>}
          <input type="hidden" name="skillIds" value={JSON.stringify(selected.skillIds)} />
        </>
      )}

      <label htmlFor="trigger">Wenn ich … (Auslöser)</label>
      <input id="trigger" name="trigger" required placeholder="morgen die Messehalle betrete" />

      <label htmlFor="location">… bei (Ort)</label>
      <input id="location" name="location" required placeholder="Messe Leipzig, Garderobe" />

      <label htmlFor="action">… dann (Handlung)</label>
      <input
        id="action"
        name="action"
        required
        placeholder="frage ich die erste Person, ob sie zum ersten Mal hier ist"
      />

      <h3>Vorhersage</h3>
      <p className="muted">
        Vor der Mission, nicht danach. Gelernt wird durch die Abweichung zwischen Erwartung
        und Wirklichkeit.
      </p>

      <div className="row">
        <div>
          <label htmlFor="rej">Ablehnung in Prozent</label>
          <input id="rej" name="predictedRejectionPct" type="number" min={0} max={100} />
        </div>
        <div>
          <label htmlFor="dis">Unangenehm, 1 bis 10</label>
          <input id="dis" name="predictedDiscomfort" type="number" min={1} max={10} />
        </div>
      </div>

      <label htmlFor="fear">Was befürchtest du konkret?</label>
      <input id="fear" name="predictedFear" placeholder="Sie antwortet einsilbig und dreht sich weg" />

      <p style={{ marginTop: 16 }}>
        <button type="submit">Mission speichern</button>
      </p>
    </form>
  );
}

/** Auflösung nach der Mission: was ist tatsächlich passiert. */
export function ResolveMissionForm({ missionId }: { missionId: string }) {
  return (
    <form action={resolveMission}>
      <input type="hidden" name="missionId" value={missionId} />

      <label htmlFor={`out-${missionId}`}>Was ist tatsächlich passiert?</label>
      <input id={`out-${missionId}`} name="actualOutcome" required />

      <div className="row">
        <div>
          <label htmlFor={`ad-${missionId}`}>Wie unangenehm war es, 1 bis 10</label>
          <input id={`ad-${missionId}`} name="actualDiscomfort" type="number" min={1} max={10} />
        </div>
        <div>
          <label htmlFor={`fm-${missionId}`}>Befürchtung eingetreten?</label>
          <select id={`fm-${missionId}`} name="fearMaterialized" defaultValue="nein">
            <option value="nein">nein</option>
            <option value="ja">ja</option>
          </select>
        </div>
        <div>
          <label htmlFor={`st-${missionId}`}>Status</label>
          <select id={`st-${missionId}`} name="status" defaultValue="done">
            <option value="done">erledigt</option>
            <option value="skipped">nicht gemacht</option>
          </select>
        </div>
      </div>

      <p style={{ marginTop: 12 }}>
        <button type="submit">Auflösen</button>
      </p>
    </form>
  );
}
