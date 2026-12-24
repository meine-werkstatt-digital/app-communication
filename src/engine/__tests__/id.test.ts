import { describe, expect, it } from "vitest";
import { entryId } from "@/lib/id";

const daten = (felder: Record<string, string>) => {
  const formData = new FormData();
  for (const [name, wert] of Object.entries(felder)) formData.set(name, wert);
  return formData;
};

describe("entryId", () => {
  const eintrag = { vorgang: "v1", situation: "Messe" };

  it("bleibt gleich, wenn derselbe Eintrag noch einmal gesendet wird", () => {
    expect(entryId("ref", daten(eintrag))).toBe(entryId("ref", daten(eintrag)));
    expect(entryId("ref", daten(eintrag))).toMatch(/^ref_[0-9a-f]{16}$/);
  });

  it("ist neu, wenn der Text geändert wurde, damit nichts verloren geht", () => {
    expect(entryId("ref", daten(eintrag))).not.toBe(
      entryId("ref", daten({ ...eintrag, situation: "Messe, Halle 2" })),
    );
  });

  it("ist neu, wenn derselbe Text später noch einmal eingetragen wird", () => {
    expect(entryId("ref", daten(eintrag))).not.toBe(
      entryId("ref", daten({ ...eintrag, vorgang: "v2" })),
    );
  });

  it("ist ohne Vorgang zufällig", () => {
    const ohne = { situation: "Messe" };
    expect(entryId("ref", daten(ohne))).not.toBe(entryId("ref", daten(ohne)));
  });
});
