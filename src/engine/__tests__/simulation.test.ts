import { describe, expect, it } from "vitest";
import { createStreamFilter, splitReplyAndState } from "../simulation";

/** Simuliert einen Modellstream: Text in beliebig kleinen Stücken. */
function stream(full: string, chunkSize: number): string {
  const filter = createStreamFilter();
  let shown = "";
  for (let i = 0; i < full.length; i += chunkSize) {
    shown += filter.push(full.slice(i, i + chunkSize));
  }
  const { reply } = splitReplyAndState(filter.raw());
  shown += filter.flush(reply);
  return shown;
}

const STATE = '{"openness":5,"mood":6,"talkativeness":5,"dominance":5,"extraversion":5,"time_pressure":5,"interest":3,"business_relevance":5,"warmth":5,"skepticism":7,"patience":4,"ends_conversation":false}';
const FULL = `Nein, ich komme jedes Jahr wegen der Zulieferer.\n<zustand>${STATE}</zustand>`;

describe("createStreamFilter", () => {
  it("zeigt den Antworttext und nie den Zustandsblock", () => {
    expect(stream(FULL, 1000)).toBe("Nein, ich komme jedes Jahr wegen der Zulieferer.");
  });

  it.each([1, 2, 3, 5, 7, 13, 64])(
    "hält den Zustandsblock auch bei Chunkgröße %i zurück",
    (size) => {
      const shown = stream(FULL, size);
      expect(shown).not.toContain("<zustand");
      expect(shown).not.toContain("interest");
      expect(shown).not.toContain("<");
      expect(shown.trim()).toBe("Nein, ich komme jedes Jahr wegen der Zulieferer.");
    },
  );

  it("lässt keinen angefangenen Tag durch", () => {
    const filter = createStreamFilter();
    const shown = filter.push("Hallo.<zust");
    expect(shown).not.toContain("<zust");
    expect(shown).toBe("Hallo.");
  });

  it("kommt ohne Zustandsblock zurecht", () => {
    expect(stream("Nur Text, kein Block.", 4)).toBe("Nur Text, kein Block.");
  });
});

describe("splitReplyAndState", () => {
  it("liest den Zustand aus", () => {
    const { reply, state } = splitReplyAndState(FULL);
    expect(reply).toBe("Nein, ich komme jedes Jahr wegen der Zulieferer.");
    expect(state.interest).toBe(3);
    expect(state.ends_conversation).toBe(false);
  });

  it("liefert bei kaputtem JSON den Text und keinen Zustand", () => {
    const { reply, state } = splitReplyAndState("Text.\n<zustand>{kaputt</zustand>");
    expect(reply).toBe("Text.");
    expect(state).toEqual({});
  });

  it("liefert bei fehlendem Block den ganzen Text", () => {
    const { reply, state } = splitReplyAndState("Nur Text.");
    expect(reply).toBe("Nur Text.");
    expect(state).toEqual({});
  });

  it("verkraftet einen abgeschnittenen Stream ohne schließenden Tag", () => {
    const { reply, state } = splitReplyAndState(`Text.\n<zustand>${STATE}`);
    expect(reply).toBe("Text.");
    expect(state.interest).toBe(3);
  });

  it("liest den Zustand auch aus einem Codeblock, sonst könnte er nie fallen", () => {
    const { state } = splitReplyAndState('Text.<zustand>```json\n{"interest":3}\n```</zustand>');
    expect(state.interest).toBe(3);
  });

  it("nimmt den Text hinter dem Block, wenn die Antwort mit ihm beginnt", () => {
    const { reply, state } = splitReplyAndState('<zustand>{"interest":3}</zustand>\nGuten Tag.');
    expect(reply).toBe("Guten Tag.");
    expect(state.interest).toBe(3);
  });

  it("übersteht einen leeren Zustand", () => {
    expect(splitReplyAndState("Text.<zustand>null</zustand>")).toEqual({ reply: "Text.", state: {} });
  });

  it("zeigt den verdeckten Zustand nie, auch wenn das Modell das Format verfehlt", () => {
    const abweichungen = [
      `Ja, stimmt.\n${STATE}`,
      `Ja, stimmt.\n\`\`\`json\n${STATE}\n\`\`\``,
      `Ja, stimmt.\n\`\`\`\n<zustand>${STATE}</zustand>\n\`\`\``,
      `Ja, stimmt.\n<Zustand>${STATE}</Zustand>`,
      `Ja, stimmt.\n< zustand >${STATE}`,
      `Ja, stimmt.\n**<zustand>**${STATE}`,
      `${STATE}\nJa, stimmt.`,
    ];
    for (const raw of abweichungen) {
      for (const size of [1, 3, 1000]) {
        const filter = createStreamFilter();
        let shown = "";
        for (let i = 0; i < raw.length; i += size) shown += filter.push(raw.slice(i, i + size));
        const { reply, state } = splitReplyAndState(raw);
        shown += filter.flush(reply);
        expect(shown, raw).toBe("Ja, stimmt.");
        expect(reply, raw).toBe("Ja, stimmt.");
        expect(state.interest, raw).toBe(3);
      }
    }
  });

  it("lässt ein Kleinerzeichen im Text stehen", () => {
    expect(splitReplyAndState("Weniger als < 5 Leute.").reply).toBe("Weniger als < 5 Leute.");
  });
});
