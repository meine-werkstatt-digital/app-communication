"use client";

import { useState } from "react";
import { createMission, deleteMission, resolveMission } from "@/lib/actions";
import { isDatingMission } from "@/lib/eventprep";
import { OHNE_NAMEN } from "@/lib/rolle";
import { DeleteForm, NOT_BLANK, SaveForm } from "../save-form";

const WORLDS = [
  { label: "Networking und Business", dating: false },
  { label: "Dating und Social", dating: true },
];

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
export function CreateMissionForm({
  templates,
  initialTemplateId,
  initialLocation,
}: {
  templates: Template[];
  /** Aus der Veranstaltungsvorbereitung übernommen. */
  initialTemplateId?: string;
  initialLocation?: string;
}) {
  const [selected, setSelected] = useState<Template | null>(
    templates.find((t) => t.id === initialTemplateId) ?? null,
  );

  return (
    <SaveForm
      save={createMission}
      // Eine vorbelegte Mission aus der Veranstaltung ist ein eigener Entwurf.
      entwurf={`mission:${initialTemplateId ?? ""}`}
      saved="Gespeichert. Die Mission steht unten unter Offen."
      ohneNamen={OHNE_NAMEN.mission}
      // Das Formular ist danach leer. Die gemerkte Vorlage muss mit weg, sonst
      // hängen ihre Fähigkeiten unsichtbar an der nächsten Mission.
      onSaved={() => setSelected(null)}
    >
      <label htmlFor="template">Vorlage</label>
      <select
        id="template"
        name="templateId"
        onChange={(e) =>
          setSelected(templates.find((t) => t.id === e.target.value) ?? null)
        }
        value={selected?.id ?? ""}
      >
        <option value="">Ohne Vorlage</option>
        {WORLDS.map(({ label, dating }) => (
          <optgroup key={label} label={label}>
            {templates
              .filter((t) => isDatingMission(t.id) === dating)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  Stufe {t.level}: {t.title}
                </option>
              ))}
          </optgroup>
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

      <label htmlFor="trigger">Wenn ich … (Auslöser, Pflicht)</label>
      <input
        id="trigger"
        name="trigger"
        required
        pattern={NOT_BLANK}
        placeholder="morgen die Messehalle betrete"
      />

      <label htmlFor="location">… bei (Ort, Pflicht)</label>
      <input
        id="location"
        name="location"
        required
        pattern={NOT_BLANK}
        defaultValue={initialLocation}
        placeholder="Messe Leipzig, Garderobe"
      />

      <label htmlFor="action">… dann (Handlung, Pflicht)</label>
      <input
        id="action"
        name="action"
        required
        pattern={NOT_BLANK}
        placeholder="frage ich die erste Person, ob sie zum ersten Mal hier ist"
      />

      <h3>Vorhersage</h3>
      <p className="muted">
        Vor der Mission, nicht danach. Du lernst aus dem Unterschied zwischen Erwartung und
        Wirklichkeit.
      </p>
      {selected && selected.predictionPrompts.length > 0 && (
        <ul className="muted">
          {selected.predictionPrompts.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}

      <div className="row">
        <div>
          <label htmlFor="rej">Wie wahrscheinlich geht es schief? 0 bis 100 %</label>
          <input id="rej" name="predictedRejectionPct" type="number" min={0} max={100} />
        </div>
        <div>
          <label htmlFor="dis">Wie unangenehm? 1 bis 10</label>
          <input id="dis" name="predictedDiscomfort" type="number" min={1} max={10} />
        </div>
      </div>

      <label htmlFor="fear">Was befürchtest du konkret?</label>
      <input id="fear" name="predictedFear" placeholder="Sie antwortet einsilbig und dreht sich weg" />

      <p style={{ marginTop: 16 }}>
        <button type="submit">Mission speichern</button>
      </p>
    </SaveForm>
  );
}

export function DeleteMissionForm({ missionId, title }: { missionId: string; title: string }) {
  return (
    <DeleteForm
      remove={deleteMission}
      name="missionId"
      id={missionId}
      label="Mission löschen"
      title={title}
    />
  );
}

/** Auflösung nach der Mission: was ist tatsächlich passiert. */
export function ResolveMissionForm({
  missionId,
  predictedFear,
}: {
  missionId: string;
  /** Ohne vorhergesagte Befürchtung gibt es nichts, was eintreten könnte. */
  predictedFear: string | null;
}) {
  const [skipped, setSkipped] = useState(false);

  return (
    <SaveForm save={resolveMission} entwurf={`ergebnis:${missionId}`} ohneNamen={OHNE_NAMEN.ergebnis}>
      <input type="hidden" name="missionId" value={missionId} />

      <label htmlFor={`st-${missionId}`}>Hast du es gemacht?</label>
      <select
        id={`st-${missionId}`}
        name="status"
        value={skipped ? "skipped" : "done"}
        onChange={(e) => setSkipped(e.target.value === "skipped")}
      >
        <option value="done">ja, erledigt</option>
        <option value="skipped">nicht gemacht</option>
      </select>

      <label htmlFor={`out-${missionId}`}>
        {skipped ? "Was kam dazwischen?" : "Was ist tatsächlich passiert? (Pflicht)"}
      </label>
      <input
        id={`out-${missionId}`}
        name="actualOutcome"
        required={!skipped}
        pattern={NOT_BLANK}
      />

      {!skipped && (
        <>
          <label htmlFor={`ad-${missionId}`}>Wie unangenehm war es, 1 bis 10</label>
          <input id={`ad-${missionId}`} name="actualDiscomfort" type="number" min={1} max={10} />

          {predictedFear && (
            <>
              <label htmlFor={`fm-${missionId}`}>
                Deine Befürchtung war: „{predictedFear}“. Ist das eingetreten? (Pflicht)
              </label>
              <select id={`fm-${missionId}`} name="fearMaterialized" defaultValue="" required>
                <option value="" disabled>
                  Bitte wählen
                </option>
                <option value="nein">nein</option>
                <option value="ja">ja</option>
              </select>
            </>
          )}
        </>
      )}

      <p style={{ marginTop: 12 }}>
        <button type="submit">Ergebnis speichern</button>
      </p>
    </SaveForm>
  );
}
