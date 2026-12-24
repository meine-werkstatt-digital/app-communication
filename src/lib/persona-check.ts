export type PersonaAnswers = Record<string, { verdict: string; note: string }>;

/** Die Antworten als Text zum Weitergeben. Unbeantwortetes bleibt sichtbar offen. */
export function summarisePersonaAnswers(
  personas: Array<{ id: string; name: string }>,
  answers: PersonaAnswers,
): string {
  return personas
    .map((p) => {
      const a = answers[p.id];
      const note = a?.note.trim();
      return `${p.name} (${p.id}): ${a?.verdict || "offen"}${note ? `. ${note}` : ""}`;
    })
    .join("\n");
}
