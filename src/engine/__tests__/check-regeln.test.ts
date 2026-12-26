/**
 * Rot und Gruen fuer den Poteto Lint-Katalog.
 *
 * Die Fundstellen entstehen erst zur Laufzeit, damit diese Datei selbst
 * den Katalog nicht ausloest.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isExampleEmail,
  isExamplePhone,
  maskSecret,
  runChecks,
  scanDashes,
  scanKundendaten,
  scanPlaceholders,
  scanSecrets,
} from "../../../scripts/check-regeln.mjs";

const googleKey = ["AIza", "SyRealLookingKeyValue1234567890"].join("");
const assignedSecret = ["super", "secret", "value", "99"].join("");
const foreignEmail = ["chef", "fremde-firma.de"].join("@");
const foreignPhone = ["0176", "44556677"].join(" ");
const enDash = "\u2013";
const emDash = "\u2014";
const markerOffen = ["[", "OFFEN", "]"].join("");
const markerUnsicher = ["[", "UNSICHER", "]"].join("");
const markerEntscheidung = ["[", "ENTSCHEIDUNG", "]"].join("");

describe("L1 Secrets", () => {
  it("meldet einen fest eingetragenen Schluessel und maskiert ihn", () => {
    const findings = scanSecrets([
      { path: "src/leak.ts", content: `const key = "${googleKey}";\n` },
    ]);
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0]?.path).toBe("src/leak.ts");
    expect(findings[0]?.line).toBe(1);
    expect(findings[0]?.masked).toBe(maskSecret(googleKey));
    expect(findings[0]?.masked).not.toContain(googleKey);
  });

  it("meldet eine Passwortzuweisung", () => {
    const findings = scanSecrets([
      {
        path: "src/leak.ts",
        content: `${["GEMINI", "API", "KEY"].join("_")}=${assignedSecret}\n`,
      },
    ]);
    expect(findings.some((f) => f.kind === "assignment")).toBe(true);
  });

  it("laesst leere Vorlagen und offensichtliche Attrappen durch", () => {
    const findings = scanSecrets([
      { path: ".dev.vars.example", content: "GEMINI_API_KEY=\nANTHROPIC_API_KEY=\n" },
      { path: "src/engine/__tests__/scrub.test.ts", content: 'scrub("AIzaSyC7xQfakefakefake123");\n' },
      { path: "src/ok.ts", content: 'const key = process.env.GEMINI_API_KEY;\n' },
      { path: "scripts/check-regeln.mjs", content: "        const password = conn[2];\n" },
      {
        path: "src/engine/__tests__/check-regeln.test.ts",
        content: '{ path: ".dev.vars.example", content: "GEMINI_API_KEY=\\nANTHROPIC_API_KEY=\\n" },\n',
      },
    ]);
    expect(findings).toEqual([]);
  });
});

describe("L2 Kundendaten", () => {
  it("meldet eine fremde E-Mail und eine fremde Telefonnummer", () => {
    const findings = scanKundendaten([
      { path: "src/fixture.ts", content: `const mail = "${foreignEmail}";\n` },
      { path: "tests/fixture.mjs", content: `const tel = "${foreignPhone}";\n` },
    ]);
    expect(findings.some((f) => f.kind === "email" && f.path === "src/fixture.ts")).toBe(true);
    expect(findings.some((f) => f.kind === "phone" && f.path === "tests/fixture.mjs")).toBe(true);
  });

  it("meldet einen Treffer auf der Sperrliste, ohne den Eintrag auszugeben", () => {
    const needle = ["SPERR", "PROBE", "XYZ"].join("-");
    const findings = scanKundendaten(
      [{ path: "src/notiz.ts", content: `const name = "${needle}";\n` }],
      { present: true, entries: [needle] },
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.kind).toBe("blocklist");
    expect(findings[0]?.masked).not.toBe(needle);
  });

  it("laesst Beispieldomains, Dummy-Nummern und Impressumsseiten durch", () => {
    expect(isExampleEmail("inhaber@beispiel.de")).toBe(true);
    expect(isExamplePhone("0171 0000000")).toBe(true);
    expect(isExamplePhone("0171 1234567")).toBe(true);
    const findings = scanKundendaten([
      { path: "src/ok.ts", content: 'const mail = "inhaber@beispiel.de";\n' },
      { path: "src/ok.ts", content: 'const tel = "Tel. 0171 0000000";\n' },
      {
        path: "app/impressum/page.tsx",
        content: `export const mail = "${foreignEmail}";\n`,
      },
    ]);
    expect(findings).toEqual([]);
  });
});

describe("L4 Gedankenstriche", () => {
  it("meldet Halbgeviert- und Geviertstrich in UI und Markdown", () => {
    const findings = scanDashes([
      { path: "app/page.tsx", content: `export const t = "Hallo${enDash}Welt";\n` },
      { path: "docs/hinweis.md", content: `Text${emDash}weiter\n` },
    ]);
    expect(findings).toHaveLength(2);
    expect(findings.map((f) => f.kind).sort()).toEqual(["em-dash", "en-dash"]);
  });

  it("laesst den einfachen Bindestrich durch", () => {
    expect(
      scanDashes([{ path: "src/ok.ts", content: 'const t = "Hallo-Welt";\n' }]),
    ).toEqual([]);
  });
});

describe("L5 Platzhalter", () => {
  it("meldet Platzhalter in ausgelieferter UI", () => {
    const { findings } = scanPlaceholders([
      { path: "app/page.tsx", content: `export const t = "${markerOffen}";\n` },
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.kind).toBe(markerOffen);
  });

  it("zaehlt Platzhalter in der Doku, ohne daran zu scheitern", () => {
    const { counts, findings } = scanPlaceholders([
      {
        path: "docs/bericht.md",
        content: `${markerOffen}\n${markerUnsicher}\n${markerEntscheidung}\n${markerEntscheidung}\n`,
      },
    ]);
    expect(findings).toEqual([]);
    expect(counts["[OFFEN]"]).toBe(1);
    expect(counts["[UNSICHER]"]).toBe(1);
    expect(counts["[ENTSCHEIDUNG]"]).toBe(2);
  });
});

describe("Kataloglauf", () => {
  it("ist rot, sobald L1, L2, L4 oder L5 verletzt sind", () => {
    const result = runChecks({
      files: [
        { path: "src/leak.ts", content: `const key = "${googleKey}";\n` },
        { path: "src/kunde.ts", content: `const mail = "${foreignEmail}";\n` },
        { path: "app/page.tsx", content: `export const t = "A${enDash}B ${markerOffen}";\n` },
      ],
      skipAudit: true,
      blocklist: { present: false, entries: [] },
    });
    expect(result.ok).toBe(false);
    const rules = new Set(result.findings.map((f) => f.rule));
    expect(rules.has("L1")).toBe(true);
    expect(rules.has("L2")).toBe(true);
    expect(rules.has("L4")).toBe(true);
    expect(rules.has("L5")).toBe(true);
  });

  it("ist gruen bei sauberem Inhalt", () => {
    const result = runChecks({
      files: [
        { path: "src/ok.ts", content: 'export const t = "Hallo-Welt";\n' },
        { path: "docs/ok.md", content: `${markerEntscheidung} bleibt in der Doku.\n` },
        { path: ".dev.vars.example", content: "GEMINI_API_KEY=\n" },
      ],
      skipAudit: true,
      blocklist: { present: false, entries: [] },
    });
    expect(result.ok).toBe(true);
    expect(result.findings).toEqual([]);
    expect(result.placeholders["[ENTSCHEIDUNG]"]).toBe(1);
  });

  it("liest eine Sperrlistendatei aus der Umgebung", () => {
    const dir = mkdtempSync(join(tmpdir(), "regeln-"));
    const list = join(dir, "sperre.txt");
    const needle = ["NUR", "TEST", "SPERRE"].join("-");
    writeFileSync(list, `# Kommentar\n${needle}\n`);
    const result = runChecks({
      files: [{ path: "src/x.ts", content: `const x = "${needle}";\n` }],
      skipAudit: true,
      env: { MWD_BLOCKLIST_PATH: list },
    });
    expect(result.ok).toBe(false);
    expect(result.findings[0]?.kind).toBe("blocklist");
  });
});
