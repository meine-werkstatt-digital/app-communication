"use client";

import { startTransition, useEffect, useRef, useState, type ReactNode } from "react";
import { readDraft, writeDraft } from "@/lib/entwurf";
import { findeNamen, namensHinweis } from "@/lib/rolle";

/** Leerzeichen allein sind keine Angabe. */
export const NOT_BLANK = ".*\\S.*";

/**
 * Formular, das nichts verliert (E54).
 *
 * Reflexionen und Missionen entstehen unterwegs, oft mit schlechtem Netz.
 * React leert ein Formular nach jeder Action, und ein Fehler ersetzt die ganze
 * Seite. Hier wird erst nach dem Speichern geleert, ein zweiter Klick während
 * des Speicherns zählt nicht, und Namen fallen vor dem Senden auf.
 * Mit `entwurf` übersteht der Text auch Wegtippen und Neuladen (E55).
 */
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Was der Nutzer selbst einträgt, ohne versteckte Felder und Knöpfe. */
const ownFields = (form: HTMLFormElement) =>
  (Array.from(form.elements) as Field[]).filter(
    (f) => f.name && f.type !== "hidden" && f.type !== "submit",
  );

export function SaveForm({
  save,
  saved,
  onSaved,
  ohneNamen = [],
  entwurf,
  children,
}: {
  save: (formData: FormData) => Promise<void>;
  /** Meldung nach dem Speichern. */
  saved?: string;
  onSaved?: () => void;
  /** Feldnamen, in denen keine Personennamen stehen dürfen. */
  ohneNamen?: readonly string[];
  /** Eindeutiger Name, unter dem der angefangene Text gemerkt wird. */
  entwurf?: string;
  children: ReactNode;
}) {
  const [state, setState] = useState<"idle" | "restored" | "saving" | "saved" | "failed">("idle");
  const form = useRef<HTMLFormElement>(null);
  const running = useRef(false);

  useEffect(() => {
    const draft = entwurf ? readDraft<Record<string, string>>(entwurf) : null;
    if (!draft || !form.current) return;
    for (const field of ownFields(form.current)) {
      const value = draft[field.name];
      // Schon Getipptes geht vor.
      const touched = !(field instanceof HTMLSelectElement) && field.value !== field.defaultValue;
      if (value === undefined || value === field.value || touched) continue;
      field.value = value;
      // Über das Ereignis erfahren auch gesteuerte Felder und die Namensprüfung davon.
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }
    setState("restored");
  }, [entwurf]);

  function remember() {
    if (!entwurf || !form.current) return;
    writeDraft(
      entwurf,
      Object.fromEntries(ownFields(form.current).map((f) => [f.name, f.value])),
    );
  }

  async function run(formData: FormData) {
    if (running.current) return;
    running.current = true;
    setState("saving");
    try {
      await save(formData);
      if (entwurf) writeDraft(entwurf, null);
      form.current?.reset();
      onSaved?.();
      setState("saved");
    } catch {
      setState("failed");
    } finally {
      running.current = false;
    }
  }

  return (
    <form
      ref={form}
      // Greift nur, wenn schon vor dem Laden der Skripte gesendet wurde.
      action={run}
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        startTransition(() => run(formData));
      }}
      onInput={(e) => {
        const field = e.target as HTMLInputElement;
        if (ohneNamen.includes(field.name)) {
          const name = findeNamen(field.value, field.name !== "personRole");
          field.setCustomValidity(name ? namensHinweis(name) : "");
        }
        remember();
        if (state !== "saving") setState("idle");
      }}
    >
      {children}
      {state === "failed" && (
        <div className="notice" role="alert">
          Nicht gespeichert. Deine Eingaben stehen noch hier. Prüfe die Verbindung und sende
          noch einmal.
          {entwurf && " Hilft das nicht, lade die Seite neu. Dein Text bleibt erhalten."}
        </div>
      )}
      <p role="status" className="muted">
        {state === "saving" && "Wird gespeichert …"}
        {state === "saved" && saved}
        {state === "restored" && "Dein angefangener Text ist noch da."}
      </p>
    </form>
  );
}

/** Löschknopf mit Rückfrage. */
export function DeleteForm({
  remove,
  name,
  id,
  label,
  title,
}: {
  remove: (formData: FormData) => Promise<void>;
  /** Name des Felds mit der Kennung. */
  name: string;
  id: string;
  label: string;
  /** Was gelöscht wird, für die Rückfrage und für Screenreader. */
  title: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <form
      action={async (formData) => {
        if (!window.confirm(`„${title}“ wirklich löschen?`)) return;
        try {
          setFailed(false);
          await remove(formData);
        } catch {
          setFailed(true);
        }
      }}
    >
      <input type="hidden" name={name} value={id} />
      <button className="secondary" type="submit" aria-label={`${label}: ${title}`}>
        {label}
      </button>
      {failed && (
        <p className="muted" role="alert">
          Nicht gelöscht. Prüfe die Verbindung und versuche es noch einmal.
        </p>
      )}
    </form>
  );
}
