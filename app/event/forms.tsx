"use client";

import { createEvent, deleteEvent } from "@/lib/actions";
import { tag } from "@/lib/zeit";

export function CreateEventForm() {
  return (
    <form action={createEvent}>
      <label htmlFor="title">Was steht an?</label>
      <input id="title" name="title" required pattern=".*\S.*" placeholder="Ostdeutscher Unternehmertag" />

      <div className="row">
        <div>
          <label htmlFor="eventDate">Wann</label>
          <input id="eventDate" name="eventDate" type="date" min={tag(new Date())} required />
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

      <label htmlFor="audience">Wer ist da, worum geht es? (freiwillig, keine Namen)</label>
      <textarea
        id="audience"
        name="audience"
        maxLength={1000}
        placeholder="Inhaber aus dem Handwerk, viele Dachdecker, ich kenne dort niemanden"
      />

      <p style={{ marginTop: 16 }}>
        <button type="submit">Vorbereitung erzeugen</button>
      </p>
    </form>
  );
}

export function DeleteEventForm({ eventId, title }: { eventId: string; title: string }) {
  return (
    <form action={deleteEvent}>
      <input type="hidden" name="eventId" value={eventId} />
      <button className="secondary" type="submit" aria-label={`Entfernen: ${title}`}>
        Entfernen
      </button>
    </form>
  );
}
