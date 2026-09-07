import { describe, expect, it } from "vitest";
import { machineFindings } from "../evaluation";
import type { Turn } from "../metrics";

const t = (speaker: "user" | "persona", content: string): Turn => ({ speaker, content });

describe("machineFindings", () => {
  it("meldet Boomerasking als feststehende Tatsache an das Modell", () => {
    const findings = machineFindings([
      t("user", "Wie war Ihr Wochenende?"),
      t("persona", "Ruhig, ich war mit den Kindern im Garten."),
      t("user", "Meins war großartig, ich war nämlich auf einem Konzert."),
    ]);
    expect(findings.join(" ")).toContain("Boomerasking erkannt");
  });

  it("sagt ausdrücklich, wenn keine Frage gestellt wurde", () => {
    const findings = machineFindings([t("user", "Alles klar."), t("persona", "Ja.")]);
    expect(findings.join(" ")).toContain("keine Frage gestellt");
  });

  it("warnt bei zu wenigen Beiträgen vor belastbaren Aussagen", () => {
    const findings = machineFindings([t("user", "Hallo, wie geht es?"), t("persona", "Gut.")]);
    expect(findings.join(" ")).toContain("confidence entsprechend niedrig");
  });

  it("nennt Redeanteil und Selbstoffenbarung in Prozent", () => {
    const joined = machineFindings([
      t("user", "Ich mache das seit zehn Jahren."),
      t("persona", "Interessant."),
    ]).join(" ");
    expect(joined).toMatch(/Redeanteil des Nutzers: \d+ Prozent/);
    expect(joined).toMatch(/\d+ Prozent der Nutzerbeiträge/);
  });
});
