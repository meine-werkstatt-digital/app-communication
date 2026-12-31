import { describe, expect, it } from "vitest";
import { klartext, MAX_FELD, nurLeer, zuLang } from "@/lib/eingabe";

describe("klartext", () => {
  it("entfernt unsichtbare Steuerzeichen", () => {
    expect(klartext("aus\u0000 dem\u000B PDF\u007F")).toBe("aus dem PDF");
  });

  it("lässt Umbrüche, Tabulator, Umlaute und Emojis stehen", () => {
    expect(klartext("  Grüße\n\tan 😀  ")).toBe("Grüße\n\tan 😀");
  });

  it("zählt einen Umbruch als ein Zeichen, auch wenn der Browser zwei schickt", () => {
    expect(klartext("eins\r\nzwei\r\n\r\nvier")).toBe("eins\nzwei\n\nvier");
  });

  it("macht aus fehlenden Werten einen leeren Text", () => {
    expect(klartext(null)).toBe("");
    expect(klartext(undefined)).toBe("");
  });

  it("nennt bei zu langem Text die Grenze, statt still zu kürzen", () => {
    expect(zuLang("x".repeat(MAX_FELD))).toBeNull();
    expect(zuLang("x".repeat(MAX_FELD + 1))).toContain("2001");
  });

  it("erklärt ein Feld voller Leerzeichen, ein leeres nicht", () => {
    expect(nurLeer("  \t ")).toContain("Leerzeichen");
    expect(nurLeer("")).toBeNull();
    expect(nurLeer(" ja ")).toBeNull();
  });
});
