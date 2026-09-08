/**
 * Evaluation Engine. Ein Aufruf am Ende einer Session, ohne Streaming.
 *
 * Bekommt bewusst nicht das Skill-Profil und die Historie des Nutzers, damit
 * das Modell nicht findet, was es erwartet (docs/07-architektur.md).
 */
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MODEL, anthropic } from "./client";
import { evaluationSystem, transcriptForEvaluation } from "./prompts";
import { computeMetrics, type Turn } from "./metrics";

const FindingSchema = z.object({
  skill_id: z.string(),
  principle_id: z.string(),
  observation: z.string(),
  quote: z.string(),
  next_step: z.string(),
  confidence: z.enum(["low", "medium", "high"]),
  score: z.number(),
  replay_from_turn: z.number().nullable(),
});

const EvaluationSchema = z.object({ findings: z.array(FindingSchema) });

export type Finding = z.infer<typeof FindingSchema>;

export type EvaluationContext = {
  scenarioGoal: string;
  scenarioSituation: string;
  targetSkills: Array<{
    id: string;
    name: string;
    description: string | null;
    commonMistakes: string[];
    principleIds: string[];
  }>;
  criteria: Array<{
    skillId: string;
    principleId: string;
    question: string;
    positiveExample: string | null;
    negativeExample: string | null;
    note: string | null;
  }>;
  personaEnded: boolean;
};

/**
 * Übersetzt die maschinellen Metriken in Sätze, die dem Modell als
 * feststehende Tatsachen mitgegeben werden. So kann es ihnen nicht
 * widersprechen und muss sie nicht selbst schätzen.
 */
export function machineFindings(turns: Turn[]): string[] {
  const m = computeMetrics(turns);
  const out: string[] = [];

  if (m.followUp.ratio !== null) {
    out.push(
      `Von ${m.followUp.totalQuestions} erkannten Fragen des Nutzers greifen ${m.followUp.followUpQuestions} ein Wort aus der vorherigen Antwort auf.`,
    );
    out.push(
      "Diese Zählung ist eine Untergrenze: sie vergleicht Wortstämme, nicht Bedeutung. " +
        "Wer sinngemäß anknüpft, ohne ein Wort zu wiederholen, wird nicht mitgezählt. " +
        "Ein hoher Wert ist ein Beleg, ein niedriger allein noch kein Fehler.",
    );
    if (m.followUp.topicSwitchExamples.length) {
      out.push(
        `Fragen ohne Bezug zum vorherigen Beitrag: ${m.followUp.topicSwitchExamples
          .map((q) => `"${q}"`)
          .join(", ")}.`,
      );
    }
  } else {
    out.push("Der Nutzer hat im gesamten Gespräch keine Frage gestellt.");
  }

  if (m.boomerasking.length) {
    out.push(
      `Boomerasking erkannt (${m.boomerasking.length} mal): ${m.boomerasking
        .map((b) => `auf die eigene Frage "${b.question}" folgte "${b.quote}"`)
        .join("; ")}.`,
    );
  }

  if (m.talkShare.share !== null) {
    out.push(`Redeanteil des Nutzers: ${Math.round(m.talkShare.share * 100)} Prozent der Zeichen.`);
  }

  if (m.selfDisclosureRate !== null) {
    out.push(
      `${Math.round(m.selfDisclosureRate * 100)} Prozent der Nutzerbeiträge enthalten etwas über den Nutzer selbst.`,
    );
  }

  if (m.userTurnCount < 4) {
    out.push(
      `Nur ${m.userTurnCount} Beiträge des Nutzers. Für belastbare Aussagen ist das wenig, setze confidence entsprechend niedrig.`,
    );
  }

  return out;
}

export async function evaluateSession(
  ctx: EvaluationContext,
  turns: Turn[],
): Promise<Finding[]> {
  const response = await anthropic().messages.parse({
    model: MODEL,
    max_tokens: 8000,
    output_config: {
      effort: "high",
      format: zodOutputFormat(EvaluationSchema),
    },
    system: evaluationSystem({ ...ctx, machineFindings: machineFindings(turns) }),
    messages: [
      {
        role: "user",
        content: `Hier ist das Transkript. Bewerte es nach den Regeln.\n\n${transcriptForEvaluation(turns)}`,
      },
    ],
  });

  const parsed = response.parsed_output;
  if (!parsed) throw new Error("Evaluation lieferte kein auswertbares Ergebnis.");

  const allowed = new Set(ctx.targetSkills.map((s) => s.id));
  return parsed.findings.filter((f) => allowed.has(f.skill_id));
}
