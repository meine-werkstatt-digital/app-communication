"use client";

import { deleteAllUserData, pruneTranscripts } from "@/lib/actions";
import { clearDrafts } from "@/lib/entwurf";
import { DeleteForm, SaveForm } from "../save-form";

export function PruneForm({ days }: { days: number }) {
  return (
    <DeleteForm
      remove={pruneTranscripts}
      name="days"
      id={String(days)}
      label="Alte Gesprächsverläufe löschen"
      title={`Gesprächsverläufe, die vor mehr als ${days} Tagen begonnen haben`}
    />
  );
}

export function DeleteAllForm() {
  return (
    <SaveForm
      save={deleteAllUserData}
      saved="Alle eigenen Daten sind gelöscht."
      onSaved={clearDrafts}
    >
      <label htmlFor="confirm">Zum Löschen LOESCHEN eintippen</label>
      <input
        id="confirm"
        name="confirm"
        required
        pattern="\s*[Ll]([Oo][Ee]|[Öö])[Ss][Cc][Hh][Ee][Nn]\s*"
        title="Bitte das Wort LOESCHEN eintippen"
        autoComplete="off"
        placeholder="LOESCHEN"
      />
      <p style={{ marginTop: 12 }}>
        <button type="submit">Alle eigenen Daten löschen</button>
      </p>
    </SaveForm>
  );
}
