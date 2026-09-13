import { describe, expect, it } from "vitest";
import { z } from "zod";
import { geminiSchema } from "@/engine/providers/schema";

describe("geminiSchema", () => {
  it("übersetzt ein einfaches Objekt", () => {
    const out = geminiSchema(z.object({ a: z.string(), b: z.number() })) as Record<string, unknown>;
    expect(out.type).toBe("object");
    expect(out.required).toEqual(["a", "b"]);
  });

  it("macht aus einem Typ-Array nullable", () => {
    const out = geminiSchema(z.object({ a: z.number().nullable() })) as {
      properties: { a: { type: string; nullable?: boolean } };
    };
    expect(out.properties.a.type).toBe("number");
    expect(out.properties.a.nullable).toBe(true);
    expect(Array.isArray(out.properties.a.type)).toBe(false);
  });

  it("entfernt additionalProperties und $schema", () => {
    const raw = JSON.stringify(geminiSchema(z.object({ a: z.string() })));
    expect(raw).not.toContain("additionalProperties");
    expect(raw).not.toContain("$schema");
  });

  it("behält enum-Werte", () => {
    const out = geminiSchema(z.object({ c: z.enum(["low", "high"]) })) as {
      properties: { c: { enum: string[] } };
    };
    expect(out.properties.c.enum).toEqual(["low", "high"]);
  });

  it("behält verschachtelte Arrays von Objekten", () => {
    const out = geminiSchema(
      z.object({ items: z.array(z.object({ id: z.string(), score: z.number() })) }),
    ) as { properties: { items: { type: string; items: { properties: object } } } };
    expect(out.properties.items.type).toBe("array");
    expect(Object.keys(out.properties.items.items.properties)).toEqual(["id", "score"]);
  });

  it("hält die Feldreihenfolge fest", () => {
    const out = geminiSchema(z.object({ zuerst: z.string(), dann: z.string() })) as {
      propertyOrdering: string[];
    };
    expect(out.propertyOrdering).toEqual(["zuerst", "dann"]);
  });

  it("setzt Verweise direkt ein, statt auf $defs zu zeigen", () => {
    const inner = z.object({ x: z.string() });
    const raw = JSON.stringify(geminiSchema(z.object({ a: inner, b: inner })));
    expect(raw).not.toContain("$ref");
    expect(raw).not.toContain("$defs");
  });

  // Zod bildet eine einfache Vereinigung als Typ-Array ab, eine unterschiedene
  // als oneOf. Beide Wege muessen scheitern, sonst uebersetzt der Konverter
  // stillschweigend falsch.
  it("wirft bei einer einfachen Vereinigung", () => {
    expect(() => geminiSchema(z.object({ a: z.union([z.string(), z.number()]) }))).toThrow(
      /mehrere Typen/,
    );
  });

  it("wirft bei einer unterschiedenen Vereinigung", () => {
    const schema = z.object({
      a: z.discriminatedUnion("k", [
        z.object({ k: z.literal("x"), v: z.string() }),
        z.object({ k: z.literal("y"), n: z.number() }),
      ]),
    });
    expect(() => geminiSchema(schema)).toThrow(/Vereinigung/);
  });

  it("lässt optionale Felder zu, sie fallen nur aus required heraus", () => {
    const out = geminiSchema(z.object({ a: z.string(), b: z.string().optional() })) as {
      required: string[];
      properties: Record<string, unknown>;
    };
    expect(out.required).toEqual(["a"]);
    expect(Object.keys(out.properties)).toEqual(["a", "b"]);
  });

  it("übersetzt das echte Bewertungsschema der App", () => {
    const finding = z.object({
      skill_id: z.string(),
      principle_id: z.string(),
      observation: z.string(),
      quote: z.string(),
      next_step: z.string(),
      confidence: z.enum(["low", "medium", "high"]),
      score: z.number(),
      replay_from_turn: z.number().nullable(),
    });
    const out = geminiSchema(z.object({ findings: z.array(finding) })) as {
      properties: { findings: { items: { properties: Record<string, { nullable?: boolean }> } } };
    };
    const props = out.properties.findings.items.properties;
    expect(Object.keys(props)).toHaveLength(8);
    expect(props.replay_from_turn.nullable).toBe(true);
  });
});
