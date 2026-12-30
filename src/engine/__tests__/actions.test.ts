import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createEvent,
  createMission,
  createReflection,
  deleteAllUserData,
  deleteMission,
  deleteReflection,
  resolveMission,
  resolveReflectionRead,
  startReplay,
  startSession,
} from "@/lib/actions";
import { speichereWeg } from "@/lib/training";
import { formular, gespraech, mitInhalt, testdatenbank, type Testdatenbank } from "./testdatenbank";

let t: Testdatenbank;
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env: { DB: t.d1 } }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
// Next bricht mit einem Fehler ab, damit danach nichts mehr läuft. Hier genauso.
vi.mock("next/navigation", () => ({
  redirect: (ziel: string) => {
    throw new Error(`weiter:${ziel}`);
  },
}));

beforeEach(() => {
  t = testdatenbank();
  mitInhalt(t);
});

const MISSION = {
  vorgang: "v1",
  trigger: "jemanden allein stehen sehe",
  location: "am Kaffeestand",
  action: "frage ich nach dem Vortrag",
  predictedRejectionPct: "60",
  predictedDiscomfort: "7",
  predictedFear: "Es wird peinlich",
};
const missionId = () => String(t.all("select id from missions")[0]?.id);

describe("Missionen", () => {
  it("legt Mission und Vorhersage zusammen an, beim zweiten Senden nichts mehr", async () => {
    await createMission(formular(MISSION));
    await createMission(formular(MISSION));
    expect(t.zahl("missions")).toBe(1);
    expect(t.all("select mission_id, predicted_discomfort from mission_calibrations")).toEqual([
      { mission_id: missionId(), predicted_discomfort: 7 },
    ]);
  });

  it.each([
    ["ohne Auslöser", { trigger: "  " }],
    ["mit einer Vorhersage außerhalb der Skala", { predictedRejectionPct: "101" }],
    ["mit einem Namen", { action: "spreche ich Herrn Muster an" }],
    ["mit zu langem Text", { action: "x".repeat(5000) }],
  ])("speichert nichts %s", async (_, felder) => {
    await expect(createMission(formular({ ...MISSION, ...felder }))).rejects.toThrow();
    expect(t.zahl("missions") + t.zahl("mission_calibrations")).toBe(0);
  });

  it("hält Ergebnis und Befürchtung fest", async () => {
    await createMission(formular(MISSION));
    await resolveMission(
      formular({ missionId: missionId(), status: "done", actualDiscomfort: "3", fearMaterialized: "nein" }),
    );
    expect(t.all("select actual_discomfort, fear_materialized from mission_calibrations")).toEqual([
      { actual_discomfort: 3, fear_materialized: 0 },
    ]);
  });

  it("macht aus einer fehlenden Antwort zur Befürchtung kein Nein", async () => {
    await createMission(formular(MISSION));
    await resolveMission(formular({ missionId: missionId(), status: "done", actualDiscomfort: "3" }));
    expect(t.all("select fear_materialized from mission_calibrations")).toEqual([{ fear_materialized: null }]);
  });

  it("erfindet für eine nicht gemachte Mission kein Erleben", async () => {
    await createMission(formular(MISSION));
    await resolveMission(
      formular({ missionId: missionId(), status: "skipped", actualDiscomfort: "3", fearMaterialized: "nein" }),
    );
    expect(t.all("select actual_discomfort, fear_materialized from mission_calibrations")).toEqual([
      { actual_discomfort: null, fear_materialized: null },
    ]);
  });

  it("ändert und löscht nichts, was jemand anderem gehört", async () => {
    await createMission(formular(MISSION));
    t.run("update missions set user_id = 'jemand'");
    await expect(resolveMission(formular({ missionId: missionId(), status: "done" }))).rejects.toThrow("unbekannt");
    await deleteMission(formular({ missionId: missionId() }));
    expect([t.zahl("missions"), t.zahl("mission_calibrations")]).toEqual([1, 1]);
  });

  it("löscht die Vorhersage mit und stört sich nicht an einem zweiten Mal", async () => {
    await createMission(formular(MISSION));
    const felder = formular({ missionId: missionId() });
    await deleteMission(felder);
    await deleteMission(felder);
    expect([t.zahl("missions"), t.zahl("mission_calibrations")]).toEqual([0, 0]);
  });
});

describe("Reflexion", () => {
  const NOTIZ = { vorgang: "v1", situation: "Gespräch am Stand", personRole: "Inhaber, Tischlerei", readInterestEstimate: "8" };

  it("speichert die Rolle, aber keinen Namen", async () => {
    await expect(createReflection(formular({ ...NOTIZ, personRole: "Herr Muster" }))).rejects.toThrow();
    expect(t.zahl("reflections")).toBe(0);
    await createReflection(formular(NOTIZ));
    expect(t.all("select person_role from reflections")).toEqual([{ person_role: "Inhaber, Tischlerei" }]);
  });

  it("lässt die Einschätzung offen, bis ein Wert da ist", async () => {
    await createReflection(formular(NOTIZ));
    const reflectionId = String(t.all("select id from reflections")[0]?.id);
    await expect(resolveReflectionRead(formular({ reflectionId, readInterestActual: "" }))).rejects.toThrow();
    expect(t.all("select read_resolved_at from reflections")).toEqual([{ read_resolved_at: null }]);
    await resolveReflectionRead(formular({ reflectionId, readInterestActual: "4" }));
    expect(t.all("select read_interest_actual from reflections")).toEqual([{ read_interest_actual: 4 }]);
    await deleteReflection(formular({ reflectionId }));
    expect(t.zahl("reflections")).toBe(0);
  });
});

describe("Veranstaltung", () => {
  it.each(["2020-01-01", "2027-02-31", "kein Datum", ""])("lehnt das Datum „%s“ ab", async (eventDate) => {
    await expect(createEvent(formular({ title: "Messe", eventDate }))).rejects.toThrow();
    expect(t.zahl("events")).toBe(0);
  });
});

describe("Training starten und neu versuchen", () => {
  it("startet mit einer Figur des Szenarios und leitet weiter", async () => {
    await expect(startSession(formular({ scenarioId: "sc_t" }))).rejects.toThrow(/^weiter:\/train\/ses_/);
    expect(t.all("select scenario_id, persona_id from user_sessions")).toEqual([
      { scenario_id: "sc_t", persona_id: "per_t" },
    ]);
  });

  it("verwirft ab der Stelle, merkt sich den alten Satz und nimmt die Auswertung zurück", async () => {
    gespraech(t, "ses_1", Date.now());
    await speichereWeg("ses_1", ["a2", "b1"]);
    const stelle = Number(t.all("select turn_index from session_turns where option_id = 'a2'")[0]?.turn_index);
    const felder = formular({ sessionId: "ses_1", fromTurn: String(stelle) });
    await expect(startReplay(felder)).rejects.toThrow("weiter:/train/ses_1");
    expect(t.all("select option_id from session_turns where speaker = 'user'")).toEqual([]);
    expect(t.zahl("evaluations")).toBe(0);
    expect(t.all("select ended_at, replay_old_text from user_sessions")).toEqual([
      { ended_at: null, replay_old_text: "Text a2" },
    ]);

    // Neu gespielt und zu Ende: Ein verspäteter zweiter Tipp trifft eine Stelle der
    // Figur und verwirft nichts.
    await speichereWeg("ses_1", ["a1", "b1"]);
    await expect(startReplay(formular({ sessionId: "ses_1", fromTurn: "0" }))).rejects.toThrow("weiter:");
    expect(t.zahl("evaluations")).toBe(1);
  });
});

describe("Alles löschen", () => {
  beforeEach(async () => {
    await createMission(formular(MISSION));
    gespraech(t, "ses_1", Date.now());
    await speichereWeg("ses_1", ["a1", "b1"]);
    t.run("insert into ki_anfragen (tag, anzahl) values ('2020-01-01', 9), (?, 7)", heute());
  });
  const heute = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());
  const NUTZERDATEN = ["missions", "mission_calibrations", "user_sessions", "session_turns", "evaluations"];

  it("tut ohne das richtige Wort nichts", async () => {
    await expect(deleteAllUserData(formular({ confirm: "ja" }))).rejects.toThrow("LÖSCHEN");
    for (const tabelle of NUTZERDATEN) expect(t.zahl(tabelle), tabelle).toBeGreaterThan(0);
  });

  it.each(["LÖSCHEN", "löschen", "LOESCHEN"])("nimmt „%s“, behält Inhalte und den Zähler von heute", async (confirm) => {
    await deleteAllUserData(formular({ confirm }));
    for (const tabelle of NUTZERDATEN) expect(t.zahl(tabelle), tabelle).toBe(0);
    for (const tabelle of ["scenarios", "personas", "skills", "dialogs"]) expect(t.zahl(tabelle), tabelle).toBeGreaterThan(0);
    expect(t.all("select tag, anzahl from ki_anfragen")).toEqual([{ tag: heute(), anzahl: 7 }]);
  });
});
