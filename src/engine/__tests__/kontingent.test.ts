import { describe, expect, it } from "vitest";
import { grenzeProTag, STANDARD_PRO_TAG } from "../../lib/kontingent";

describe("Tagesgrenze für die KI", () => {
  it("gilt von selbst, sobald eine echte KI läuft", () => {
    expect(grenzeProTag({}, false)).toBe(STANDARD_PRO_TAG);
    expect(grenzeProTag({ KI_ANFRAGEN_PRO_TAG: "50" }, false)).toBe(50);
  });

  it("lässt sich nicht durch einen Tippfehler abschalten", () => {
    for (const wert of ["0", "-1", "aus", "1.5", "1e999", " "]) {
      expect(grenzeProTag({ KI_ANFRAGEN_PRO_TAG: wert }, false), wert).toBe(STANDARD_PRO_TAG);
    }
  });

  it("begrenzt den Testbetrieb nur auf ausdrückliche Ansage", () => {
    expect(grenzeProTag({}, true)).toBeNull();
    expect(grenzeProTag({ KI_ANFRAGEN_PRO_TAG: "3" }, true)).toBe(3);
  });
});
