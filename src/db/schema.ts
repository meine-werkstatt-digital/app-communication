/**
 * Schema. Feldnamen englisch, Inhalte deutsch (Entscheidung E8).
 * Zwei Bereiche: kuratierte Wissensbasis und Nutzerdaten.
 * Siehe docs/08-datenmodell.md.
 */
import type { DialogSteps } from "@/engine/dialog";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// SQLite kennt weder JSON noch Wahrheitswerte noch Zeitpunkte als eigenen Typ.
// JSON steht als Text, Wahrheitswerte als 0 oder 1, Zeitpunkte als
// Millisekunden seit 1970 in UTC. Eine Zeitzone kann damit nicht verrutschen (E57).
const json = (name: string) => text(name, { mode: "json" });
const boolean = (name: string) => integer(name, { mode: "boolean" });
const timestamp = (name: string) => integer(name, { mode: "timestamp_ms" });

/** Zeitpunkt des Eintrags, gesetzt von der App und nicht von der Datenbank. */
const jetzt = (name: string) =>
  timestamp(name)
    .notNull()
    .$defaultFn(() => new Date());

/* ---------------------------------- Wissensbasis ---------------------------------- */

export const sources = sqliteTable("sources", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  authors: json("authors").$type<string[]>(),
  year: integer("year"),
  publication: text("publication"),
  type: text("type"),
  evidence: text("evidence").notNull(),
  relevance: integer("relevance"),
  url: text("url"),
  notes: text("notes"),
});

export const principles = sqliteTable("principles", {
  id: text("id").primaryKey(),
  statement: text("statement").notNull(),
  domain: text("domain"),
  evidence: text("evidence").notNull(),
  sourceIds: json("source_ids").$type<string[]>().default([]),
  isMyth: boolean("is_myth").notNull().default(false),
  counterStatement: text("counter_statement"),
  note: text("note"),
});

export const skills = sqliteTable("skills", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  layer: text("layer").notNull(),
  description: text("description"),
  whyItMatters: text("why_it_matters"),
  dependsOn: json("depends_on").$type<string[]>().default([]),
  principleIds: json("principle_ids").$type<string[]>().default([]),
  trainedBy: json("trained_by").$type<string[]>().default([]),
  isMachineMeasurable: boolean("is_machine_measurable").notNull().default(false),
  mvpScored: boolean("mvp_scored").notNull().default(false),
  levels: json("levels").$type<Record<string, string>>(),
  commonMistakes: json("common_mistakes").$type<string[]>().default([]),
  positiveIndicators: json("positive_indicators").$type<string[]>().default([]),
  negativeIndicators: json("negative_indicators").$type<string[]>().default([]),
  note: text("note"),
});

export const personas = sqliteTable("personas", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role"),
  shortDescription: text("short_description").notNull(),
  /** Verdeckter Startzustand, 0 bis 10 pro Dimension. */
  initialState: json("initial_state").$type<PersonaState>().notNull(),
  stateDynamics: json("state_dynamics").$type<string[]>().default([]),
  /** Faellt interest oder patience darunter, beendet die Figur das Gespräch. */
  exitThreshold: integer("exit_threshold").notNull().default(2),
  trainsSkills: json("trains_skills").$type<string[]>().default([]),
  typicalLines: json("typical_lines").$type<string[]>().default([]),
  isAssumption: boolean("is_assumption").notNull().default(false),
  assumptionNote: text("assumption_note"),
  trainingNote: text("training_note"),
});

export const scenarios = sqliteTable("scenarios", {
  id: text("id").primaryKey(),
  world: text("world").notNull(),
  title: text("title").notNull(),
  situation: text("situation").notNull(),
  goal: text("goal").notNull(),
  targetSkills: json("target_skills").$type<string[]>().notNull(),
  personaIds: json("persona_ids").$type<string[]>().notNull(),
  hasBusinessGoal: boolean("has_business_goal").notNull(),
  isWinnable: boolean("is_winnable").notNull(),
  difficulty: integer("difficulty").notNull(),
  trainingNote: text("training_note"),
});

export const evaluationCriteria = sqliteTable("evaluation_criteria", {
  id: text("id").primaryKey(),
  skillId: text("skill_id").notNull(),
  principleId: text("principle_id").notNull(),
  measurable: text("measurable").notNull(), // machine | model
  question: text("question").notNull(),
  computation: text("computation"),
  positiveExample: text("positive_example"),
  negativeExample: text("negative_example"),
  note: text("note"),
});

export const missionTemplates = sqliteTable("mission_templates", {
  id: text("id").primaryKey(),
  level: integer("level").notNull(),
  title: text("title").notNull(),
  skillIds: json("skill_ids").$type<string[]>().notNull(),
  template: text("template").notNull(),
  successCriterion: text("success_criterion").notNull(),
  predictionPrompts: json("prediction_prompts").$type<string[]>().notNull(),
  note: text("note"),
});

export const warmups = sqliteTable("warmups", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  durationSeconds: integer("duration_seconds").notNull(),
  skillIds: json("skill_ids").$type<string[]>().notNull(),
  principleId: text("principle_id").notNull(),
  instruction: text("instruction").notNull(),
  why: text("why").notNull(),
});

/**
 * Die vorbereiteten Gespräche mit Antwortvorschlägen, eines je Szenario und Figur
 * (E89). Als ein Stück JSON, weil sie immer ganz gelesen werden.
 */
export const dialogs = sqliteTable("dialogs", {
  /** Szenario und Figur, siehe `dialogId`. */
  id: text("id").primaryKey(),
  scenarioId: text("scenario_id").notNull(),
  personaId: text("persona_id").notNull(),
  steps: json("steps").$type<DialogSteps>().notNull(),
});

export const dialogId = (scenarioId: string, personaId: string) => `${scenarioId}:${personaId}`;

/* ---------------------------------- Nutzerdaten ---------------------------------- */

export const userSessions = sqliteTable("user_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("me"),
  scenarioId: text("scenario_id").notNull(),
  personaId: text("persona_id").notNull(),
  targetSkillIds: json("target_skill_ids").$type<string[]>().notNull(),
  startedAt: jetzt("started_at"),
  endedAt: timestamp("ended_at"),
  /**
   * user | persona_exit | timeout (Wortlaut nach der Frist gelöscht).
   * In Gesprächen von vor E89 auch limit.
   */
  endedBy: text("ended_by"),
  /** Beitragsindex des letzten Replays. Null: noch nie neu gespielt. */
  replayFromTurn: integer("replay_from_turn"),
  /**
   * Der beim Replay verworfene eigene Satz, für den Vorher/Jetzt-Vergleich.
   * Das ist Wortlaut und unterliegt derselben Frist wie die Züge.
   */
  replayOldText: text("replay_old_text"),
});

export const sessionTurns = sqliteTable("session_turns", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  turnIndex: integer("turn_index").notNull(),
  speaker: text("speaker").notNull(), // user | persona | scene
  content: text("content").notNull(),
  /**
   * Die gewählte Antwort im vorbereiteten Gespräch, nur bei eigenen Beiträgen.
   * Null bei einem eigenen Beitrag heißt: freies Gespräch mit der KI, vor E89.
   */
  optionId: text("option_id"),
  // Ab hier nur in freien Gesprächen von vor E89 gefüllt. Bleibt für deren Anzeige.
  modality: text("modality").notNull().default("text"),
  responseTimeMs: integer("response_time_ms"),
  personaState: json("persona_state").$type<PersonaState>(),
  /** Gesetzt, wenn dieser Zug ein Replay eines früheren Zugs ist. */
  isReplayOf: text("is_replay_of"),
  /**
   * Gemeldeter Tokenverbrauch des Modellaufrufs, der diesen Zug erzeugt hat.
   * Nur bei Zügen der Figur gesetzt. Null heißt: der Anbieter hat nichts
   * gemeldet, nicht null Tokens (E46).
   */
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  createdAt: jetzt("created_at"),
}, (t) => [
  // Zwei Geräte gleichzeitig: jede Stelle im Gespräch gibt es genau einmal (E59).
  uniqueIndex("session_turns_stelle").on(t.sessionId, t.turnIndex),
]);

export const evaluations = sqliteTable("evaluations", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  skillId: text("skill_id").notNull(),
  principleId: text("principle_id"),
  observation: text("observation").notNull(),
  /** Pflichtfeld: ohne wörtlichen Beleg keine Feedback-Aussage (P8). */
  quote: text("quote").notNull(),
  nextStep: text("next_step").notNull(),
  /** Die stärkste Antwort an dieser Stelle, wenn eine schwächere gewählt war. */
  alternative: text("alternative"),
  /** kuratiert (E89). Vor E89 machine oder model_judgment. */
  source: text("source").notNull(),
  confidence: text("confidence").notNull(), // low | medium | high
  /** Wird berechnet, erscheint aber nicht im sichtbaren Feedbacktext (E14). */
  score: real("score"),
  /** Index des Nutzerzugs, ab dem ein Replay sinnvoll ist. */
  replayFromTurn: integer("replay_from_turn"),
  createdAt: jetzt("created_at"),
}, (t) => [index("evaluations_session").on(t.sessionId)]);

/**
 * Auftrag für eine Bewertung durch die KI. Seit E89 kommt keiner mehr dazu, das
 * Training wertet sich selbst aus. Die Tabelle bleibt für alte Gespräche.
 */
export const evaluationJobs = sqliteTable("evaluation_jobs", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  /** running | done | failed */
  status: text("status").notNull().default("running"),
  /** Klartext fuer den Nutzer, nicht der Stacktrace. */
  error: text("error"),
  /** Wie viele Befunde geschrieben wurden. Null, solange nicht fertig. */
  findingCount: integer("finding_count"),
  attempt: integer("attempt").notNull().default(1),
  /** Verbrauch der Bewertung, siehe sessionTurns. */
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  startedAt: jetzt("started_at"),
  finishedAt: timestamp("finished_at"),
}, (t) => [index("evaluation_jobs_session").on(t.sessionId)]);

/** Rückfragen an die KI zu einer Stelle im Gespräch, samt Antwort (E90). */
export const rueckfragen = sqliteTable("rueckfragen", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  /** Schritt im vorbereiteten Gespräch. */
  stepId: text("step_id").notNull(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  /** Gemeldeter Verbrauch. Null heißt: der Anbieter hat nichts gemeldet (E46). */
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  createdAt: jetzt("created_at"),
}, (t) => [index("rueckfragen_session").on(t.sessionId)]);

/** Wie viele Anfragen an die KI an einem Tag schon gestellt wurden (E84). Ohne Inhalt. */
export const kiAnfragen = sqliteTable("ki_anfragen", {
  /** Kalendertag in deutscher Zeit, JJJJ-MM-TT. */
  tag: text("tag").primaryKey(),
  anzahl: integer("anzahl").notNull(),
});

export const missions = sqliteTable("missions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("me"),
  templateId: text("template_id"),
  /** Alle drei Pflicht: Wenn-Dann-Format erzwungen (P7, E12). */
  trigger: text("trigger").notNull(),
  location: text("location").notNull(),
  action: text("action").notNull(),
  skillIds: json("skill_ids").$type<string[]>().default([]),
  dueAt: timestamp("due_at"),
  status: text("status").notNull().default("open"), // open | done | skipped
  createdAt: jetzt("created_at"),
});

export const missionCalibrations = sqliteTable("mission_calibrations", {
  id: text("id").primaryKey(),
  missionId: text("mission_id").notNull(),
  predictedRejectionPct: integer("predicted_rejection_pct"),
  predictedDiscomfort: integer("predicted_discomfort"),
  predictedFear: text("predicted_fear"),
  actualOutcome: text("actual_outcome"),
  actualDiscomfort: integer("actual_discomfort"),
  fearMaterialized: boolean("fear_materialized"),
  resolvedAt: timestamp("resolved_at"),
}, (t) => [index("mission_calibrations_mission").on(t.missionId)]);

export const reflections = sqliteTable("reflections", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("me"),
  occurredAt: jetzt("occurred_at"),
  situation: text("situation").notNull(),
  /** Rolle, nie Name. Erzwungen durch das Formular. */
  personRole: text("person_role").notNull(),
  whatWorked: text("what_worked"),
  whatWasHard: text("what_was_hard"),
  outcome: text("outcome"),
  ownFeeling: text("own_feeling"),
  /** Trainingsform für Skill W1 (E15): Einschätzung gegen Realität. */
  readInterestEstimate: integer("read_interest_estimate"),
  readInterestActual: integer("read_interest_actual"),
  readResolvedAt: timestamp("read_resolved_at"),
});

/**
 * Anstehende Veranstaltung. Der Kern des Event Preparation Mode: die App weiss,
 * was ansteht, und richtet Vorschläge und Missionen darauf aus.
 */
export const events = sqliteTable("events", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("me"),
  title: text("title").notNull(),
  /** messe | unternehmertag | bni | abendveranstaltung | konferenz */
  type: text("type").notNull(),
  eventDate: timestamp("event_date").notNull(),
  goal: text("goal"),
  /** Freitext zur Veranstaltung und zum Teilnehmerkreis. Keine Namen. */
  audience: text("audience"),
  createdAt: jetzt("created_at"),
});

/* ---------------------------------- Typen ---------------------------------- */

export type PersonaState = {
  openness: number;
  mood: number;
  talkativeness: number;
  dominance: number;
  extraversion: number;
  time_pressure: number;
  interest: number;
  business_relevance: number;
  warmth: number;
  skepticism: number;
  patience: number;
};

export type Scenario = typeof scenarios.$inferSelect;
export type Persona = typeof personas.$inferSelect;
export type Skill = typeof skills.$inferSelect;
export type Rueckfrage = typeof rueckfragen.$inferSelect;
export type SessionTurn = typeof sessionTurns.$inferSelect;
export type Evaluation = typeof evaluations.$inferSelect;
export type Mission = typeof missions.$inferSelect;
export type MissionCalibration = typeof missionCalibrations.$inferSelect;
export type MissionTemplate = typeof missionTemplates.$inferSelect;
export type Reflection = typeof reflections.$inferSelect;
export type AppEvent = typeof events.$inferSelect;
export type Warmup = typeof warmups.$inferSelect;
