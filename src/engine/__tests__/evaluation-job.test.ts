/**
 * Tests fuer die Auftragslogik der Bewertung.
 *
 * `interpretJob` ist die Stelle, die entscheidet, was der Nutzer sieht. Sie ist
 * bewusst eine reine Funktion, damit genau das ohne Datenbank pruefbar ist.
 */
import { describe, expect, it } from "vitest";
import { interpretJob, STALE_AFTER_MS, userMessage } from "@/lib/evaluation-job";

const job = (over: Partial<Parameters<typeof interpretJob>[0] & object> = {}) => ({
  status: "running",
  error: null,
  findingCount: null,
  startedAt: new Date("2026-09-15T10:00:00Z"),
  ...over,
});

const now = new Date("2026-09-15T10:00:30Z");

describe("interpretJob", () => {
  it("meldet ohne Auftrag und ohne Befunde: nichts los", () => {
    expect(interpretJob(null, false, now).status).toBe("none");
  });

  it("meldet einen laufenden Auftrag als laufend", () => {
    expect(interpretJob(job(), false, now).status).toBe("running");
  });

  it("meldet vorhandene Befunde als fertig, egal was im Auftrag steht", () => {
    // Der haeufigste Fall nach einem Neuladen: die Befunde stehen, die
    // Auftragszeile wurde nicht mehr aktualisiert.
    expect(interpretJob(job({ status: "running" }), true, now).status).toBe("done");
  });

  it("meldet auch ohne Auftragszeile fertig, wenn Befunde da sind", () => {
    expect(interpretJob(null, true, now).status).toBe("done");
  });

  it("meldet einen fertigen Auftrag ohne Befunde als fertig mit null", () => {
    // Gueltiger Ausgang: kein belegbarer Befund. Kein Fehler.
    const state = interpretJob(job({ status: "done", findingCount: 0 }), false, now);
    expect(state).toEqual({ status: "done", error: null, count: 0 });
  });

  it("reicht die Fehlermeldung eines gescheiterten Auftrags durch", () => {
    const state = interpretJob(job({ status: "failed", error: "Kontingent erschöpft." }), false, now);
    expect(state.status).toBe("failed");
    expect(state.error).toBe("Kontingent erschöpft.");
  });

  it("erklaert einen zu lange laufenden Auftrag fuer abgebrochen", () => {
    // Sonst dreht die Seite ewig, wenn die Funktionslaufzeit den Prozess
    // mitten in der Arbeit beendet hat.
    const spaet = new Date(job().startedAt.getTime() + STALE_AFTER_MS + 1000);
    const state = interpretJob(job(), false, spaet);
    expect(state.status).toBe("failed");
    expect(state.error).toMatch(/abgebrochen/);
  });

  it("laesst einen Auftrag knapp unter der Grenze laufen", () => {
    const knapp = new Date(job().startedAt.getTime() + STALE_AFTER_MS - 1000);
    expect(interpretJob(job(), false, knapp).status).toBe("running");
  });

  it("erklaert einen abgelaufenen Auftrag nicht fuer abgebrochen, wenn Befunde da sind", () => {
    const spaet = new Date(job().startedAt.getTime() + STALE_AFTER_MS + 1000);
    expect(interpretJob(job(), true, spaet).status).toBe("done");
  });
});

describe("userMessage", () => {
  it("uebersetzt einen fehlenden Key", () => {
    expect(userMessage(new Error("GEMINI_API_KEY fehlt."))).toMatch(/API-Key/);
  });

  it("uebersetzt ein erschoepftes Kontingent", () => {
    expect(userMessage(new Error("429 RESOURCE_EXHAUSTED"))).toMatch(/Kontingent/);
  });

  it("uebersetzt ein abgeschaltetes Modell", () => {
    expect(userMessage(new Error("models/foo is not available"))).toMatch(/npm run check/);
  });

  it("uebersetzt eine zurueckgehaltene Antwort", () => {
    expect(userMessage(new Error("Das Modell hat die Antwort zurückgehalten (Bewertung)."))).toMatch(
      /zurückgehalten/,
    );
  });

  it("reicht einen unbekannten Fehler durch, statt ihn zu verschlucken", () => {
    expect(userMessage(new Error("Verbindung abgelehnt"))).toContain("Verbindung abgelehnt");
  });
});
