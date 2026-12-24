"use client";

import { startTransition, useRef, useState, type ReactNode } from "react";
import { NAME_HINWEIS, nenntNamen } from "@/lib/rolle";

/** Leerzeichen allein sind keine Angabe. */
export const NOT_BLANK = ".*\\S.*";

/**
 * Formular, das nichts verliert (E54).
 *
 * Reflexionen und Missionen entstehen unterwegs, oft mit schlechtem Netz.
 * React leert ein Formular nach jeder Action, und ein Fehler ersetzt die ganze
 * Seite. Hier wird erst nach dem Speichern geleert, ein zweiter Klick während
 * des Speicherns zählt nicht, und Namen mit Anrede fallen vor dem Senden auf.
 */
export function SaveForm({
  save,
  saved,
  onSaved,
  ohneNamen = [],
  children,
}: {
  save: (formData: FormData) => Promise<void>;
  /** Meldung nach dem Speichern. */
  saved?: string;
  onSaved?: () => void;
  /** Feldnamen, in denen keine Personennamen stehen dürfen. */
  ohneNamen?: readonly string[];
  children: ReactNode;
}) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const form = useRef<HTMLFormElement>(null);
  const running = useRef(false);

  async function run(formData: FormData) {
    if (running.current) return;
    running.current = true;
    setState("saving");
    try {
      await save(formData);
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
          field.setCustomValidity(
            nenntNamen(field.value, field.name !== "personRole") ? NAME_HINWEIS : "",
          );
        }
        if (state !== "saving") setState("idle");
      }}
    >
      {children}
      {state === "failed" && (
        <div className="notice" role="alert">
          Nicht gespeichert. Deine Eingaben stehen noch hier. Prüfe die Verbindung und sende
          noch einmal.
        </div>
      )}
      <p role="status" className="muted">
        {state === "saving" ? "Wird gespeichert …" : state === "saved" ? saved : ""}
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
