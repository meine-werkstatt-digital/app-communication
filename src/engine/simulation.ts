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
import { STATE_TAG_CLOSE, STATE_TAG_OPEN, exitLimits, simulationSystem } from "./prompts";

export type SimTurn = { speaker: "user" | "persona"; content: string };

export type SimulationContext = {
  personaName: string;
  personaRole: string | null;
  personaDescription: string;
  stateDynamics: string[];
  typicalLines: string[];
  scenarioSituation: string;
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
 * Länge des Suffixes von `raw`, das der Anfang des Zustandstags sein könnte.
 * "Hallo.<zust" liefert 5, damit diese fünf Zeichen zurückgehalten werden
 * und der Rest sofort gezeigt werden kann.
 */
function possibleTagSuffix(raw: string): number {
  const max = Math.min(STATE_TAG_OPEN.length - 1, raw.length);
  for (let n = max; n > 0; n--) {
    if (STATE_TAG_OPEN.startsWith(raw.slice(raw.length - n))) return n;
  }
  return 0;
}

/**
 * Filtert den verdeckten Zustandsblock aus einem Textstrom.
 *
 * Zwei Dinge dürfen nie im Browser landen: der Block selbst und ein
 * angefangener Tag. Zurückgehalten wird deshalb nur, was tatsächlich der
 * Anfang des Tags sein könnte, plus abschließender Leerraum. Damit ist der
 * sichtbare Strom am Ende zeichengleich mit der gespeicherten Antwort.
 */
export function createStreamFilter() {
  let raw = "";
  let forwarded = 0;

  return {
    /** Nimmt ein Stück des Modelltexts und gibt zurück, was gezeigt werden darf. */
    push(delta: string): string {
      raw += delta;
      const cut = raw.indexOf(STATE_TAG_OPEN);
      let end = cut === -1 ? raw.length - possibleTagSuffix(raw) : cut;
      while (end > forwarded && /\s/.test(raw[end - 1])) end--;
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
  const start = raw.indexOf(STATE_TAG_OPEN);
  if (start === -1) return { reply: raw.trim(), state: {} };

  const end = raw.indexOf(STATE_TAG_CLOSE, start);
  const block = raw.slice(start + STATE_TAG_OPEN.length, end === -1 ? undefined : end);
  // Manche Antworten beginnen mit dem Block. Der Text dahinter ist dann die Antwort.
  const after = end === -1 ? "" : raw.slice(end + STATE_TAG_CLOSE.length).split(STATE_TAG_OPEN)[0];
  const reply = raw.slice(0, start).trim() || after.trim();
  // Modelle packen JSON gern in ```json. Ginge der Block dadurch verloren, bliebe
  // der Zustand stehen und könnte nie fallen (Regel 4).
  const json = block.slice(block.indexOf("{"), block.lastIndexOf("}") + 1);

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
