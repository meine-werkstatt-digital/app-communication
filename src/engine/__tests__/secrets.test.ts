/**
 * Tests fuer den Vergleich von Geheimnissen.
 *
 * Der Zugangscode und CRON_SECRET haengen daran. Beide sind das Einzige, was
 * zwischen den persoenlichen Daten und dem offenen Netz steht.
 */
import { describe, expect, it } from "vitest";
import { accessToken, constantTimeEqual, matchesCode, secretsMatch } from "@/lib/access";

describe("secretsMatch", () => {
  it("erkennt zwei gleiche Geheimnisse", async () => {
    expect(await secretsMatch("langes-geheimnis-123", "langes-geheimnis-123")).toBe(true);
  });

  it("weist ein falsches Geheimnis ab", async () => {
    expect(await secretsMatch("falsch", "richtig")).toBe(false);
  });

  it("weist ein Geheimnis mit anderer Laenge ab, ohne das zu verraten", async () => {
    // Beide Seiten werden gehasht, der Vergleich laeuft immer ueber 64 Zeichen.
    // Ein frueher Ausstieg wegen Laengenunterschied gibt es damit nicht.
    expect(await secretsMatch("kurz", "sehr viel laenger als kurz")).toBe(false);
  });

  it("unterscheidet Gross- und Kleinschreibung", async () => {
    expect(await secretsMatch("Geheim", "geheim")).toBe(false);
  });

  it("weist ein leeres Geheimnis gegen ein echtes ab", async () => {
    expect(await secretsMatch("", "echtes-geheimnis")).toBe(false);
  });
});

describe("accessToken", () => {
  it("gibt den Code nicht preis", async () => {
    const token = await accessToken("meinGeheimerCode");
    expect(token).not.toContain("meinGeheimerCode");
    expect(token).toHaveLength(64);
  });

  it("ist stabil", async () => {
    expect(await accessToken("abc")).toBe(await accessToken("abc"));
  });

  it("unterscheidet zwei Codes", async () => {
    expect(await accessToken("abc")).not.toBe(await accessToken("abd"));
  });
});

describe("matchesCode", () => {
  it("passt bei gleichem Code", async () => {
    expect(await matchesCode("abc123", "abc123")).toBe(true);
  });

  it("passt nicht bei falschem Code", async () => {
    expect(await matchesCode("abc124", "abc123")).toBe(false);
  });
});

describe("constantTimeEqual", () => {
  it("vergleicht gleiche Zeichenketten", () => {
    expect(constantTimeEqual("abcd", "abcd")).toBe(true);
  });

  it("vergleicht verschiedene Zeichenketten", () => {
    expect(constantTimeEqual("abcd", "abce")).toBe(false);
  });

  it("weist unterschiedliche Laengen ab", () => {
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });
});
