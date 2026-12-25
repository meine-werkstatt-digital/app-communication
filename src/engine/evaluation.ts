/**
 * Evaluation Engine. Ein Aufruf am Ende einer Session, ohne Streaming.
 *
 * Bekommt bewusst nicht das Skill-Profil und die Historie des Nutzers, damit
 * das Modell nicht findet, was es erwartet (docs/07-architektur.md).
 */
import { z } from "zod";
import { provider } from "./providers";
import { EVALUATION_TIMEOUT_MS, type Usage } from "./providers/types";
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
  score: z.number().nullable(),
  replay_from_turn: z.number().nullable(),
});

const EvaluationSchema = z.object({ findings: z.array(FindingSchema) });

export type Finding = z.infer<typeof FindingSchema>;

export type EvaluationContext = {
  scenarioGoal: string;
  scenarioSituation: string;
  scenarioNote: string | null;
  personaNote: string | null;
  isWinnable: boolean;
  world: string;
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
 * Stellt zusammen, was die Bewertung braucht. Fähigkeiten ohne `mvpScored`
 * bleiben draußen: für sie gibt es kein Kriterium, das Modell würde raten (E73).
 */
export function evaluationContext(
  scenario: {
    goal: string;
    situation: string;
    trainingNote: string | null;
    isWinnable: boolean;
    world: string;
  },
  personaNote: string | null,
  skills: Array<{
    id: string;
    name: string;
    description: string | null;
    commonMistakes: string[] | null;
    principleIds: string[] | null;
    mvpScored: boolean;
  }>,
  criteria: EvaluationContext["criteria"],
  personaEnded: boolean,
): EvaluationContext {
  const scored = skills.filter((s) => s.mvpScored);
  const ids = new Set(scored.map((s) => s.id));
  return {
    scenarioGoal: scenario.goal,
    scenarioSituation: scenario.situation,
    scenarioNote: scenario.trainingNote,
    personaNote,
    isWinnable: scenario.isWinnable,
    world: scenario.world,
    targetSkills: scored.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      commonMistakes: s.commonMistakes ?? [],
      principleIds: s.principleIds ?? [],
    })),
    criteria: criteria
      .filter((c) => ids.has(c.skillId))
      .map(({ skillId, principleId, question, positiveExample, negativeExample, note }) => ({
        skillId,
        principleId,
        question,
        positiveExample,
        negativeExample,
        note,
      })),
    personaEnded,
  };
}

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
      `Von ${m.followUp.totalQuestions} erkannten Fragen des Nutzers nach der Eröffnung greifen ${m.followUp.followUpQuestions} ein Wort aus der vorherigen Antwort auf.`,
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
  } else if (m.followUp.openingQuestions > 0) {
    out.push("Nach der Eröffnung hat der Nutzer keine Frage mehr gestellt.");
  } else {
    out.push("Der Nutzer hat im gesamten Gespräch keine Frage gestellt.");
  }

  if (m.boomerasking.length) {
    out.push(
      `Boomerasking erkannt (${m.boomerasking.length} mal): ${m.boomerasking
        .map((b) => `auf die eigene Frage "${b.question}" folgte "${b.quote}"`)
        .join("; ")}. ` +
        "Auch das ist Wortvergleich. Greift der Nutzer die Antwort sinngemäß auf, ist es kein Boomerasking.",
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
 * Verzählt sich das Modell, gilt der Beitrag, aus dem das Zitat stammt.
 */
export function withValidReplay(finding: Finding, turns: Turn[]): Finding {
  const i = finding.replay_from_turn;
  if (i === null || turns[i]?.speaker === "user") return finding;
  const quoted = turns.findIndex((t) => quoteIsGenuine(finding.quote, [t]));
  return { ...finding, replay_from_turn: quoted === -1 ? null : quoted };
}

/** "63 Prozent", "7 von 10", "Note 3". */
const WERT = /\d+(?:[.,]\d+)?\s*(?:%|Prozent|Punkte?n?\b|(?:von|\/)\s*\d+)|\bNote\s+\d/gi;

/**
 * Steht ein Zahlenwert im sichtbaren Text (Regel 2, E14)? Was so schon im
 * Gespräch gefallen ist, etwa "20 Prozent Rabatt", ist kein Urteil.
 */
export function namesValue(finding: Finding, turns: Turn[]): boolean {
  const gesagt = normalize(turns.map((t) => t.content).join(" ")).toLowerCase();
  const text = normalize(`${finding.observation} ${finding.next_step}`).toLowerCase();
  return (text.match(WERT) ?? []).some((wert) => !gesagt.includes(wert));
}

/**
 * Bringt einen belegten Befund in die Form, die die Seite zeigen darf. Ein Wert
 * ausserhalb der Skala wird verworfen, nicht zurechtgebogen: 85 kann 8,5 heissen
 * oder ein Irrtum sein (E64).
 */
function tidy(findings: Finding[], turns: Turn[]): Finding[] {
  const seen = new Set<string>();
  return findings
    .filter((f) => {
      // Ein nächster Schritt pro Fähigkeit, der erste zählt.
      if (seen.has(f.skill_id)) return false;
      seen.add(f.skill_id);
      return true;
    })
    .map((f) => ({
      ...withValidReplay(f, turns),
      score: f.score !== null && f.score >= 1 && f.score <= 10 ? f.score : null,
    }));
}

/**
 * Bewertet eine Session.
 *
 * Die Belegpflicht ist eine Produktregel, keine Bitte an das Modell. Deshalb
 * wird jeder Beleg gegen das Transkript geprueft. Fehlt einer, geht genau eine
 * Nachfrage raus, die die betroffenen Faelle benennt. Was danach immer noch
 * nicht belegt ist oder Zahlenwerte im Text nennt, wird verworfen: lieber eine Aussage weniger als eine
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
  // Eine Frist für beide Aufrufe. Läuft sie in der Nachfrage ab, gilt, was der
  // erste Aufruf belegt hat.
  const signal = AbortSignal.timeout(EVALUATION_TIMEOUT_MS);

  const ask = (prompt: string) => {
    calls += 1;
    return provider().evaluate({
      system,
      prompt,
      schema: EvaluationSchema,
      signal,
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
  // Ohne Beleg sagt das Modell selbst, dass es nichts gefunden hat. Danach noch
  // einmal zu fragen kostet nur.
  const relevant = (list: Finding[]) =>
    list.filter((f) => allowed.has(f.skill_id) && f.quote.trim());
  const valid = (f: Finding) => quoteIsGenuine(f.quote, turns) && !namesValue(f, turns);

  const findings = relevant(first.findings);
  const rejected = findings.filter((f) => !valid(f));
  if (rejected.length === 0) return { findings: tidy(findings, turns), usage: usage(), calls };

  const unproven = rejected.filter((f) => !quoteIsGenuine(f.quote, turns));
  const second = await ask(
    `Hier ist das Transkript. Bewerte es nach den Regeln.\n\n${transcript}\n\n` +
      (unproven.length
        ? "Ein vorheriger Versuch enthielt Belege, die so nicht im Transkript stehen:\n" +
          unproven.map((f) => `- ${f.skill_id}: "${f.quote}"`).join("\n") +
          "\n\nKopiere jeden Beleg Zeichen für Zeichen aus einem NUTZER-Beitrag. " +
          "Findest du für eine Fähigkeit keinen passenden Satz, lass sie weg."
        : "Ein vorheriger Versuch nannte Zahlenwerte in observation oder next_step. " +
          "Beschreibe dort nur, was passiert ist, ohne Prozent, Punkte oder Zählungen."),
  ).catch((error) => {
    // Was der erste Aufruf belegt hat, ist bezahlt und gilt.
    if (rejected.length === findings.length) throw error;
    return first;
  });

  return {
    findings: tidy(relevant(second.findings).filter(valid), turns),
    usage: usage(),
    calls,
  };
}
