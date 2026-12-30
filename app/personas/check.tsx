"use client";

import { useEffect, useRef, useState } from "react";
import { summarisePersonaAnswers, type PersonaAnswers } from "@/lib/persona-check";

type Persona = {
  id: string;
  name: string;
  role: string | null;
  description: string;
  assumption: string | null;
};

const STORAGE_KEY = "persona-pruefung";
const VERDICTS = ["stimmt", "stimmt nicht", "anders"];

export function PersonaCheck({ personas }: { personas: Persona[] }) {
  const [answers, setAnswers] = useState<PersonaAnswers>({});
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [marked, setMarked] = useState(false);
  const output = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      setAnswers(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}"));
    } catch {
      // Unlesbarer Stand: leer anfangen ist besser als eine kaputte Seite.
    }
    setLoaded(true);
  }, []);

  function update(id: string, change: { verdict?: string; note?: string }) {
    const next = { ...answers, [id]: { ...(answers[id] ?? { verdict: "", note: "" }), ...change } };
    setAnswers(next);
    setCopied(false);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Gesperrter oder voller Speicher: Die Angaben gelten dann, bis die Seite neu lädt.
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Ohne Freigabe oder ohne https gibt es keine Zwischenablage.
      output.current?.select();
      setMarked(true);
    }
  }

  // Erst nach dem Laden zeigen, sonst überschreibt eine schnelle Eingabe den Stand.
  if (!loaded) return null;

  const summary = summarisePersonaAnswers(personas, answers);
  const done = personas.filter((p) => answers[p.id]?.verdict).length;

  return (
    <>
      {personas.map((p) => (
        <div className="card" key={p.id}>
          <h3>{p.name}</h3>
          <p>{p.description}</p>
          {p.assumption && (
            <p className="muted">
              <strong>Annahme:</strong> {p.assumption.replace(/^Annahme:\s*/, "")}
            </p>
          )}
          <div className="actions" role="group" aria-label={`Urteil zu ${p.name}`}>
            {VERDICTS.map((v) => (
              <label key={v} className="check" style={{ marginRight: 8 }}>
                <input
                  type="radio"
                  name={p.id}
                  checked={answers[p.id]?.verdict === v}
                  onChange={() => update(p.id, { verdict: v })}
                />
                {v}
              </label>
            ))}
          </div>
          <input
            aria-label={`Anmerkung zu ${p.name}`}
            placeholder="Ein Satz, falls anders"
            value={answers[p.id]?.note ?? ""}
            onChange={(e) => update(p.id, { note: e.target.value })}
          />
        </div>
      ))}

      <h2>
        Ergebnis ({done} von {personas.length})
      </h2>
      <div className="card">
        <textarea ref={output} aria-label="Ergebnis als Text" readOnly rows={10} value={summary} />
        <p style={{ marginTop: 12 }}>
          <button type="button" onClick={() => void copy(summary)}>
            {copied ? "Kopiert" : "Text kopieren"}
          </button>
        </p>
        <p role="status" className="muted">
          {copied && "Der Text ist in der Zwischenablage."}
          {marked && !copied && "Automatisch kopieren geht hier nicht. Der Text ist markiert, bitte von Hand kopieren."}
        </p>
      </div>
    </>
  );
}
