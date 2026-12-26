import { describe, expect, it } from "vitest";
import { gesaeubert, MAX_FRAGE, pruefeFrage } from "@/lib/frage";

describe("pruefeFrage", () => {
  it("nimmt eine gewöhnliche Frage an, ohne unsichtbare Zeichen", () => {
    expect(pruefeFrage(" Was könnte ich hier\u0000 sagen? ")).toEqual({
      ok: true,
      frage: "Was könnte ich hier sagen?",
    });
  });

  it("lehnt Leeres, zu Langes und Namen ab, bevor etwas an die KI geht", () => {
    expect(pruefeFrage("  ").ok).toBe(false);
    expect(pruefeFrage(undefined).ok).toBe(false);
    expect(pruefeFrage("x".repeat(MAX_FRAGE + 1))).toMatchObject({ ok: false });
    expect(pruefeFrage("Wie rede ich mit Herrn Müller?")).toMatchObject({ ok: false });
  });
});

describe("gesaeubert", () => {
  it("entfernt Gedankenstriche und Markdown aus der Antwort", () => {
    expect(gesaeubert("**Gut** — das passt – wirklich.")).toBe("Gut, das passt, wirklich.");
    expect(gesaeubert("## Tipp\nFrag nach 3–5 Minuten.")).toBe("Tipp\nFrag nach 3 bis 5 Minuten.");
  });

  it("lässt Bindestriche in Ruhe", () => {
    expect(gesaeubert("Der SHK-Betrieb")).toBe("Der SHK-Betrieb");
  });
});
