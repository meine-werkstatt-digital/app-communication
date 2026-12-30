/**
 * Export und „Alles löschen“ müssen jede Tabelle mit eigenen Daten kennen (E94).
 *
 * Die Tabellen kommen aus der Datenbank selbst, nicht aus einer Liste im Test. Kommt
 * eine neue dazu, schlägt er fehl, bis sie in beidem steht oder zur Wissensbasis zählt.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../app/api/export/route";
import { deleteAllUserData } from "@/lib/actions";
import { formular, testdatenbank, type Testdatenbank } from "./testdatenbank";

let t: Testdatenbank;
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env: { DB: t.d1 } }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const WISSEN = [
  "sources", "principles", "skills", "personas", "scenarios", "evaluation_criteria",
  "mission_templates", "warmups", "dialogs",
];

/** Unter welchem Namen eine Tabelle im Export steht. */
const IM_EXPORT: Record<string, string> = {
  user_sessions: "sessions",
  session_turns: "turns",
  evaluations: "evaluations",
  evaluation_jobs: "evaluationJobs",
  rueckfragen: "rueckfragen",
  missions: "missions",
  mission_calibrations: "calibrations",
  reflections: "reflections",
  events: "events",
  ki_anfragen: "kiAnfragen",
};

const eigeneTabellen = () =>
  t
    .all("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'")
    .map((zeile) => String(zeile.name))
    .filter((name) => !WISSEN.includes(name));

/** Je Tabelle eine Zeile für diesen Nutzer. Alles Zusammengehörige trägt dieselbe Kennung. */
function fuelle(nutzer: string): void {
  for (const tabelle of eigeneTabellen()) {
    if (tabelle === "ki_anfragen") continue;
    const spalten = t.all(`pragma table_info(${tabelle})`).filter((s) => s.notnull || s.pk);
    const wert = (s: Record<string, unknown>) => {
      if (s.name === "user_id") return nutzer;
      if (["id", "session_id", "mission_id"].includes(String(s.name))) return `x_${nutzer}`;
      if (/integer|real/i.test(String(s.type))) return 1;
      return String(s.name).endsWith("_ids") ? "[]" : `Text von ${nutzer}`;
    };
    t.run(
      `insert into ${tabelle} (${spalten.map((s) => s.name).join(", ")}) values (${spalten.map(() => "?").join(", ")})`,
      ...spalten.map(wert),
    );
  }
}

beforeEach(() => {
  t = testdatenbank();
  fuelle("me");
  fuelle("fremd");
  t.run("insert into ki_anfragen (tag, anzahl) values ('2020-01-01', 9)");
});

describe("Export", () => {
  it("enthält jede Tabelle mit eigenen Daten", async () => {
    const daten = (await (await GET()).json()) as Record<string, unknown[]>;
    for (const tabelle of eigeneTabellen()) {
      expect(daten[IM_EXPORT[tabelle] ?? "fehlt"], tabelle).toHaveLength(1);
    }
  });

  it("enthält nichts, was jemand anderem gehört", async () => {
    expect(await (await GET()).text()).not.toContain("fremd");
  });

  it("wird als Datei angeboten und nirgends zwischengespeichert", async () => {
    const { headers } = await GET();
    expect(headers.get("content-disposition")).toMatch(
      /^attachment; filename="kommunikationstraining-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    expect(headers.get("cache-control")).toBe("no-store");
  });
});

describe("Alles löschen", () => {
  it("leert jede Tabelle mit eigenen Daten und lässt fremde stehen", async () => {
    await deleteAllUserData(formular({ confirm: "LÖSCHEN" }));
    for (const tabelle of eigeneTabellen()) {
      expect(t.zahl(tabelle), tabelle).toBe(tabelle === "ki_anfragen" ? 0 : 1);
    }
    expect(await (await GET()).text()).not.toContain("x_me");
  });
});
