import { describe, expect, it } from "vitest";
import {
  checkMessage,
  decideTurn,
  MAX_MESSAGE_CHARS,
  MAX_USER_TURNS,
  remainingNotice,
  REPLY_TIMEOUT_MS,
  replyPending,
} from "@/lib/conversation-limits";

describe("decideTurn", () => {
  it("laesst den ersten Beitrag zu", () => {
    const d = decideTurn(0, false);
    expect(d.allow).toBe(true);
  });

  it("weist einen Beitrag in einem beendeten Gespraech ab", () => {
    // Sonst haengt jemand Zuege an ein Gespraech, das die Figur schon
    // verlassen hat, und das Transkript erzaehlt etwas, das nicht passiert ist.
    const d = decideTurn(3, true);
    expect(d.allow).toBe(false);
    if (!d.allow) expect(d.reason).toMatch(/beendet/);
  });

  it("laesst genau die Hoechstzahl an Beitraegen zu, nicht einen mehr", () => {
    expect(decideTurn(MAX_USER_TURNS - 1, false).allow).toBe(true);
    expect(decideTurn(MAX_USER_TURNS, false).allow).toBe(false);
  });

  it("markiert den letzten erlaubten Beitrag", () => {
    const d = decideTurn(MAX_USER_TURNS - 1, false);
    expect(d.allow && d.lastTurn).toBe(true);
    expect(d.allow && d.remaining).toBe(0);
  });

  it("zaehlt die verbleibenden Beitraege richtig", () => {
    const d = decideTurn(0, false, 5);
    expect(d.allow && d.remaining).toBe(4);
  });

  it("nimmt eine eigene Obergrenze an", () => {
    expect(decideTurn(2, false, 3).allow).toBe(true);
    expect(decideTurn(3, false, 3).allow).toBe(false);
  });
});

describe("remainingNotice", () => {
  it("schweigt, solange reichlich Luft ist", () => {
    expect(remainingNotice(10)).toBeNull();
    expect(remainingNotice(4)).toBeNull();
  });

  it("weist auf das nahende Ende hin", () => {
    expect(remainingNotice(3)).toMatch(/Noch 3/);
    expect(remainingNotice(2)).toMatch(/Noch 2/);
  });

  it("nennt den vorletzten Beitrag ausdruecklich", () => {
    expect(remainingNotice(1)).toMatch(/Noch ein Beitrag/);
  });

  it("nennt den letzten Beitrag ausdruecklich", () => {
    expect(remainingNotice(0)).toMatch(/letzter Beitrag/);
  });
});

describe("checkMessage", () => {
  it("weist Leeres und alles ausser Text ab", () => {
    for (const raw of ["", "   ", undefined, null, 5, {}]) expect(checkMessage(raw).ok).toBe(false);
  });

  it("begrenzt die Laenge, weil jeder Beitrag bei jedem Zug wieder mitgeht", () => {
    expect(checkMessage("x".repeat(MAX_MESSAGE_CHARS)).ok).toBe(true);
    expect(checkMessage("x".repeat(MAX_MESSAGE_CHARS + 1)).ok).toBe(false);
  });
});

describe("replyPending", () => {
  const now = new Date("2026-09-08T12:00:00Z");
  const turn = (turnIndex: number, speaker: string, ageMs: number) => ({
    turnIndex,
    speaker,
    createdAt: new Date(now.getTime() - ageMs),
  });

  it("wartet auf die Antwort zum letzten eigenen Beitrag", () => {
    expect(replyPending([turn(1, "persona", 9000), turn(2, "user", 1000), turn(0, "user", 20000)], now)).toBe(true);
  });

  it("wartet nicht, wenn die Figur zuletzt gesprochen hat oder nichts gesagt wurde", () => {
    expect(replyPending([turn(0, "user", 2000), turn(1, "persona", 1000)], now)).toBe(false);
    expect(replyPending([], now)).toBe(false);
  });

  it("gibt nach der hoechsten Laufzeit auf, sonst haengt das Gespraech fest", () => {
    expect(replyPending([turn(0, "user", REPLY_TIMEOUT_MS)], now)).toBe(false);
  });
});
