import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { scrub, userMessage } from "@/lib/ki-fehler";

describe("userMessage", () => {
  it.each([
    ["GEMINI_API_KEY fehlt.", /API-Key/],
    ["429 RESOURCE_EXHAUSTED", /Kontingent/],
    ["models/foo is not available", /npm run check/],
    ["Das Modell hat die Antwort zurückgehalten.", /Formuliere die Frage anders/],
    ["Die Antwort des Modells ist unvollständig.", /Formuliere die Frage anders/],
    ['{"error":{"code":503,"status":"UNAVAILABLE"}}', /überlastet/],
    ["fetch failed", /nicht erreichbar/],
    ["The operation was aborted due to timeout", /antwortet nicht/],
  ])("übersetzt: %s", (roh, erwartet) => {
    expect(userMessage(new Error(roh))).toMatch(erwartet);
  });

  it("zeigt bei einem Datenbankfehler weder Abfrage noch Werte", () => {
    const werte = ["ses_1", "Meine Frage, 429"];
    for (const error of [
      new DrizzleQueryError("insert into rueckfragen", werte, new Error("ECONNREFUSED")),
      new Error(`Failed query: insert into rueckfragen\nparams: ${werte}`),
      new Error("D1_ERROR: UNIQUE constraint failed: insert 429: SQLITE_CONSTRAINT"),
    ]) {
      const text = userMessage(error);
      expect(text).toMatch(/Datenbank/);
      expect(text).not.toMatch(/insert|Frage|429/);
    }
  });

  it("reicht Unbekanntes durch, aber ohne Zugangsdaten", () => {
    const text = userMessage(new Error("write failed on postgres://app:geheim@host/db"));
    expect(text).toContain("write failed");
    expect(text).not.toContain("geheim");
  });
});

describe("scrub", () => {
  it("entfernt Schlüssel und Adressen mit Zugangsdaten", () => {
    expect(scrub("401 for key AIzaSyC7xQfakefakefake123")).not.toContain("AIzaSy");
    expect(scrub("GET https://api.example.com/v1?key=abcdef123456 failed")).not.toContain("abcdef");
  });

  it("lässt Harmloses stehen und begrenzt die Länge", () => {
    expect(scrub("Verbindung abgelehnt")).toBe("Verbindung abgelehnt");
    expect(scrub("x".repeat(2000)).length).toBe(500);
  });
});
