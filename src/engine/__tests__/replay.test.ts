import { describe, expect, it } from "vitest";
import { newAttempt, replayStage } from "@/lib/replay";

const before = [
  { turnIndex: 0, speaker: "user", content: "Hallo." },
  { turnIndex: 1, speaker: "persona", content: "Tag." },
];
const after = [...before, { turnIndex: 2, speaker: "user", content: "Neu gesagt." }];

describe("replayStage", () => {
  it("zeigt ohne Replay nichts", () => {
    expect(replayStage(null, after, true)).toBeNull();
  });

  it("geht von neu antworten über zu Ende führen zu vergleichen", () => {
    expect(replayStage(2, before, false)).toBe("say");
    expect(replayStage(2, after, false)).toBe("finish");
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
