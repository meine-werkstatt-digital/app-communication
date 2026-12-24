"use client";

import { useState } from "react";
import { createReflection, resolveReflectionRead } from "@/lib/actions";
import { NAME_HINWEIS, nenntNamen } from "@/lib/rolle";

/**
 * Reflexionsformular.
 *
 * Es fragt bewusst nach einer Rolle statt nach einem Namen. Das Formular
 * erzwingt den Datenschutz, nicht die Disziplin des Nutzers
 * (docs/07-architektur.md).
 */
export function CreateReflectionForm() {
  const [saved, setSaved] = useState(false);

  async function save(formData: FormData) {
    await createReflection(formData);
    setSaved(true);
  }

  return (
    <form action={save} onInput={() => setSaved(false)}>
      <label htmlFor="situation">Situation</label>
      <input id="situation" name="situation" required placeholder="Messe Leipzig, Kaffeestand" />

      <label htmlFor="personRole">Person (Rolle, kein Name)</label>
      <input
        id="personRole"
        name="personRole"
        required
        onInput={(e) =>
          e.currentTarget.setCustomValidity(nenntNamen(e.currentTarget.value) ? NAME_HINWEIS : "")
        }
        placeholder="GF Tischlerei, ca. 10 Mitarbeiter"
      />
      <p className="muted">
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
      <input id="est" name="readInterestEstimate" type="number" min={1} max={10} />
      <p className="muted">
        Das ist deine Einschätzung im Moment. Was tatsächlich daraus wurde, trägst du später
        nach.
      </p>

      <p style={{ marginTop: 16 }}>
        <button type="submit">Speichern</button>
      </p>
      <p role="status" className="muted">
        {saved && "Gespeichert. Der Eintrag steht unten unter Frühere Notizen."}
      </p>
    </form>
  );
}

export function ResolveReadForm({ reflectionId }: { reflectionId: string }) {
  return (
    <form action={resolveReflectionRead}>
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
      />
      <p className="muted">
        Gemessen an dem, was danach passiert ist: Rückmeldung, Folgetermin, Kontakt.
      </p>
      <p style={{ marginTop: 12 }}>
        <button type="submit">Nachtragen</button>
      </p>
    </form>
  );
}
