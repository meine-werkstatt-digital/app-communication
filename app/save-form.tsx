"use client";

import {
  startTransition,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useFormStatus } from "react-dom";
import { readDraft, writeDraft } from "@/lib/entwurf";
import { nurLeer, zuLang } from "@/lib/eingabe";
import { findeNamen, namensHinweis } from "@/lib/rolle";
import { HaengtFest } from "./haengt-fest";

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
/** Vom Skript im Layout vermerkt: Senden, bevor React bereit war. */
type EarlyForm = HTMLFormElement & { bereit?: boolean; fruehGesendet?: boolean };

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Was der Nutzer selbst einträgt, ohne versteckte Felder und Knöpfe. */
const ownFields = (form: HTMLFormElement) =>
  (Array.from(form.elements) as Field[]).filter(
    (f) => f.name && f.type !== "hidden" && f.type !== "submit",
  );

/** Steht im Feld schon etwas anderes als beim Ausliefern der Seite? */
const touched = (field: Field) =>
  field instanceof HTMLSelectElement
    ? !field.selectedOptions[0]?.defaultSelected && field.selectedIndex > 0
    : field.value !== field.defaultValue;

/** Holt ein Senden nach, das auf einem langsamen Gerät vor React kam (E62). */
export function useEarlySubmit(ref: RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    const form = ref.current as EarlyForm | null;
    if (!form) return;
    form.bereit = true;
    if (!form.fruehGesendet) return;
    form.fruehGesendet = false;
    // Erst nachdem gesteuerte Felder ihren Wert übernommen haben.
    const timer = setTimeout(() => form.requestSubmit(), 0);
    return () => clearTimeout(timer);
  }, [ref]);
}

/**
 * Verschwindet ein Formular nach dem Speichern, landet der Tastaturfokus sonst
 * am Seitenanfang. So geht er auf die Überschrift darüber, und ein
 * Vorleseprogramm nennt gleich den neuen Stand, etwa "Offen (0)".
 */
function useFocusAfterRemoval(ref: RefObject<HTMLFormElement | null>, zeigen = false) {
  const heading = useRef<HTMLHeadingElement | null>(null);
  useEffect(
    () => () => {
      const target = heading.current;
      if (!target?.isConnected || document.activeElement !== document.body) return;
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      if (zeigen) target.scrollIntoView({ block: "center" });
    },
    [zeigen],
  );
  /** Vor dem Speichern aufrufen, solange das Formular noch da ist. */
  return () => {
    const form = ref.current;
    if (!form) return;
    heading.current =
      Array.from(document.querySelectorAll<HTMLHeadingElement>("main h2"))
        .filter((h) => h.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING)
        .at(-1) ?? null;
  };
}

/** Muss nur in diesem Tab eindeutig sein. `randomUUID` gibt es ohne https nicht. */
const newVorgang = () => Date.now().toString(36) + Math.random().toString(36).slice(2);

export function SaveForm({
  save,
  saving = "Wird gespeichert …",
  saved,
  onSaved,
  ohneNamen = [],
  entwurf,
  ersetzt,
  children,
}: {
  save: (formData: FormData) => Promise<void>;
  /** Meldung, solange der Server arbeitet. */
  saving?: string;
  /** Meldung nach dem Speichern. */
  saved?: string;
  onSaved?: () => void;
  /** Feldnamen, in denen keine Personennamen stehen dürfen. */
  ohneNamen?: readonly string[];
  /** Eindeutiger Name, unter dem der angefangene Text gemerkt wird. */
  entwurf?: string;
  /** Tritt nach dem Speichern das Ergebnis an die Stelle des Formulars, kommt es ins Bild. */
  ersetzt?: boolean;
  children: ReactNode;
}) {
  const [state, setState] = useState<"idle" | "restored" | "saving" | "saved" | "failed">("idle");
  const form = useRef<HTMLFormElement>(null);
  const running = useRef(false);
  /** Bleibt bis zum Speichern gleich, damit ein Eintrag nur einmal entsteht. */
  const vorgang = useRef("");
  const rememberHeading = useFocusAfterRemoval(form, ersetzt);

  useEffect(() => {
    const draft = entwurf ? readDraft<Record<string, string>>(entwurf) : null;
    vorgang.current = draft?.vorgang ?? newVorgang();
    if (!form.current) return;
    let restored = false;
    for (const field of ownFields(form.current)) {
      const value = draft?.[field.name];
      // Schon Getipptes geht vor, auch wenn React noch nicht bereit war.
      const early = touched(field);
      if (!early && (value === undefined || value === field.value)) continue;
      if (!early) {
        field.value = value as string;
        restored = true;
      }
      // Über das Ereignis erfahren auch gesteuerte Felder und die Namensprüfung davon.
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (restored) setState("restored");
  }, [entwurf]);
  useEarlySubmit(form);

  function remember() {
    if (!entwurf || !form.current) return;
    writeDraft(
      entwurf,
      Object.fromEntries([
        ...ownFields(form.current).map((f) => [f.name, f.value]),
        ["vorgang", vorgang.current],
      ]),
    );
  }

  async function run(formData: FormData) {
    running.current = true;
    rememberHeading();
    formData.set("vorgang", vorgang.current);
    const sent = new Map(form.current ? ownFields(form.current).map((f) => [f, f.value]) : []);
    try {
      await save(formData);
      vorgang.current = newVorgang();
      if (entwurf) writeDraft(entwurf, null);
      // Was während des Speicherns dazukam, ist noch nicht gespeichert und bleibt.
      const later = form.current
        ? ownFields(form.current)
            .filter((f) => !(f instanceof HTMLSelectElement) && f.value !== sent.get(f))
            .map((f) => [f, f.value] as const)
        : [];
      form.current?.reset();
      for (const [field, value] of later) field.value = value;
      if (later.length) remember();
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
      data-frueh
      // Greift nur, wenn schon vor dem Laden der Skripte gesendet wurde.
      action={run}
      onSubmit={(e) => {
        e.preventDefault();
        if (running.current) return;
        const formData = new FormData(e.currentTarget);
        // Vor der Transition: Was darin gesetzt wird, zeigt React erst, wenn sie fertig ist.
        setState("saving");
        startTransition(() => run(formData));
      }}
      onInput={(e) => {
        const field = e.target as HTMLInputElement;
        const name =
          ohneNamen.includes(field.name) && findeNamen(field.value, field.name !== "personRole");
        field.setCustomValidity(
          name
            ? namensHinweis(name)
            : zuLang(field.value) || (field.pattern && nurLeer(field.value)) || "",
        );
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
      <HaengtFest aktiv={state === "saving"}>
        Lade die Seite neu. Ist es danach nicht erledigt, sende noch einmal.
        {entwurf && " Dein Text bleibt erhalten."}
      </HaengtFest>
      <p role="status" className="muted">
        {state === "saving" && saving}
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
  const form = useRef<HTMLFormElement>(null);
  const rememberHeading = useFocusAfterRemoval(form);
  useEarlySubmit(form);
  return (
    <form
      ref={form}
      data-frueh
      action={async (formData) => {
        if (!window.confirm(`„${title}“ wirklich löschen?`)) return;
        try {
          setFailed(false);
          rememberHeading();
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
      <LoeschenHaengt />
      {failed && (
        <p className="muted" role="alert">
          Nicht gelöscht. Prüfe die Verbindung und versuche es noch einmal.
        </p>
      )}
    </form>
  );
}

function LoeschenHaengt() {
  const { pending } = useFormStatus();
  return (
    <HaengtFest aktiv={pending}>
      Lade die Seite neu, dann siehst du, ob es gelöscht ist.
    </HaengtFest>
  );
}
