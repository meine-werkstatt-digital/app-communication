/**
 * Tests fuer die Auftragslogik der Bewertung.
 *
 * `interpretJob` ist die Stelle, die entscheidet, was der Nutzer sieht. Sie ist
 * bewusst eine reine Funktion, damit genau das ohne Datenbank pruefbar ist.
 */
import { describe, expect, it } from "vitest";
import { DrizzleQueryError } from "drizzle-orm";
import { z } from "zod";
import { interpretJob, scrub, STALE_AFTER_MS, userMessage } from "@/lib/evaluation-job";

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

describe("scrub", () => {
  it("entfernt eine Verbindungszeichenfolge mit Zugangsdaten", () => {
    const raus = scrub("connect failed: postgres://app:geheim@db.example.com:5432/training");
    expect(raus).not.toContain("geheim");
    expect(raus).not.toContain("db.example.com");
  });

  it("entfernt einen Google-Schluessel", () => {
    expect(scrub("401 for key AIzaSyC7xQfakefakefake123")).not.toContain("AIzaSy");
  });

  it("entfernt einen Anthropic-Schluessel", () => {
    expect(scrub("bad key sk-ant-api03-fakefakefake")).not.toContain("sk-ant");
  });

  it("entfernt einen Schluessel aus einer Adresse", () => {
    expect(scrub("GET https://api.example.com/v1?key=abcdef123456 failed")).not.toContain(
      "abcdef123456",
    );
  });

  it("laesst eine harmlose Meldung stehen", () => {
    // Verschlucken kostet bei der Fehlersuche mehr, als es einbringt.
    expect(scrub("Verbindung abgelehnt")).toBe("Verbindung abgelehnt");
  });

  it("begrenzt die Laenge", () => {
    expect(scrub("x".repeat(2000)).length).toBe(500);
  });
});

describe("userMessage bei einem Datenbankfehler", () => {
  it("zeigt weder Abfrage noch Werte, sonst stünde der verdeckte Zustand im Browser", () => {
    const werte = ["ses_1", "Mein Kontingent, 429", '{"mood":7}'];
    for (const error of [
      new DrizzleQueryError("insert into session_turns", werte, new Error("ECONNREFUSED")),
      new Error(`Failed query: insert into session_turns\nparams: ${werte}`),
      new Error("D1_ERROR: UNIQUE constraint failed: insert mood 429: SQLITE_CONSTRAINT"),
    ]) {
      const text = userMessage(error, "antwort");
      expect(text).toMatch(/Datenbank/);
      expect(text).not.toMatch(/insert|mood|429/);
    }
  });
});

describe("userMessage mit unbekanntem Fehler", () => {
  it("reicht die Meldung durch, aber ohne Zugangsdaten", () => {
    const text = userMessage(new Error("write failed on postgres://app:geheim@host/db"));
    expect(text).toContain("gescheitert");
    expect(text).not.toContain("geheim");
  });
});

describe("userMessage für einen Gesprächszug", () => {
  it("spricht von der Antwort der Figur, nicht von der Bewertung", () => {
    expect(userMessage(new Error("kaputt"), "antwort")).toMatch(/^Die Antwort der Figur/);
    expect(userMessage(new Error("SAFETY"), "antwort")).toMatch(/Formuliere den Beitrag anders/);
  });
});

describe("userMessage bei gestörtem Anbieter", () => {
  it("übersetzt Überlastung und fehlende Verbindung", () => {
    expect(userMessage(new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}'))).toMatch(/überlastet/);
    expect(userMessage(new Error("fetch failed"))).toMatch(/nicht erreichbar/);
  });

  it("übersetzt halbe Antworten und Schweigen, statt den Programmfehler zu zeigen", () => {
    let halb: unknown;
    try {
      JSON.parse('{"findings":[{"obs');
    } catch (error) {
      halb = error;
    }
    expect(userMessage(halb)).toMatch(/unvollständig/);
    expect(userMessage(z.object({ a: z.string() }).safeParse({}).error)).toMatch(/unvollständig/);
    expect(userMessage(new DOMException("The operation was aborted due to timeout", "TimeoutError"))).toMatch(
      /antwortet nicht/,
    );
  });
});
