"use client";

import { useEffect, useState } from "react";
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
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
        <textarea aria-label="Ergebnis als Text" readOnly rows={10} value={summary} />
        <p style={{ marginTop: 12 }}>
          <button
            type="button"
            onClick={() => void navigator.clipboard.writeText(summary).then(() => setCopied(true))}
          >
            {copied ? "Kopiert" : "Text kopieren"}
          </button>
        </p>
      </div>
    </>
  );
}
