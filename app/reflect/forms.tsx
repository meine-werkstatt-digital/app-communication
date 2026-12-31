"use client";

import { createReflection, deleteReflection, resolveReflectionRead } from "@/lib/actions";
import { OHNE_NAMEN } from "@/lib/rolle";
import { DeleteForm, NOT_BLANK, SaveForm } from "../save-form";

/**
 * Reflexionsformular.
 *
 * Es fragt bewusst nach einer Rolle statt nach einem Namen. Das Formular
 * erzwingt den Datenschutz, nicht die Disziplin des Nutzers
 * (docs/07-architektur.md).
 */
export function CreateReflectionForm() {
  return (
    <SaveForm
      save={createReflection}
      entwurf="reflexion"
      saved="Gespeichert. Der Eintrag steht unten unter Frühere Notizen."
      ohneNamen={OHNE_NAMEN.reflexion}
    >
      <label htmlFor="situation">Situation (Pflicht)</label>
      <input id="situation" name="situation" required pattern={NOT_BLANK} placeholder="Messe Leipzig, Kaffeestand" />

      <label htmlFor="personRole">Person: nur die Rolle, kein Name (Pflicht)</label>
      <input
        id="personRole"
        name="personRole"
        required
        pattern={NOT_BLANK}
        placeholder="GF Tischlerei, ca. 10 Mitarbeiter"
        aria-describedby="personRole-hinweis"
      />
      <p className="muted" id="personRole-hinweis">
        Keine Namen. Die App speichert bewusst keine personenbezogenen Daten über Dritte.
      </p>

      <label htmlFor="whatWorked">Was lief gut?</label>
      <textarea id="whatWorked" name="whatWorked" />

      <label htmlFor="whatWasHard">Was war schwierig, wo bist du hängen geblieben?</label>
      <textarea id="whatWasHard" name="whatWasHard" />

      <label htmlFor="outcome">Ergebnis</label>
      <input id="outcome" name="outcome" />

      <label htmlFor="ownFeeling">Eigenes Gefühl danach</label>
      <input id="ownFeeling" name="ownFeeling" />

      <label htmlFor="est">Wie interessiert wirkte die Person auf dich, 1 bis 10?</label>
      <input id="est" name="readInterestEstimate" type="number" min={1} max={10} aria-describedby="est-hinweis" />
      <p className="muted" id="est-hinweis">
        Das ist deine Einschätzung im Moment. Was tatsächlich daraus wurde, trägst du später
        nach.
      </p>

      <p style={{ marginTop: 16 }}>
        <button type="submit">Speichern</button>
      </p>
    </SaveForm>
  );
}

export function ResolveReadForm({ reflectionId }: { reflectionId: string }) {
  return (
    // Mit Entwurf: Rückt der Eintrag aus der Klappe nach oben, baut React ihn neu auf.
    <SaveForm save={resolveReflectionRead} entwurf={`einschaetzung:${reflectionId}`}>
      <input type="hidden" name="reflectionId" value={reflectionId} />
      <label htmlFor={`act-${reflectionId}`}>
        Wie interessiert war die Person tatsächlich, 1 bis 10?
      </label>
      <input
        id={`act-${reflectionId}`}
        name="readInterestActual"
        type="number"
        min={1}
        max={10}
        required
        aria-describedby={`act-${reflectionId}-hinweis`}
      />
      <p className="muted" id={`act-${reflectionId}-hinweis`}>
        Gemessen an dem, was danach passiert ist: Rückmeldung, Folgetermin, Kontakt.
      </p>
      <p style={{ marginTop: 12 }}>
        <button type="submit">Nachtragen</button>
      </p>
    </SaveForm>
  );
}

export function DeleteReflectionForm({ reflectionId, title }: { reflectionId: string; title: string }) {
  return (
    <DeleteForm
      remove={deleteReflection}
      name="reflectionId"
      id={reflectionId}
      label="Notiz löschen"
      title={title}
    />
  );
}
