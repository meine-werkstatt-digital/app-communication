/**
 * Simulation Engine. Ein Aufruf pro Gespraechszug, gestreamt.
 *
 * Der Zustand der Figur reist im Antworttext mit, in einem Block, den der
 * Server abschneidet, bevor er den Text an den Browser weitergibt. Das ist ein
 * bewusster Kompromiss: eine strukturierte Ausgabe koennte nicht als Text
 * gestreamt werden, zwei Aufrufe pro Zug wuerden Latenz und Kosten verdoppeln.
 * Faellt der Block aus, bleibt der vorherige Zustand stehen.
 */
import type { PersonaState } from "@/db/schema";
import { MODEL, anthropic } from "./client";
import { STATE_TAG_CLOSE, STATE_TAG_OPEN, simulationSystem } from "./prompts";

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
  state: PersonaState;
};

export type SimulationResult = {
  reply: string;
  state: PersonaState;
  endsConversation: boolean;
};

function toMessages(turns: SimTurn[]) {
  return turns.map((t) => ({
    role: t.speaker === "user" ? ("user" as const) : ("assistant" as const),
    content: t.content,
  }));
}

/**
 * Laenge des Suffixes von `raw`, das der Anfang des Zustandstags sein koennte.
 * "Hallo.<zust" liefert 5, damit diese fuenf Zeichen zurueckgehalten werden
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
 * Zwei Dinge duerfen nie im Browser landen: der Block selbst und ein
 * angefangener Tag. Zurueckgehalten wird deshalb nur, was tatsaechlich der
 * Anfang des Tags sein koennte, plus abschliessender Leerraum. Damit ist der
 * sichtbare Strom am Ende zeichengleich mit der gespeicherten Antwort.
 */
export function createStreamFilter() {
  let raw = "";
  let forwarded = 0;

  return {
    /** Nimmt ein Stueck des Modelltexts und gibt zurueck, was gezeigt werden darf. */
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

  const reply = raw.slice(0, start).trim();
  const end = raw.indexOf(STATE_TAG_CLOSE, start);
  const json = raw.slice(start + STATE_TAG_OPEN.length, end === -1 ? undefined : end);

  try {
    return { reply, state: JSON.parse(json) };
  } catch {
    return { reply, state: {} };
  }
}

/**
 * Streamt einen Gespraechszug. `onText` bekommt nur den sichtbaren Teil:
 * alles ab dem Zustandsblock wird zurueckgehalten.
 */
export async function runTurn(
  ctx: SimulationContext,
  turns: SimTurn[],
  onText: (delta: string) => void,
): Promise<SimulationResult> {
  const stream = anthropic().messages.stream({
    model: MODEL,
    max_tokens: 2000,
    output_config: { effort: "medium" },
    system: simulationSystem(ctx),
    messages: toMessages(turns),
  });

  const filter = createStreamFilter();

  stream.on("text", (delta) => {
    const visible = filter.push(delta);
    if (visible) onText(visible);
  });

  await stream.finalMessage();

  const { reply, state } = splitReplyAndState(filter.raw());
  const rest = filter.flush(reply);
  if (rest) onText(rest);

  const merged: PersonaState = { ...ctx.state };
  for (const key of Object.keys(ctx.state) as Array<keyof PersonaState>) {
    const value = state[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      merged[key] = Math.max(0, Math.min(10, Math.round(value)));
    }
  }

  const belowThreshold =
    merged.interest <= ctx.exitThreshold || merged.patience <= ctx.exitThreshold;

  return {
    reply,
    state: merged,
    endsConversation: state.ends_conversation === true || belowThreshold,
  };
}
