import { describe, expect, it } from "vitest";
import { newAttempt, replayStage, showAlternative } from "@/lib/replay";

const before = [
  { turnIndex: 0, speaker: "user", content: "Hallo." },
  { turnIndex: 1, speaker: "persona", content: "Tag." },
];
const after = [...before, { turnIndex: 2, speaker: "user", content: "Neu gesagt." }];

describe("replayStage", () => {
  it("zeigt ohne Replay nichts", () => {
    expect(replayStage(null, after, true)).toBeNull();
  });

  it("geht von neu sagen über auswerten zu vergleichen", () => {
    expect(replayStage(2, before, false)).toBe("say");
    expect(replayStage(2, after, false)).toBe("evaluate");
    expect(replayStage(2, after, true)).toBe("compare");
  });
});

describe("newAttempt", () => {
  it("nimmt nur einen eigenen Beitrag an der Replay-Stelle", () => {
    expect(newAttempt(2, after)).toBe("Neu gesagt.");
    expect(newAttempt(1, after)).toBeNull();
    expect(newAttempt(null, after)).toBeNull();
  });
});

describe("showAlternative (E11)", () => {
  const withReplayPoint = [{ replayFromTurn: 2 }, { replayFromTurn: null }];

  it("verbirgt das Beispiel vor dem eigenen Versuch", () => {
    expect(showAlternative(null, before, withReplayPoint)).toBe(false);
    expect(showAlternative(2, before, withReplayPoint)).toBe(false);
  });

  it("zeigt es nach dem eigenen Versuch", () => {
    expect(showAlternative(2, after, withReplayPoint)).toBe(true);
  });

  it("zeigt es, wenn es gar keine Replay-Stelle gibt", () => {
    expect(showAlternative(null, before, [{ replayFromTurn: null }])).toBe(true);
  });
});
