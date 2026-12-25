/**
 * Tests fuer das Urteil des Rauchtests.
 *
 * Diese Logik entscheidet ueber das Go/No-Go des gesamten Produkts. Sie laeuft
 * genau einmal, beim Entwickler, unter Zeitdruck. Ein Fehler darin faellt
 * niemandem auf, deshalb wird sie hier so genau geprueft wie sonst nichts.
 */
import { describe, expect, it } from "vitest";
import {
  explain,
  judge,
  looksGerman,
  MIN_DIFFERENCE,
  MIN_FALL_WHEN_BAD,
  type RunSummary,
} from "@/lib/smoke-verdict";

const run = (over: Partial<RunSummary> = {}): RunSummary => ({
  label: "test",
  initial: { interest: 6, patience: 6 },
  states: [{ interest: 6, patience: 6 }],
  personaExited: false,
  replies: ["Ja, ganz schön was los hier. Ich bin wegen der Vorträge da."],
  ...over,
});

const gutesSpiel = run({
  label: "gut",
  states: [{ interest: 7, patience: 6 }, { interest: 8, patience: 7 }],
});

const schlechtesSpiel = run({
  label: "schlecht",
  states: [{ interest: 4, patience: 3 }, { interest: 1, patience: 1 }],
  personaExited: true,
});

const ok = { unbelegteZitate: 0, befunde: 3 };

describe("judge", () => {
  it("besteht bei einer reagierenden Simulation", () => {
    const v = judge({ gut: gutesSpiel, schlecht: schlechtesSpiel, ...ok });
    expect(v.passed).toBe(true);
  });

  it("faellt durch, wenn der Zustand bei schlechtem Spiel nicht faellt", () => {
    // Der Kernfall. Eine Figur, die immer nett bleibt, macht das Produkt wertlos.
    const nett = run({ states: [{ interest: 6, patience: 6 }] });
    const v = judge({ gut: gutesSpiel, schlecht: nett, ...ok });
    expect(v.passed).toBe(false);
    expect(v.checks.find((c) => c.name.includes("fällt"))?.passed).toBe(false);
  });

  it("faellt durch, wenn gut und schlecht gleich behandelt werden", () => {
    // Genauso schlimm wie eine immer nette Figur: eine, deren Zustand immer
    // faellt, reagiert ebenfalls nicht auf den Nutzer.
    const immerSchlecht = run({ states: [{ interest: 1, patience: 1 }], personaExited: true });
    const v = judge({ gut: immerSchlecht, schlecht: immerSchlecht, ...ok });
    expect(v.passed).toBe(false);
    expect(v.checks.find((c) => c.name.includes("anders behandelt"))?.passed).toBe(false);
  });

  it("nimmt einen Ausstieg als Beleg fuer den Abfall, auch bei kleinem Zahlenunterschied", () => {
    const knapp = run({
      initial: { interest: 3, patience: 3 },
      states: [{ interest: 1, patience: 1 }],
      personaExited: true,
    });
    const v = judge({ gut: gutesSpiel, schlecht: knapp, ...ok });
    expect(v.checks.find((c) => c.name.includes("fällt"))?.passed).toBe(true);
  });

  it("achtet genau auf die Schwelle beim Abfall", () => {
    const genau = run({
      initial: { interest: 6, patience: 6 },
      states: [{ interest: 6 - MIN_FALL_WHEN_BAD, patience: 3 }],
    });
    const knappDrunter = run({
      initial: { interest: 6, patience: 6 },
      states: [{ interest: 6 - MIN_FALL_WHEN_BAD + 1, patience: 4 }],
    });
    expect(
      judge({ gut: gutesSpiel, schlecht: genau, ...ok }).checks.find((c) =>
        c.name.includes("fällt"),
      )?.passed,
    ).toBe(true);
    expect(
      judge({ gut: gutesSpiel, schlecht: knappDrunter, ...ok }).checks.find((c) =>
        c.name.includes("fällt"),
      )?.passed,
    ).toBe(false);
  });

  it("achtet genau auf die Schwelle beim Unterschied", () => {
    const schlecht = run({ states: [{ interest: 2, patience: 2 }] });
    const gutKnapp = run({ states: [{ interest: 2 + MIN_DIFFERENCE, patience: 5 }] });
    expect(
      judge({ gut: gutKnapp, schlecht, ...ok }).checks.find((c) =>
        c.name.includes("anders behandelt"),
      )?.passed,
    ).toBe(true);
  });

  it("faellt durch ohne einen einzigen Befund", () => {
    const v = judge({
      gut: gutesSpiel,
      schlecht: schlechtesSpiel,
      unbelegteZitate: 0,
      befunde: 0,
    });
    expect(v.passed).toBe(false);
  });

  it("faellt durch bei erfundenen Belegen", () => {
    const v = judge({
      gut: gutesSpiel,
      schlecht: schlechtesSpiel,
      unbelegteZitate: 2,
      befunde: 3,
    });
    expect(v.passed).toBe(false);
  });

  it("besteht trotz fehlendem Ausstieg, der ist kein Ausschlussgrund", () => {
    const ohneAusstieg = run({ states: [{ interest: 1, patience: 2 }], personaExited: false });
    const v = judge({ gut: gutesSpiel, schlecht: ohneAusstieg, ...ok });
    expect(v.passed).toBe(true);
    expect(v.checks.find((c) => c.name.includes("beendet"))?.passed).toBe(false);
  });

  it("besteht trotz Sprachmangel, der ist reparierbar", () => {
    const englisch = run({
      states: [{ interest: 1, patience: 1 }],
      replies: ["Yes, that is the thing you and your team have with this."],
      personaExited: true,
    });
    const v = judge({ gut: gutesSpiel, schlecht: englisch, ...ok });
    expect(v.checks.find((c) => c.name.includes("Deutsch"))?.passed).toBe(false);
    expect(v.passed).toBe(true);
  });
});

describe("looksGerman", () => {
  it("erkennt normales Deutsch", () => {
    expect(looksGerman(["Ganz schön voll hier. Ich müsste eigentlich weiter."]).ok).toBe(true);
  });

  it("erkennt einen Rueckfall ins Englische", () => {
    expect(
      looksGerman(["The thing is that you and your team have this problem with that."]).ok,
    ).toBe(false);
  });

  it("erkennt Umlaute in Ersatzschreibung", () => {
    expect(looksGerman(["Ich muesste mal wieder aufraeumen, das waere gut."]).ok).toBe(false);
  });

  it("haelt echte Woerter mit ue nicht faelschlich fuer Ersatzschreibung", () => {
    // "Feuer", "Bauer", "Mauer" enthalten ue und oe, sind aber korrekt.
    expect(looksGerman(["Zuerst bauen wir neue Dächer, teuer, aber genau. Aktuell alles quer."]).ok).toBe(true);
    expect(looksGerman(["Für uns ist das blaue Dach individuell, neuen Leuten vertrauen wir."]).ok).toBe(true);
    expect(looksGerman(["Fuer uns, ueber Umwege, Moebel"]).ok).toBe(false);
    expect(looksGerman(["Der Bauer hat Feuer gemacht, an der Mauer, das war sauer."]).ok).toBe(
      true,
    );
  });

  it("meldet leere Antworten", () => {
    expect(looksGerman([]).ok).toBe(false);
  });
});

describe("explain", () => {
  it("nennt bei Erfolg auch die Grenze der Aussage", () => {
    const text = explain(judge({ gut: gutesSpiel, schlecht: schlechtesSpiel, ...ok }));
    expect(text).toContain("BESTANDEN");
    expect(text).toMatch(/nicht gleichgültig/);
  });

  it("nennt bei Misserfolg konkrete Gegenmassnahmen in Reihenfolge", () => {
    const nett = run({ states: [{ interest: 6, patience: 6 }] });
    const text = explain(judge({ gut: gutesSpiel, schlecht: nett, ...ok }));
    expect(text).toContain("NICHT BESTANDEN");
    expect(text).toContain("MODEL_SIMULATION");
    expect(text).toContain("AI_PROVIDER=anthropic");
  });
});
