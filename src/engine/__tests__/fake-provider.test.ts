/**
 * Tests fuer den Fake-Anbieter.
 *
 * Er ist Testwerkzeug, aber er liegt im Produktivcode. Deshalb wird er selbst
 * geprueft: liefert er falsche Zustaende oder Belege, die nicht im Transkript
 * stehen, dann schlaegt der Browsertest aus dem falschen Grund fehl und
 * verdeckt einen echten Fehler.
 */
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { fakeProvider } from "../providers/fake";
import { splitReplyAndState } from "../simulation";
import { STATE_TAG_OPEN } from "../prompts";

const Schema = z.object({
  findings: z.array(
    z.object({
      skill_id: z.string(),
      principle_id: z.string(),
      observation: z.string(),
      quote: z.string(),
      next_step: z.string(),
      confidence: z.enum(["low", "medium", "high"]),
      score: z.number(),
      replay_from_turn: z.number().nullable(),
    }),
  ),
});

const turns = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ role: "user" as const, content: `Beitrag ${i}` }));

const signal = new AbortController().signal;

describe("fakeProvider.streamTurn", () => {
  it("liefert Text und einen anhaengten Zustandsblock", async () => {
    const chunks: string[] = [];
    const raw = await fakeProvider().streamTurn({
      system: "egal",
      history: turns(1),
      onText: (d) => chunks.push(d),
    });
    expect(chunks.join("")).toBe(raw);
    expect(raw).toContain(STATE_TAG_OPEN);
  });

  it("gibt den Text in Stuecken aus, damit der Stromfilter Arbeit hat", async () => {
    const chunks: string[] = [];
    await fakeProvider().streamTurn({ system: "", history: turns(1), onText: (d) => chunks.push(d) });
    expect(chunks.length).toBeGreaterThan(2);
  });

  it("laesst Interesse und Geduld ueber die Zuege fallen", async () => {
    const werte: number[] = [];
    for (let n = 1; n <= 4; n++) {
      const raw = await fakeProvider().streamTurn({ system: "", history: turns(n), onText: () => {} });
      werte.push(splitReplyAndState(raw).state.interest as number);
    }
    expect(werte).toEqual([...werte].sort((a, b) => b - a));
    expect(werte.at(-1)!).toBeLessThan(werte[0]);
  });

  it("beendet das Gespraech am Ende der Textbausteine", async () => {
    const raw = await fakeProvider().streamTurn({ system: "", history: turns(5), onText: () => {} });
    expect(splitReplyAndState(raw).state.ends_conversation).toBe(true);
  });
});

describe("fakeProvider.evaluate", () => {
  const system = "# Zu bewertende Fähigkeiten\n## S1 Zuhören\nBeschreibung\n\n## S2 Fragen\nMehr";
  const prompt = "[0] NUTZER: Ganz schön voll hier.\n[1] FIGUR: Ja.\n[2] NUTZER: Was machen Sie?";

  it("zitiert woertlich aus dem Transkript", async () => {
    const out = await fakeProvider().evaluate({ signal, system, prompt, schema: Schema });
    for (const f of out.findings) expect(prompt).toContain(f.quote);
  });

  it("verwendet die Faehigkeits-IDs aus dem Systemprompt", async () => {
    // Sonst filtert evaluateSession alles weg und der Browsertest sieht
    // faelschlich "keine Befunde".
    const out = await fakeProvider().evaluate({ signal, system, prompt, schema: Schema });
    for (const f of out.findings) expect(["S1", "S2"]).toContain(f.skill_id);
  });

  it("sagt in der Beobachtung, dass es eine Testantwort ist", async () => {
    const out = await fakeProvider().evaluate({ signal, system, prompt, schema: Schema });
    expect(out.findings[0].observation).toMatch(/Fake|Test/);
  });
});
