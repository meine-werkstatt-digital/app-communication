import { beforeEach, describe, expect, it, vi } from "vitest";
import { bewertungswerte, eigeneBeitraegeOffen } from "@/lib/lesen";
import { pruneExpired } from "@/lib/prune";
import { expiredTurns } from "@/lib/retention";
import { stelleRueckfrage } from "@/lib/rueckfrage";
import { ladeGespraech, speichereWeg } from "@/lib/training";
import { beitrag, gespraech, mitInhalt, testdatenbank, type Testdatenbank } from "./testdatenbank";

let t: Testdatenbank;
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: () => ({ env: { DB: t.d1 } }) }));

const JETZT = Date.now();
const TAG = 86400000;

beforeEach(() => {
  t = testdatenbank();
  mitInhalt(t);
  gespraech(t, "ses_1", JETZT);
  vi.stubEnv("AI_PROVIDER", "fake");
  vi.stubEnv("KI_ANFRAGEN_PRO_TAG", "");
});

const wege = (id = "ses_1") =>
  t.all("select option_id from session_turns where session_id = ? and speaker = 'user' order by turn_index", id)
    .map((z) => z.option_id);

describe("Weg speichern", () => {
  it("ergänzt nur, was fehlt, und ändert beim zweiten Mal nichts", async () => {
    expect(await speichereWeg("ses_1", ["a1"])).toEqual({ ok: true });
    const danach = t.zahl("session_turns");
    expect(await speichereWeg("ses_1", ["a1"])).toEqual({ ok: true });
    expect(t.zahl("session_turns")).toBe(danach);
    expect(await speichereWeg("ses_1", ["a1", "b2"])).toEqual({ ok: true });
    expect(wege()).toEqual(["a1", "b2"]);
  });

  it("holt nach einem Funkloch mehrere Schritte auf einmal nach", async () => {
    expect(await speichereWeg("ses_1", ["a2", "b1"])).toEqual({ ok: true });
    expect(wege()).toEqual(["a2", "b1"]);
  });

  it("wertet am Ende aus, mit wörtlichem Zitat und nur bewertete Fähigkeiten", async () => {
    await speichereWeg("ses_1", ["a2"]);
    expect(t.zahl("evaluations")).toBe(0);
    await speichereWeg("ses_1", ["a2", "b1"]);
    expect(t.all("select skill_id, quote, alternative, confidence from evaluations")).toEqual([
      { skill_id: "M1", quote: "Text a2", alternative: "Text a1", confidence: "low" },
    ]);
    expect(t.all("select ended_by from user_sessions")).toEqual([{ ended_by: "user" }]);
  });

  it("zitiert, was im Transkript steht, auch wenn der Text mittendrin überarbeitet wurde", async () => {
    await speichereWeg("ses_1", ["a2"]);
    t.run("update dialogs set steps = replace(steps, 'Text a2', 'Neuer Text a2')");
    await speichereWeg("ses_1", ["a2", "b1"]);
    const [befund] = t.all("select quote from evaluations");
    expect(befund?.quote).toBe("Text a2");
    expect(t.all("select content from session_turns where option_id = 'a2'")).toEqual([{ content: befund?.quote }]);
  });

  it("merkt sich, wenn die Figur das Gespräch beendet", async () => {
    await speichereWeg("ses_1", ["a3"]);
    expect(t.all("select ended_by from user_sessions")).toEqual([{ ended_by: "persona_exit" }]);
  });

  it("weist einen anderen Weg ab, wenn ein zweites Gerät schneller war", async () => {
    await speichereWeg("ses_1", ["a1"]);
    expect(await speichereWeg("ses_1", ["a2"])).toMatchObject({ ok: false, status: 412 });
    expect(wege()).toEqual(["a1"]);
  });

  it("lässt bei zwei Geräten zur selben Zeit genau eines gewinnen", async () => {
    const ergebnisse = await Promise.all([speichereWeg("ses_1", ["a1"]), speichereWeg("ses_1", ["a2"])]);
    expect(ergebnisse.filter((e) => e.ok)).toHaveLength(1);
    expect(wege()).toHaveLength(1);
  });

  it("lehnt unbekannte Antworten und unbekannte Gespräche ab", async () => {
    expect(await speichereWeg("ses_1", ["x9"])).toMatchObject({ ok: false, status: 400 });
    expect(await speichereWeg("ses_fremd", ["a1"])).toMatchObject({ ok: false, status: 404 });
    expect(t.zahl("session_turns")).toBe(0);
  });

  it("zeigt und ändert kein Gespräch, das jemand anderem gehört", async () => {
    t.run("update user_sessions set user_id = 'jemand'");
    expect(await ladeGespraech("ses_1")).toBeNull();
    expect(await speichereWeg("ses_1", ["a1"])).toMatchObject({ ok: false, status: 404 });
  });
});

describe("Rückfrage", () => {
  const frage = (text: unknown, weg = ["a1"], gewaehlt = true) => stelleRueckfrage("ses_1", weg, gewaehlt, text);
  const heute = () => Number(t.all("select coalesce(sum(anzahl), 0) as n from ki_anfragen")[0]?.n);

  it("speichert Frage, Antwort und Verbrauch zur gewählten Stelle", async () => {
    expect(await frage("Warum wirkt das?")).toMatchObject({ ok: true, rueckfrage: { stepId: "a" } });
    expect(t.all("select step_id, question, input_tokens from rueckfragen")).toEqual([
      { step_id: "a", question: "Warum wirkt das?", input_tokens: 700 },
    ]);
    expect(heute()).toBe(1);
  });

  it("ordnet die Frage dem nächsten Schritt zu, solange nichts gewählt ist", async () => {
    expect(await frage("Was kann ich sagen?", ["a1"], false)).toMatchObject({ rueckfrage: { stepId: "b" } });
  });

  it("zählt und fragt nichts, wenn die Frage nicht gilt", async () => {
    expect(await frage("")).toMatchObject({ ok: false, status: 400 });
    expect(await frage("x".repeat(301))).toMatchObject({ ok: false, status: 400 });
    expect(await frage("Was hält Herr Muster davon?")).toMatchObject({ ok: false, status: 400 });
    expect(await frage("Und jetzt?", ["x9"])).toMatchObject({ ok: false, status: 400 });
    expect(heute()).toBe(0);
    expect(t.zahl("rueckfragen")).toBe(0);
  });

  it("hört an der Tagesgrenze auf, auch bei gleichzeitigen Fragen", async () => {
    vi.stubEnv("KI_ANFRAGEN_PRO_TAG", "2");
    const ergebnisse = await Promise.all([1, 2, 3, 4].map((n) => frage(`Frage ${n}?`)));
    expect(ergebnisse.filter((e) => e.ok)).toHaveLength(2);
    expect(ergebnisse.filter((e) => !e.ok && e.status === 429)).toHaveLength(2);
    expect(heute()).toBe(2);
  });

  it("fragt ohne Key nichts an und sagt es", async () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(await frage("Warum?")).toMatchObject({ ok: false, status: 503 });
    expect(heute()).toBe(0);
  });
});

describe("Übersichten laden nur, was sie zeigen", () => {
  it("eigene Beiträge nur aus offenen Gesprächen", async () => {
    gespraech(t, "ses_zu", JETZT, JETZT);
    for (const id of ["ses_1", "ses_zu"]) {
      beitrag(t, id, 0, "persona", JETZT);
      beitrag(t, id, 1, "user", JETZT, "a1");
    }
    expect(await eigeneBeitraegeOffen()).toEqual([
      { sessionId: "ses_1", turnIndex: 1, speaker: "user", content: "Wortlaut 1", optionId: "a1" },
    ]);
  });

  it("Bewertungen als Werte, ohne ihre Texte", async () => {
    await speichereWeg("ses_1", ["a1", "b1"]);
    const [wert] = await bewertungswerte();
    expect(wert).toMatchObject({ sessionId: "ses_1", skillId: "M1", score: 9 });
    expect(Object.keys(wert ?? {}).sort()).toEqual(["createdAt", "score", "sessionId", "skillId"]);
  });
});

describe("Aufbewahrungsfrist", () => {
  beforeEach(async () => {
    // Vor 95 Tagen begonnen und gestern fortgesetzt, dazu ein junges Gespräch.
    gespraech(t, "ses_alt", JETZT - 95 * TAG);
    beitrag(t, "ses_alt", 0, "persona", JETZT - 95 * TAG);
    beitrag(t, "ses_alt", 1, "user", JETZT - TAG, "a1");
    t.run("update user_sessions set replay_old_text = 'Alter Satz', replay_from_turn = 1 where id = 'ses_alt'");
    await speichereWeg("ses_1", ["a1", "b1"]);
    t.run("update evaluations set session_id = 'ses_alt'");
    await stelleRueckfrage("ses_1", ["a1"], true, "Warum?");
    t.run("insert into rueckfragen (id, session_id, step_id, question, answer, created_at) values ('rf_alt', 'ses_alt', 'a', 'Frage', 'Antwort', ?)", JETZT);
  });

  it("löscht ein altes Gespräch ganz, mit Rückfragen und gemerktem Satz", async () => {
    expect(await pruneExpired(90)).toBe(2);
    expect(t.all("select distinct session_id from session_turns")).toEqual([{ session_id: "ses_1" }]);
    expect(t.all("select session_id from rueckfragen")).toEqual([{ session_id: "ses_1" }]);
    expect(t.all("select ended_by, replay_old_text from user_sessions where id = 'ses_alt'")).toEqual([
      { ended_by: "timeout", replay_old_text: null },
    ]);
  });

  it("behält die Auswertung", async () => {
    await pruneExpired(90);
    expect(t.all("select session_id from evaluations")).toEqual([{ session_id: "ses_alt" }]);
  });

  it("löscht genau so viel, wie die Datenseite ankündigt", async () => {
    const zeilen = t
      .all("select session_id, created_at from session_turns")
      .map((z) => ({ sessionId: String(z.session_id), createdAt: new Date(Number(z.created_at)) }));
    expect(await pruneExpired(90)).toBe(expiredTurns(zeilen, 90).length);
    expect(await pruneExpired(90)).toBe(0);
  });
});
