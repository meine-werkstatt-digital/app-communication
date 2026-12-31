"use client";

import { createEvent, deleteEvent } from "@/lib/actions";
import { LETZTER_TAG } from "@/lib/formwerte";
import { OHNE_NAMEN } from "@/lib/rolle";
import { tag } from "@/lib/zeit";
import { DeleteForm, NOT_BLANK, SaveForm } from "../save-form";

export function CreateEventForm() {
  return (
    <SaveForm
      save={createEvent}
      saved="Gespeichert."
      ohneNamen={OHNE_NAMEN.veranstaltung}
      entwurf="veranstaltung"
      // Nur bei der ersten Veranstaltung: Dann steht hier danach der Plan.
      ersetzt
    >
      <label htmlFor="title">Was steht an? (Pflicht)</label>
      <input id="title" name="title" required pattern={NOT_BLANK} placeholder="Ostdeutscher Unternehmertag" />

      <div className="row">
        <div>
          <label htmlFor="eventDate">Wann (Pflicht)</label>
          <input id="eventDate" name="eventDate" type="date" min={tag(new Date())} max={LETZTER_TAG} required />
        </div>
        <div>
          <label htmlFor="type">Art</label>
          <select id="type" name="type" defaultValue="unternehmertag">
            <option value="unternehmertag">Unternehmertag</option>
            <option value="messe">Messe</option>
            <option value="bni">BNI</option>
            <option value="konferenz">Konferenz</option>
            <option value="abendveranstaltung">Abendveranstaltung</option>
          </select>
        </div>
      </div>

      <label htmlFor="goal">Was willst du dort erreichen?</label>
      <input id="goal" name="goal" placeholder="Drei Betriebe kennenlernen, ein Folgetermin" />

      <label htmlFor="audience">Wer ist da, worum geht es? (keine Namen)</label>
      <textarea
        id="audience"
        name="audience"
        placeholder="Inhaber aus dem Handwerk, viele Dachdecker, ich kenne dort niemanden"
      />

      <p style={{ marginTop: 16 }}>
        <button type="submit">Vorbereitung erzeugen</button>
      </p>
    </SaveForm>
  );
}

export function DeleteEventForm({ eventId, title }: { eventId: string; title: string }) {
  return (
    <DeleteForm remove={deleteEvent} name="eventId" id={eventId} label="Entfernen" title={title} />
  );
}
