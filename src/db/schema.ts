/**
 * Schema. Feldnamen englisch, Inhalte deutsch (Entscheidung E8).
 * Zwei Bereiche: kuratierte Wissensbasis und Nutzerdaten.
 * Siehe docs/08-datenmodell.md.
 */
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * Zeitpunkt des Eintrags, gesetzt von der App und nicht von der Datenbank.
 *
 * Die Spalten tragen keine Zeitzone und werden als UTC gelesen. Eine Datenbank
 * auf deutscher Zeit schriebe mit now() aber deutsche Zeit hinein, und alles
 * läge ein bis zwei Stunden daneben (E57).
 */
const jetzt = (name: string) =>
  timestamp(name)
    .notNull()
    .defaultNow()
    .$defaultFn(() => new Date());

/* ---------------------------------- Wissensbasis ---------------------------------- */

export const sources = pgTable("sources", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  authors: jsonb("authors").$type<string[]>(),
  year: integer("year"),
  publication: text("publication"),
  type: text("type"),
  evidence: text("evidence").notNull(),
  relevance: integer("relevance"),
  url: text("url"),
  notes: text("notes"),
});

export const principles = pgTable("principles", {
  id: text("id").primaryKey(),
  statement: text("statement").notNull(),
  domain: text("domain"),
  evidence: text("evidence").notNull(),
  sourceIds: jsonb("source_ids").$type<string[]>().default([]),
  isMyth: boolean("is_myth").notNull().default(false),
  counterStatement: text("counter_statement"),
  note: text("note"),
});

export const skills = pgTable("skills", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  layer: text("layer").notNull(),
  description: text("description"),
  whyItMatters: text("why_it_matters"),
  dependsOn: jsonb("depends_on").$type<string[]>().default([]),
  principleIds: jsonb("principle_ids").$type<string[]>().default([]),
  trainedBy: jsonb("trained_by").$type<string[]>().default([]),
  isMachineMeasurable: boolean("is_machine_measurable").notNull().default(false),
  mvpScored: boolean("mvp_scored").notNull().default(false),
  levels: jsonb("levels").$type<Record<string, string>>(),
  commonMistakes: jsonb("common_mistakes").$type<string[]>().default([]),
  positiveIndicators: jsonb("positive_indicators").$type<string[]>().default([]),
  negativeIndicators: jsonb("negative_indicators").$type<string[]>().default([]),
  note: text("note"),
});

export const personas = pgTable("personas", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role"),
  shortDescription: text("short_description").notNull(),
  /** Verdeckter Startzustand, 0 bis 10 pro Dimension. */
  initialState: jsonb("initial_state").$type<PersonaState>().notNull(),
  stateDynamics: jsonb("state_dynamics").$type<string[]>().default([]),
  /** Faellt interest oder patience darunter, beendet die Figur das Gespräch. */
  exitThreshold: integer("exit_threshold").notNull().default(2),
  trainsSkills: jsonb("trains_skills").$type<string[]>().default([]),
  typicalLines: jsonb("typical_lines").$type<string[]>().default([]),
  isAssumption: boolean("is_assumption").notNull().default(false),
  assumptionNote: text("assumption_note"),
  trainingNote: text("training_note"),
});

export const scenarios = pgTable("scenarios", {
  id: text("id").primaryKey(),
  world: text("world").notNull(),
  title: text("title").notNull(),
  situation: text("situation").notNull(),
  goal: text("goal").notNull(),
  targetSkills: jsonb("target_skills").$type<string[]>().notNull(),
  personaIds: jsonb("persona_ids").$type<string[]>().notNull(),
  hasBusinessGoal: boolean("has_business_goal").notNull(),
  isWinnable: boolean("is_winnable").notNull(),
  difficulty: integer("difficulty").notNull(),
  trainingNote: text("training_note"),
});

export const evaluationCriteria = pgTable("evaluation_criteria", {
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

export const missionTemplates = pgTable("mission_templates", {
  id: text("id").primaryKey(),
  level: integer("level").notNull(),
  title: text("title").notNull(),
  skillIds: jsonb("skill_ids").$type<string[]>().notNull(),
  template: text("template").notNull(),
  successCriterion: text("success_criterion").notNull(),
  predictionPrompts: jsonb("prediction_prompts").$type<string[]>().notNull(),
  note: text("note"),
});

export const warmups = pgTable("warmups", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  durationSeconds: integer("duration_seconds").notNull(),
  skillIds: jsonb("skill_ids").$type<string[]>().notNull(),
  principleId: text("principle_id").notNull(),
  instruction: text("instruction").notNull(),
  why: text("why").notNull(),
});

/* ---------------------------------- Nutzerdaten ---------------------------------- */

export const userSessions = pgTable("user_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("me"),
  scenarioId: text("scenario_id").notNull(),
  personaId: text("persona_id").notNull(),
  targetSkillIds: jsonb("target_skill_ids").$type<string[]>().notNull(),
  startedAt: jetzt("started_at"),
  endedAt: timestamp("ended_at"),
  /** user | persona_exit | limit | timeout (Wortlaut nach der Frist gelöscht) */
  endedBy: text("ended_by"),
  /** Beitragsindex des letzten Replays. Null: noch nie neu gespielt. */
  replayFromTurn: integer("replay_from_turn"),
  /**
   * Der beim Replay verworfene eigene Satz, für den Vorher/Jetzt-Vergleich.
   * Das ist Wortlaut und unterliegt derselben Frist wie die Züge.
   */
  replayOldText: text("replay_old_text"),
});

export const sessionTurns = pgTable("session_turns", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  turnIndex: integer("turn_index").notNull(),
  speaker: text("speaker").notNull(), // user | persona
  content: text("content").notNull(),
  /** Ab Tag 1 vorhanden, damit Voice später kein Umbau ist (E1). */
  modality: text("modality").notNull().default("text"),
  responseTimeMs: integer("response_time_ms"),
  personaState: jsonb("persona_state").$type<PersonaState>(),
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
});

export const evaluations = pgTable("evaluations", {
  id: text("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  skillId: text("skill_id").notNull(),
  principleId: text("principle_id"),
  observation: text("observation").notNull(),
  /** Pflichtfeld: ohne wörtlichen Beleg keine Feedback-Aussage (P8). */
  quote: text("quote").notNull(),
  nextStep: text("next_step").notNull(),
  /** Ein konkreter Beispielsatz. Sichtbar erst nach eigenem Versuch (E11). */
  alternative: text("alternative"),
  source: text("source").notNull(), // machine | model_judgment
  confidence: text("confidence").notNull(), // low | medium | high
  /** Wird berechnet, erscheint aber nicht im sichtbaren Feedbacktext (E14). */
  score: real("score"),
  /** Index des Nutzerzugs, ab dem ein Replay sinnvoll ist. */
  replayFromTurn: integer("replay_from_turn"),
  createdAt: jetzt("created_at"),
});

/**
 * Auftrag fuer eine Bewertung.
 *
 * Die Bewertung dauert je nach Modell und Gespraechslaenge zehn Sekunden bis
 * einige Minuten. Frueher hat der Browser darauf gewartet. Das war auf dem
 * Handy eine schlechte Erfahrung und hat ausserdem eine Funktionslaufzeit
 * erzwungen, die nur groessere Hosting-Tarife erlauben (E40).
 *
 * Jetzt haelt diese Tabelle den Stand, und die Seite fragt ihn ab.
 */
export const evaluationJobs = pgTable("evaluation_jobs", {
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
});

export const missions = pgTable("missions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("me"),
  templateId: text("template_id"),
  /** Alle drei Pflicht: Wenn-Dann-Format erzwungen (P7, E12). */
  trigger: text("trigger").notNull(),
  location: text("location").notNull(),
  action: text("action").notNull(),
  skillIds: jsonb("skill_ids").$type<string[]>().default([]),
  dueAt: timestamp("due_at"),
  status: text("status").notNull().default("open"), // open | done | skipped
  createdAt: jetzt("created_at"),
});

export const missionCalibrations = pgTable("mission_calibrations", {
  id: text("id").primaryKey(),
  missionId: text("mission_id").notNull(),
  predictedRejectionPct: integer("predicted_rejection_pct"),
  predictedDiscomfort: integer("predicted_discomfort"),
  predictedFear: text("predicted_fear"),
  actualOutcome: text("actual_outcome"),
  actualDiscomfort: integer("actual_discomfort"),
  fearMaterialized: boolean("fear_materialized"),
  resolvedAt: timestamp("resolved_at"),
});

export const reflections = pgTable("reflections", {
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
export const events = pgTable("events", {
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

export const skillProgress = pgTable("skill_progress", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().default("me"),
  skillId: text("skill_id").notNull(),
  dataPoints: integer("data_points").notNull().default(0),
  estimate: real("estimate"),
  /** insufficient ist ein gueltiger und häufiger Zustand. */
  confidence: text("confidence").notNull().default("insufficient"),
  updatedAt: jetzt("updated_at"),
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
export type SessionTurn = typeof sessionTurns.$inferSelect;
export type Evaluation = typeof evaluations.$inferSelect;
export type Mission = typeof missions.$inferSelect;
export type MissionCalibration = typeof missionCalibrations.$inferSelect;
export type MissionTemplate = typeof missionTemplates.$inferSelect;
export type Reflection = typeof reflections.$inferSelect;
export type AppEvent = typeof events.$inferSelect;
export type Warmup = typeof warmups.$inferSelect;
