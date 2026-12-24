import { createHash, randomUUID } from "node:crypto";

/** Kurze, lesbare IDs mit Praefix, damit Logs und URLs verständlich bleiben. */
export function id(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

/**
 * Kennung für einen Formulareintrag, der genau einmal entstehen soll (E62).
 *
 * Kommt die Antwort nicht an, sendet der Nutzer denselben Text noch einmal, und
 * die Kennung ist dieselbe. Hat er vorher etwas geändert, ist es ein neuer
 * Eintrag: lieber einer zu viel als ein verlorener Satz.
 */
export function entryId(prefix: string, formData: FormData): string {
  // Ohne Kennung des Vorgangs wären zwei gleiche Einträge nicht unterscheidbar.
  if (!formData.get("vorgang")) return id(prefix);
  const content = [...formData.entries()]
    .filter(([key]) => !key.startsWith("$"))
    .map(([key, value]) => [key, String(value)]);
  const hash = createHash("sha256").update(JSON.stringify(content)).digest("hex");
  return `${prefix}_${hash.slice(0, 16)}`;
}
