CREATE TABLE "evaluation_criteria" (
	"id" text PRIMARY KEY NOT NULL,
	"skill_id" text NOT NULL,
	"principle_id" text NOT NULL,
	"measurable" text NOT NULL,
	"question" text NOT NULL,
	"computation" text,
	"positive_example" text,
	"negative_example" text,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "evaluations" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"skill_id" text NOT NULL,
	"principle_id" text,
	"observation" text NOT NULL,
	"quote" text NOT NULL,
	"next_step" text NOT NULL,
	"source" text NOT NULL,
	"confidence" text NOT NULL,
	"score" real,
	"replay_from_turn" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mission_calibrations" (
	"id" text PRIMARY KEY NOT NULL,
	"mission_id" text NOT NULL,
	"predicted_rejection_pct" integer,
	"predicted_discomfort" integer,
	"predicted_fear" text,
	"actual_outcome" text,
	"actual_discomfort" integer,
	"fear_materialized" boolean,
	"resolved_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "mission_templates" (
	"id" text PRIMARY KEY NOT NULL,
	"level" integer NOT NULL,
	"title" text NOT NULL,
	"skill_ids" jsonb NOT NULL,
	"template" text NOT NULL,
	"success_criterion" text NOT NULL,
	"prediction_prompts" jsonb NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "missions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text DEFAULT 'me' NOT NULL,
	"template_id" text,
	"trigger" text NOT NULL,
	"location" text NOT NULL,
	"action" text NOT NULL,
	"skill_ids" jsonb DEFAULT '[]'::jsonb,
	"due_at" timestamp,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "personas" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"role" text,
	"short_description" text NOT NULL,
	"initial_state" jsonb NOT NULL,
	"state_dynamics" jsonb DEFAULT '[]'::jsonb,
	"exit_threshold" integer DEFAULT 2 NOT NULL,
	"trains_skills" jsonb DEFAULT '[]'::jsonb,
	"typical_lines" jsonb DEFAULT '[]'::jsonb,
	"is_assumption" boolean DEFAULT false NOT NULL,
	"assumption_note" text,
	"training_note" text
);
--> statement-breakpoint
CREATE TABLE "principles" (
	"id" text PRIMARY KEY NOT NULL,
	"statement" text NOT NULL,
	"domain" text,
	"evidence" text NOT NULL,
	"source_ids" jsonb DEFAULT '[]'::jsonb,
	"is_myth" boolean DEFAULT false NOT NULL,
	"counter_statement" text,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "reflections" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text DEFAULT 'me' NOT NULL,
	"occurred_at" timestamp DEFAULT now() NOT NULL,
	"situation" text NOT NULL,
	"person_role" text NOT NULL,
	"what_worked" text,
	"what_was_hard" text,
	"outcome" text,
	"own_feeling" text,
	"read_interest_estimate" integer,
	"read_interest_actual" integer,
	"read_resolved_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "scenarios" (
	"id" text PRIMARY KEY NOT NULL,
	"world" text NOT NULL,
	"title" text NOT NULL,
	"situation" text NOT NULL,
	"goal" text NOT NULL,
	"target_skills" jsonb NOT NULL,
	"persona_ids" jsonb NOT NULL,
	"has_business_goal" boolean NOT NULL,
	"is_winnable" boolean NOT NULL,
	"difficulty" integer NOT NULL,
	"training_note" text
);
--> statement-breakpoint
CREATE TABLE "session_turns" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"turn_index" integer NOT NULL,
	"speaker" text NOT NULL,
	"content" text NOT NULL,
	"modality" text DEFAULT 'text' NOT NULL,
	"response_time_ms" integer,
	"persona_state" jsonb,
	"is_replay_of" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skill_progress" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text DEFAULT 'me' NOT NULL,
	"skill_id" text NOT NULL,
	"data_points" integer DEFAULT 0 NOT NULL,
	"estimate" real,
	"confidence" text DEFAULT 'insufficient' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"layer" text NOT NULL,
	"description" text,
	"why_it_matters" text,
	"depends_on" jsonb DEFAULT '[]'::jsonb,
	"principle_ids" jsonb DEFAULT '[]'::jsonb,
	"trained_by" jsonb DEFAULT '[]'::jsonb,
	"is_machine_measurable" boolean DEFAULT false NOT NULL,
	"mvp_scored" boolean DEFAULT false NOT NULL,
	"levels" jsonb,
	"common_mistakes" jsonb DEFAULT '[]'::jsonb,
	"positive_indicators" jsonb DEFAULT '[]'::jsonb,
	"negative_indicators" jsonb DEFAULT '[]'::jsonb,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"authors" jsonb,
	"year" integer,
	"publication" text,
	"type" text,
	"evidence" text NOT NULL,
	"relevance" integer,
	"url" text,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "user_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text DEFAULT 'me' NOT NULL,
	"scenario_id" text NOT NULL,
	"persona_id" text NOT NULL,
	"target_skill_ids" jsonb NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"ended_at" timestamp,
	"ended_by" text
);
