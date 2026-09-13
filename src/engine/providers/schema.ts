/**
 * Übersetzt ein Zod-Schema in das, was Gemini als `responseSchema` akzeptiert.
 *
 * Gemini versteht nur eine Teilmenge von JSON Schema: type, format, description,
 * nullable, enum, properties, required, items, propertyOrdering. Alles andere
 * wird entweder ignoriert oder führt zu einem Fehler. Zwei Dinge müssen dabei
 * wirklich umgeschrieben werden, nicht nur weggelassen:
 *
 *   1. Zod schreibt nullable als `type: ["string", "null"]`.
 *      Gemini will `type: "string", nullable: true`.
 *   2. Verweise (`$ref`, `$defs`) versteht Gemini nicht. Zod 4 kann sie auf
 *      Wunsch direkt einsetzen, deshalb wird das beim Erzeugen abgeschaltet.
 *
 * Zod 4 bringt die JSON-Schema-Ausgabe selbst mit. Eine zusätzliche
 * Abhängigkeit ist dafür nicht nötig.
 */
import { z } from "zod";

/** Schlüssel, die Gemini nicht kennt und die entfernt werden. */
const UNSUPPORTED = new Set([
  "$schema",
  "$ref",
  "$defs",
  "definitions",
  "additionalProperties",
  "default",
  "const",
  "anyOf",
  "oneOf",
  "allOf",
  "not",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "patternProperties",
  "propertyNames",
  "prefixItems",
]);

type Json = Record<string, unknown>;

function convert(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(convert);
  if (node === null || typeof node !== "object") return node;

  const input = node as Json;
  const out: Json = {};

  for (const [key, value] of Object.entries(input)) {
    if (UNSUPPORTED.has(key)) continue;

    if (key === "type" && Array.isArray(value)) {
      // ["string", "null"] wird zu type: "string" plus nullable: true
      const types = value.filter((t) => t !== "null");
      if (types.length > 1) {
        // Mehrere echte Typen heisst: eine Vereinigung. Den ersten zu nehmen
        // waere eine stillschweigend falsche Uebersetzung, deshalb lieber laut
        // scheitern.
        throw new Error(
          `Das Schema erlaubt mehrere Typen (${types.join(", ")}). Gemini kann das ` +
            "nicht abbilden. Feld auf einen Typ festlegen und bei Bedarf nullable verwenden.",
        );
      }
      if (value.includes("null")) out.nullable = true;
      out.type = types[0];
      continue;
    }

    out[key] = convert(value);
  }

  // Reihenfolge festhalten. Ohne sie ordnet Gemini die Felder beliebig an,
  // was die Ausgabe schwerer lesbar und Diffs unruhig macht.
  if (out.type === "object" && out.properties && typeof out.properties === "object") {
    out.propertyOrdering = Object.keys(out.properties as Json);
  }

  return out;
}

/**
 * Erzeugt das Gemini-Schema aus einem Zod-Schema.
 *
 * Wirft, wenn das Zod-Schema Konstrukte enthält, die Gemini nicht abbilden kann.
 * Besser ein Fehler beim Bauen als eine stillschweigend falsche Ausgabe.
 */
export function geminiSchema(schema: z.ZodType): object {
  const json = z.toJSONSchema(schema, {
    // Verweise direkt einsetzen statt auf $defs zu zeigen.
    reused: "inline",
  }) as Json;

  const raw = JSON.stringify(json);
  if (raw.includes('"anyOf"') || raw.includes('"oneOf"')) {
    throw new Error(
      "Das Schema enthält eine unterschiedene Vereinigung (z.discriminatedUnion). " +
        "Gemini kann das nicht abbilden. Flach ziehen und stattdessen nullable verwenden.",
    );
  }

  return convert(json) as object;
}
