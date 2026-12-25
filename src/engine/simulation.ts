/**
 * Simulation Engine. Ein Aufruf pro Gesprächszug, gestreamt.
 *
 * Der Zustand der Figur reist im Antworttext mit, in einem Block, den der
 * Server abschneidet, bevor er den Text an den Browser weitergibt. Das ist ein
 * bewusster Kompromiss: eine strukturierte Ausgabe könnte nicht als Text
 * gestreamt werden, zwei Aufrufe pro Zug würden Latenz und Kosten verdoppeln.
 * Faellt der Block aus, bleibt der vorherige Zustand stehen.
 */
import type { PersonaState } from "@/db/schema";
import { provider } from "./providers";
import type { Usage } from "./providers/types";
import { exitLimits, simulationSystem } from "./prompts";

export type SimTurn = { speaker: "user" | "persona"; content: string };

export type SimulationContext = {
  personaName: string;
  personaRole: string | null;
  personaDescription: string;
  stateDynamics: string[];
  typicalLines: string[];
  scenarioTitle: string;
  scenarioSituation: string;
  world: string;
  isWinnable: boolean;
  exitThreshold: number;
  /** Womit die Figur ins Gespräch gegangen ist, siehe exitLimits. */
  initialState: PersonaState;
  state: PersonaState;
};

export type SimulationResult = {
  reply: string;
  state: PersonaState;
  endsConversation: boolean;
  /** Was der Anbieter fuer diesen Aufruf gemeldet hat (E46). */
  usage: Usage;
};

function toMessages(turns: SimTurn[]) {
  return turns.map((t) => ({
    role: t.speaker === "user" ? ("user" as const) : ("assistant" as const),
    content: t.content,
  }));
}

/**
 * Wo der Zustandsblock beginnt. Modelle halten sich nicht immer an das Format:
 * Tag großgeschrieben, in einem Codeblock, oder nur das nackte JSON. Unerkannt
 * stünde der verdeckte Zustand im Gespräch und könnte nicht mehr fallen (E68).
 */
const BLOCK = /[\s*`]*(?:json\s*)?(?:<\s*zustand\b|\{\s*"[a-z_]+"\s*:)/i;
const BLOCK_END = /<\s*\/\s*zustand\s*>/i;

/**
 * Filtert den verdeckten Zustandsblock aus einem Textstrom.
 *
 * Ab dem ersten Zeichen, mit dem ein Block beginnen könnte, wird gewartet.
 * Gesprochene Sprache enthält weder "<" noch "{". War es doch Text, gibt ihn
 * `flush` am Ende frei. Damit ist der sichtbare Strom am Ende zeichengleich mit
 * der gespeicherten Antwort.
 */
export function createStreamFilter() {
  let raw = "";
  let forwarded = 0;

  return {
    /** Nimmt ein Stück des Modelltexts und gibt zurück, was gezeigt werden darf. */
    push(delta: string): string {
      raw += delta;
      const cut = raw.search(/[<{]|```/);
      let end = cut === -1 ? raw.length : cut;
      while (end > forwarded && /[\s*`]/.test(raw[end - 1])) end--;
      if (end <= forwarded) return "";
      const out = raw.slice(forwarded, end);
      forwarded = end;
      return out;
    },
    /** Gibt am Ende den Rest der fertigen Antwort frei. */
    flush(reply: string): string {
      if (reply.length <= forwarded) return "";
      const out = reply.slice(forwarded);
      forwarded = reply.length;
      return out;
    },
    raw: () => raw,
  };
}

/** Trennt den sichtbaren Antworttext vom verdeckten Zustandsblock. */
export function splitReplyAndState(raw: string): {
  reply: string;
  state: Partial<PersonaState> & { ends_conversation?: boolean };
} {
  const start = raw.search(BLOCK);
  if (start === -1) return { reply: raw.trim(), state: {} };

  const rest = raw.slice(start);
  const close = BLOCK_END.exec(rest);
  const block = close ? rest.slice(0, close.index) : rest;
  const json = block.slice(block.indexOf("{"), block.lastIndexOf("}") + 1);
  // Manche Antworten beginnen mit dem Block. Der Text dahinter ist dann die Antwort.
  const end = close ? close.index + close[0].length : rest.lastIndexOf("}") + 1 || rest.length;
  const after = rest.slice(end).split(BLOCK)[0].replace(/^[\s*`]+/, "");
  const reply = raw.slice(0, start).trim() || after.trim();

  try {
    return { reply, state: JSON.parse(json) };
  } catch {
    return { reply, state: {} };
  }
}

/**
 * Streamt einen Gesprächszug. `onText` bekommt nur den sichtbaren Teil:
 * alles ab dem Zustandsblock wird zurückgehalten.
 */
export async function runTurn(
  ctx: SimulationContext,
  turns: SimTurn[],
  onText: (delta: string) => void,
): Promise<SimulationResult> {
  const filter = createStreamFilter();
  let usage: Usage = { input: null, output: null };

  const raw = await provider().streamTurn({
    system: simulationSystem(ctx),
    history: toMessages(turns),
    onText: (delta) => {
      const visible = filter.push(delta);
      if (visible) onText(visible);
    },
    onUsage: (u) => {
      usage = u;
    },
  });

  const { reply, state } = splitReplyAndState(raw);
  const rest = filter.flush(reply);
  if (rest) onText(rest);

  const merged: PersonaState = { ...ctx.state };
  for (const key of Object.keys(ctx.state) as Array<keyof PersonaState>) {
    const value = state[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      merged[key] = Math.max(0, Math.min(10, Math.round(value)));
    }
  }

  const limits = exitLimits(ctx.exitThreshold, ctx.initialState);
  const belowThreshold =
    merged.interest <= limits.interest || merged.patience <= limits.patience;

  return {
    reply,
    state: merged,
    endsConversation: state.ends_conversation === true || belowThreshold,
    usage,
  };
}
