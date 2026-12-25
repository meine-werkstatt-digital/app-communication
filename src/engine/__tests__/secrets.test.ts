/**
 * Tests fuer den Vergleich von Geheimnissen.
 *
 * Der Zugangscode haengt daran. Er ist das Einzige, was zwischen den
 * persoenlichen Daten und dem offenen Netz steht.
 */
import { describe, expect, it } from "vitest";
import { accessToken, constantTimeEqual, matchesCode } from "@/lib/access";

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

  it.each([
    ["ein falsches Zeichen", "abc124"],
    ["andere Länge", "abc"],
    ["andere Schreibweise", "ABC123"],
    ["leer", ""],
  ])("passt nicht: %s", async (_fall, code) => {
    expect(await matchesCode(code, "abc123")).toBe(false);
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
