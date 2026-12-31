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

/** Entwürfe und die Notizen der Figurenprüfung liegen nur in diesem Browser. */
function raeumeBrowser() {
  clearDrafts();
  try {
    localStorage.removeItem("persona-pruefung");
  } catch {
    // Gesperrter Speicher: Dann lag dort auch nichts.
  }
}

export function DeleteAllForm() {
  return (
    <SaveForm
      // Zuerst der Browser: Kommt die Antwort des Servers nie an, bliebe hier sonst Text
      // liegen, obwohl dort alles gelöscht ist (E99).
      save={(formData) => {
        raeumeBrowser();
        return deleteAllUserData(formData);
      }}
      saving="Wird gelöscht …"
      saved="Alle eigenen Daten sind gelöscht."
    >
      <label htmlFor="confirm">Zum Löschen das Wort LÖSCHEN eintippen</label>
      <input
        id="confirm"
        name="confirm"
        required
        pattern="\s*[Ll]([Oo][Ee]|[Öö])[Ss][Cc][Hh][Ee][Nn]\s*"
        title="Bitte das Wort LÖSCHEN eintippen"
        autoComplete="off"
        placeholder="LÖSCHEN"
      />
      <p style={{ marginTop: 12 }}>
        <button type="submit">Alle eigenen Daten löschen</button>
      </p>
    </SaveForm>
  );
}
