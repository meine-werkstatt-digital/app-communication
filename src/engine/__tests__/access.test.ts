import { describe, expect, it } from "vitest";
import { accessToken, matchesCode } from "@/lib/access";

describe("accessToken", () => {
  it("gibt nie den Code selbst zurück", async () => {
    const token = await accessToken("geheim123");
    expect(token).not.toContain("geheim123");
    expect(token).toMatch(/^[0-9a-f]{64}$/);
  });

  it("ist für denselben Code stabil", async () => {
    expect(await accessToken("abc")).toBe(await accessToken("abc"));
  });

  it("unterscheidet verschiedene Codes", async () => {
    expect(await accessToken("abc")).not.toBe(await accessToken("abd"));
  });
});

describe("matchesCode", () => {
  it("erkennt den richtigen Code", async () => {
    expect(await matchesCode("geheim123", "geheim123")).toBe(true);
  });

  it("weist falsche Codes ab, auch bei anderer Länge", async () => {
    expect(await matchesCode("falsch", "geheim123")).toBe(false);
    expect(await matchesCode("", "geheim123")).toBe(false);
    expect(await matchesCode("geheim1234", "geheim123")).toBe(false);
  });
});
