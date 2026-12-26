/**
 * Eine Rückfrage an die KI zu einer Stelle im Gespräch (E90).
 *
 * Der einzige Weg in der App, der ein Modell aufruft, und nur, wenn der Nutzer
 * eine Frage abschickt.
 */
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { zeileWenn } from "@/db/bedingt";
import { nochmal } from "@/db/nochmal";
import { auftakt, offenerSchritt, verlauf, zuege } from "@/engine/dialog";
import { rueckfragePrompt, rueckfrageSystem } from "@/engine/prompts";
import { hasApiKey, provider } from "@/engine/providers";
import { gesaeubert, pruefeFrage } from "./frage";
import { id as newId } from "./id";
import { grenzeErreicht, grenzeProTag, zaehleAnfrage } from "./kontingent";
import { ladeGespraech } from "./training";

export type RueckfrageErgebnis =
  | { ok: true; rueckfrage: { id: string; stepId: string; question: string; answer: string } }
  | { ok: false; status: number; error: string };

export async function stelleRueckfrage(
  sessionId: string,
  weg: string[],
  /** Die Frage gilt der zuletzt gewählten Antwort, nicht dem nächsten Schritt. */
  gewaehlt: boolean,
  rawFrage: unknown,
): Promise<RueckfrageErgebnis> {
  const gespraech = await ladeGespraech(sessionId);
  if (!gespraech) return { ok: false, status: 404, error: "Dieses Gespräch gibt es nicht mehr." };
  const { steps, scenario, persona } = gespraech;
  const zug = steps && gewaehlt ? zuege(steps, weg)?.at(-1) : undefined;
  const offen = steps && !gewaehlt && zuege(steps, weg) ? offenerSchritt(steps, weg) : null;
  const step = zug?.step ?? offen;
  const stepId = zug?.stepId ?? offen?.id;
  if (!steps || !step || !stepId) {
    return { ok: false, status: 400, error: "Diese Stelle gibt es in dem Gespräch nicht." };
  }

  const geprueft = pruefeFrage(rawFrage);
  if (!geprueft.ok) return { ok: false, status: 400, error: geprueft.error };
  if (!hasApiKey()) {
    return {
      ok: false,
      status: 503,
      error: "GEMINI_API_KEY ist nicht gesetzt. Das Training läuft auch ohne Rückfragen.",
    };
  }

  const grenze = grenzeProTag();
  if (!(await zaehleAnfrage(grenze))) {
    return { ok: false, status: 429, error: grenzeErreicht(grenze as number) };
  }

  const { text, usage } = await provider().ask({
    system: rueckfrageSystem(scenario.world),
    prompt: rueckfragePrompt({
      world: scenario.world,
      scenarioTitle: scenario.title,
      situation: scenario.situation,
      goal: scenario.goal,
      personaName: persona?.name ?? "Die Figur",
      personaDescription: persona?.shortDescription ?? "",
      verlauf: [...verlauf(steps, weg), ...(gewaehlt ? [] : auftakt(steps, weg))],
      step,
      gewaehlt: zug?.option.text ?? null,
      frage: geprueft.frage,
    }),
  });
  if (process.env.LOG_TOKENS) {
    console.log(`[tokens] rueckfrage: ein=${usage.input ?? "?"} aus=${usage.output ?? "?"}`);
  }

  const zeile = {
    id: newId("rf"),
    sessionId,
    stepId,
    question: geprueft.frage,
    answer: gesaeubert(text),
    inputTokens: usage.input,
    outputTokens: usage.output,
    createdAt: new Date(),
  };
  const database = db();
  // Als batch, damit der Text bei einem Fehler nicht im Serverlog steht (E83). Wurde
  // das Gespräch inzwischen gelöscht, darf nichts davon zurückkommen (E59).
  await nochmal(() =>
    database.batch([
      database
        .insert(schema.rueckfragen)
        .select(
          zeileWenn(
            schema.rueckfragen,
            zeile,
            sql`exists (select 1 from ${schema.userSessions} where ${schema.userSessions.id} = ${sessionId})`,
          ),
        )
        .onConflictDoNothing({ target: schema.rueckfragen.id }),
    ]),
  );
  return {
    ok: true,
    rueckfrage: { id: zeile.id, stepId, question: zeile.question, answer: zeile.answer },
  };
}
