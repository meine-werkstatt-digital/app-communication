import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/knowledge/load";
import { naechsteFigur } from "@/lib/training";
import {
  auftakt,
  auswertung,
  beendetVon,
  gemischt,
  istAltesGespraech,
  istAnfangVon,
  offenerSchritt,
  passtZu,
  verlauf,
  wegAus,
  zuege,
  type DialogSteps,
} from "../dialog";

const option = (id: string, effect: "strong" | "ok" | "weak" | "break", ziel: object) => ({
  id,
  effect,
  text: `Text ${id}`,
  reply: `Reaktion ${id}`,
  why: `Warum ${id}`,
  ...ziel,
});

const steps: DialogSteps = {
  a: {
    scene: "Lage",
    line: "Satz",
    skill: "M1",
    principle: "P1",
    tip: "Tipp a",
    options: [option("a1", "strong", { next: "b" }), option("a2", "weak", { next: "b" }), option("a3", "break", { end: "persona" })],
  },
  b: {
    skill: "M2",
    principle: "P2",
    tip: "Tipp b",
    options: [option("b1", "strong", { end: "user" }), option("b2", "ok", { end: "user" })],
  },
};

const schrittA = steps.a!;

const gespeichert = (weg: string[]) =>
  verlauf(steps, weg).map((b) => ({ speaker: b.speaker, content: b.content, optionId: b.optionId ?? null }));

describe("Der Weg durch ein Gespräch", () => {
  it("führt von Wahl zu Wahl bis zum Ende", () => {
    expect(offenerSchritt(steps, [])?.id).toBe("a");
    expect(offenerSchritt(steps, ["a1"])?.id).toBe("b");
    expect(offenerSchritt(steps, ["a1", "b1"])).toBeNull();
    expect(beendetVon(steps, ["a1"])).toBeNull();
    expect(beendetVon(steps, ["a1", "b1"])).toBe("user");
    expect(beendetVon(steps, ["a3"])).toBe("persona");
  });

  it("lehnt unmögliche Wege ab", () => {
    for (const weg of [["x"], ["b1"], ["a1", "a1"], ["a3", "b1"], ["a1", "b1", "b2"], ["__proto__"]]) {
      expect(zuege(steps, weg), weg.join()).toBeNull();
    }
  });

  it("erzählt den Verlauf in der richtigen Reihenfolge, und Längeres hängt nur an", () => {
    expect(auftakt(steps, []).map((b) => b.speaker)).toEqual(["scene", "persona"]);
    const kurz = verlauf(steps, ["a1"]);
    expect(kurz.map((b) => b.content)).toEqual(["Lage", "Satz", "Text a1", "Reaktion a1"]);
    expect(verlauf(steps, ["a1", "b2"]).slice(0, kurz.length)).toEqual(kurz);
  });

  it("erkennt den gemeinsamen Anfang zweier Wege", () => {
    expect(istAnfangVon([], ["a1"])).toBe(true);
    expect(istAnfangVon(["a1"], ["a1", "b1"])).toBe(true);
    expect(istAnfangVon(["a2"], ["a1", "b1"])).toBe(false);
    expect(istAnfangVon(["a1", "b1"], ["a1"])).toBe(false);
  });
});

describe("Gespeicherte Gespräche", () => {
  it("lassen sich fortsetzen, auch nach einem Replay ab der ersten Antwort", () => {
    expect(wegAus(gespeichert(["a1", "b1"]))).toEqual(["a1", "b1"]);
    expect(passtZu(steps, gespeichert(["a1"]))).toBe(true);
    expect(passtZu(steps, gespeichert(["a1"]).slice(0, 2))).toBe(true);
    expect(passtZu(steps, [])).toBe(true);
  });

  it("passen nicht mehr, wenn der Dialog umgebaut wurde", () => {
    const ohneA1 = { ...steps, a: { ...schrittA, options: schrittA.options.slice(1) } };
    expect(passtZu(ohneA1, gespeichert(["a1"]))).toBe(false);
    const ohneLage = { ...steps, a: { ...schrittA, scene: undefined } };
    expect(passtZu(ohneLage, gespeichert(["a1"]))).toBe(false);
  });

  it("aus der Zeit der freien Gespräche werden erkannt", () => {
    const frei = [
      { speaker: "user", content: "Hallo", optionId: null },
      { speaker: "persona", content: "Tag", optionId: null },
    ];
    expect(istAltesGespraech(frei)).toBe(true);
    expect(istAltesGespraech(gespeichert(["a1"]))).toBe(false);
    expect(istAltesGespraech([])).toBe(false);
  });
});

describe("gemischt", () => {
  it("bleibt beim Neuladen gleich und verliert nichts", () => {
    const { options } = schrittA;
    expect(gemischt(options, "x")).toEqual(gemischt(options, "x"));
    expect(new Set(gemischt(options, "x"))).toEqual(new Set(options));
  });

  it("stellt die beste Antwort nicht immer an dieselbe Stelle", () => {
    const plaetze = [0, 0, 0];
    for (let i = 0; i < 300; i++) {
      const platz = gemischt(schrittA.options, `ses_${i}:a`).findIndex((o) => o.effect === "strong");
      plaetze[platz] = (plaetze[platz] ?? 0) + 1;
    }
    for (const n of plaetze) expect(n).toBeGreaterThan(60);
  });
});

describe("auswertung", () => {
  const alle = new Set(["M1", "M2"]);

  it("belegt je Fähigkeit mit der schwächsten Wahl, wörtlich aus dem Gespräch", () => {
    const [m1, m2] = auswertung(steps, ["a2", "b1"], alle);
    expect(m1).toMatchObject({
      skillId: "M1",
      quote: "Text a2",
      observation: "Warum a2",
      nextStep: "Tipp a",
      alternative: "Text a1",
    });
    expect(verlauf(steps, ["a2", "b1"])[m1?.replayFromTurn as number]?.content).toBe("Text a2");
    // Stark gewählt: dann gibt es nichts zu verbessern und nichts neu zu spielen.
    expect(m2).toMatchObject({ skillId: "M2", alternative: null, replayFromTurn: null });
    expect(m2?.score).toBeGreaterThan(m1?.score ?? Infinity);
  });

  it("lässt nicht bewertete Fähigkeiten aus", () => {
    expect(auswertung(steps, ["a1", "b1"], new Set(["M2"])).map((b) => b.skillId)).toEqual(["M2"]);
  });
});

describe("naechsteFigur", () => {
  it("nimmt die am seltensten gespielte", () => {
    expect(naechsteFigur(["x", "y"], ["x"], () => 0)).toBe("y");
    expect(naechsteFigur(["x", "y"], ["x", "y"], () => 0.99)).toBe("y");
    expect(naechsteFigur(["x"], ["x", "x"])).toBe("x");
  });

  it("sagt es, wenn ein Szenario keine Figur hat, statt undefined zu liefern", () => {
    expect(naechsteFigur([], ["x"])).toBeNull();
  });
});

/** Alle möglichen Wege durch jedes echte Gespräch, also alles, was ein Nutzer tun kann. */
describe("Die Wissensbasis", () => {
  const k = loadKnowledge();
  const bewertet = new Set(k.skills.filter((s) => s.mvp_scored).map((s) => s.id));

  it("hat ein Gespräch für jedes Szenario mit jeder seiner Figuren", () => {
    const soll = k.scenarios.flatMap((s) => s.persona_ids.map((p) => `${s.id}:${p}`)).sort();
    expect(k.dialogs.map((d) => `${d.scenario}:${d.persona}`).sort()).toEqual(soll);
    expect(new Set(k.dialogs.map((d) => d.scenario)).size).toBe(26);
    expect(new Set(k.dialogs.map((d) => d.persona)).size).toBe(17);
  });

  it.each(k.dialogs.map((d) => [`${d.scenario} mit ${d.persona}`, d.steps] as const))(
    "%s: jeder Weg endet, lässt sich speichern und auswerten",
    (_name, echte) => {
      let wege = 0;
      const gehe = (weg: string[]) => {
        const schritt = offenerSchritt(echte, weg);
        const beitraege = verlauf(echte, weg);
        const turns = beitraege.map((b) => ({ ...b, optionId: b.optionId ?? null }));
        expect(passtZu(echte, turns)).toBe(true);
        if (schritt) return schritt.options.forEach((o) => gehe([...weg, o.id]));
        wege++;
        expect(beendetVon(echte, weg)).not.toBeNull();
        for (const befund of auswertung(echte, weg, bewertet)) {
          expect(beitraege.some((b) => b.speaker === "user" && b.content === befund.quote)).toBe(true);
          if (befund.replayFromTurn !== null) {
            expect(beitraege[befund.replayFromTurn]?.content).toBe(befund.quote);
          }
        }
      };
      gehe([]);
      expect(wege).toBeGreaterThan(3);
    },
  );
});
