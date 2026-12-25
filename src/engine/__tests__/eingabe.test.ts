import { describe, expect, it } from "vitest";
import { checkMessage } from "@/lib/conversation-limits";
import { klartext, MAX_FELD, zuLang } from "@/lib/eingabe";

describe("klartext", () => {
  it("entfernt unsichtbare Steuerzeichen, die Postgres ablehnt", () => {
    expect(klartext("aus\u0000 dem\u000B PDF\u007F")).toBe("aus dem PDF");
  });

  it("lässt Umbrüche, Tabulator, Umlaute und Emojis stehen", () => {
    expect(klartext("  Grüße\n\tan 😀  ")).toBe("Grüße\n\tan 😀");
  });

  it("macht aus fehlenden Werten einen leeren Text", () => {
    expect(klartext(null)).toBe("");
    expect(klartext(undefined)).toBe("");
  });

  it("gilt auch im Gespräch, ein Beitrag nur aus Steuerzeichen ist leer", () => {
    expect(checkMessage("Guten\u0000 Tag")).toEqual({ ok: true, message: "Guten Tag" });
    expect(checkMessage("\u0000").ok).toBe(false);
  });

  it("nennt bei zu langem Text die Grenze, statt still zu kürzen", () => {
    expect(zuLang("x".repeat(MAX_FELD))).toBeNull();
    expect(zuLang("x".repeat(MAX_FELD + 1))).toContain("2001");
  });
});
