/**
 * Evaluation Engine. Ein Aufruf am Ende einer Session, ohne Streaming.
 *
 * Bekommt bewusst nicht das Skill-Profil und die Historie des Nutzers, damit
 * das Modell nicht findet, was es erwartet (docs/07-architektur.md).
 */
import { z } from "zod";
import { provider } from "./providers";
import type { Usage } from "./providers/types";
import { evaluationSystem, transcriptForEvaluation } from "./prompts";
import { computeMetrics, type Turn } from "./metrics";

const FindingSchema = z.object({
  skill_id: z.string(),
  principle_id: z.string(),
  observation: z.string(),
  quote: z.string(),
  next_step: z.string(),
  alternative: z.string().nullable(),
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

/**
 * Vereinheitlicht Leerraum und typografische Anfuehrungszeichen.
 *
 * Ein Modell, das sonst woertlich zitiert, ersetzt gern " durch „ oder faellt
 * ueber einen Zeilenumbruch. Das ist kein erfundener Beleg und soll nicht als
 * einer behandelt werden. Inhaltliche Abweichungen ueberlebt diese Normalisierung
 * nicht, und das ist Absicht.
 */
function normalize(text: string): string {
  return text
    .replace(/[\u201c\u201d\u201e\u201f\u00ab\u00bb]/g, '"')
    .replace(/[\u2018\u2019\u201a\u201b]/g, "'")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/** Steht das Zitat wirklich in einem Beitrag des Nutzers? */
export function quoteIsGenuine(quote: string, turns: Turn[]): boolean {
  const needle = normalize(quote);
  if (!needle) return false;
  return turns.some((t) => t.speaker === "user" && normalize(t.content).includes(needle));
}

/**
 * Ein Replay-Punkt muss auf einen Beitrag des Nutzers zeigen. Alles andere
 * ergaebe einen Knopf, der nichts verwirft oder mitten in der Antwort schneidet.
 */
export function withValidReplay(finding: Finding, turns: Turn[]): Finding {
  const i = finding.replay_from_turn;
  if (i === null || turns[i]?.speaker === "user") return finding;
  return { ...finding, replay_from_turn: null };
}

/**
 * Bewertet eine Session.
 *
 * Die Belegpflicht ist eine Produktregel, keine Bitte an das Modell. Deshalb
 * wird jeder Beleg gegen das Transkript geprueft. Fehlt einer, geht genau eine
 * Nachfrage raus, die die betroffenen Faelle benennt. Was danach immer noch
 * nicht belegt ist, wird verworfen: lieber eine Aussage weniger als eine
 * Aussage, die sich auf einen Satz stuetzt, den der Nutzer nie gesagt hat.
 */
export type EvaluationResult = { findings: Finding[]; usage: Usage; calls: number };

export async function evaluateSession(
  ctx: EvaluationContext,
  turns: Turn[],
): Promise<EvaluationResult> {
  const system = evaluationSystem({ ...ctx, machineFindings: machineFindings(turns) });
  const transcript = transcriptForEvaluation(turns);
  const allowed = new Set(ctx.targetSkills.map((s) => s.id));

  // Die Nachfrage ist ein zweiter Aufruf. Beide werden gezaehlt, sonst
  // erzaehlt die Verbrauchsanzeige die Haelfte (E46).
  let input = 0;
  let output = 0;
  let seen = false;
  let calls = 0;

  const ask = (prompt: string) => {
    calls += 1;
    return provider().evaluate({
      system,
      prompt,
      schema: EvaluationSchema,
      onUsage: (u) => {
        if (u.input !== null || u.output !== null) seen = true;
        input += u.input ?? 0;
        output += u.output ?? 0;
      },
    });
  };

  const usage = (): Usage =>
    seen ? { input, output } : { input: null, output: null };

  const first = await ask(
    `Hier ist das Transkript. Bewerte es nach den Regeln.\n\n${transcript}`,
  );
  const findings = first.findings.filter((f) => allowed.has(f.skill_id));

  const unproven = findings.filter((f) => !quoteIsGenuine(f.quote, turns));
  if (unproven.length === 0) return { findings: findings.map((f) => withValidReplay(f, turns)), usage: usage(), calls };

  const second = await ask(
    `Hier ist das Transkript. Bewerte es nach den Regeln.\n\n${transcript}\n\n` +
      "Ein vorheriger Versuch enthielt Belege, die so nicht im Transkript stehen:\n" +
      unproven.map((f) => `- ${f.skill_id}: "${f.quote}"`).join("\n") +
      "\n\nKopiere jeden Beleg Zeichen für Zeichen aus einem NUTZER-Beitrag. " +
      "Findest du für eine Fähigkeit keinen passenden Satz, sage genau das in " +
      'observation und setze confidence auf "low", statt einen Beleg zu bilden.',
  );

  return {
    findings: second.findings
      .filter((f) => allowed.has(f.skill_id))
      .filter((f) => quoteIsGenuine(f.quote, turns))
      .map((f) => withValidReplay(f, turns)),
    usage: usage(),
    calls,
  };
}
