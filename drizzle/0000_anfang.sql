CREATE TABLE `evaluation_criteria` (
	`id` text PRIMARY KEY NOT NULL,
	`skill_id` text NOT NULL,
	`principle_id` text NOT NULL,
	`measurable` text NOT NULL,
	`question` text NOT NULL,
	`computation` text,
	`positive_example` text,
	`negative_example` text,
	`note` text
);
--> statement-breakpoint
CREATE TABLE `evaluation_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`error` text,
	`finding_count` integer,
	`attempt` integer DEFAULT 1 NOT NULL,
	`input_tokens` integer,
	`output_tokens` integer,
	`started_at` integer NOT NULL,
	`finished_at` integer
);
--> statement-breakpoint
CREATE INDEX `evaluation_jobs_session` ON `evaluation_jobs` (`session_id`);--> statement-breakpoint
CREATE TABLE `evaluations` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`skill_id` text NOT NULL,
	`principle_id` text,
	`observation` text NOT NULL,
	`quote` text NOT NULL,
	`next_step` text NOT NULL,
	`alternative` text,
	`source` text NOT NULL,
	`confidence` text NOT NULL,
	`score` real,
	`replay_from_turn` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `evaluations_session` ON `evaluations` (`session_id`);--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'me' NOT NULL,
	`title` text NOT NULL,
	`type` text NOT NULL,
	`event_date` integer NOT NULL,
	`goal` text,
	`audience` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `mission_calibrations` (
	`id` text PRIMARY KEY NOT NULL,
	`mission_id` text NOT NULL,
	`predicted_rejection_pct` integer,
	`predicted_discomfort` integer,
	`predicted_fear` text,
	`actual_outcome` text,
	`actual_discomfort` integer,
	`fear_materialized` integer,
	`resolved_at` integer
);
--> statement-breakpoint
CREATE INDEX `mission_calibrations_mission` ON `mission_calibrations` (`mission_id`);--> statement-breakpoint
CREATE TABLE `mission_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`level` integer NOT NULL,
	`title` text NOT NULL,
	`skill_ids` text NOT NULL,
	`template` text NOT NULL,
	`success_criterion` text NOT NULL,
	`prediction_prompts` text NOT NULL,
	`note` text
);
--> statement-breakpoint
CREATE TABLE `missions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'me' NOT NULL,
	`template_id` text,
	`trigger` text NOT NULL,
	`location` text NOT NULL,
	`action` text NOT NULL,
	`skill_ids` text DEFAULT '[]',
	`due_at` integer,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `personas` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`role` text,
	`short_description` text NOT NULL,
	`initial_state` text NOT NULL,
	`state_dynamics` text DEFAULT '[]',
	`exit_threshold` integer DEFAULT 2 NOT NULL,
	`trains_skills` text DEFAULT '[]',
	`typical_lines` text DEFAULT '[]',
	`is_assumption` integer DEFAULT false NOT NULL,
	`assumption_note` text,
	`training_note` text
);
--> statement-breakpoint
CREATE TABLE `principles` (
	`id` text PRIMARY KEY NOT NULL,
	`statement` text NOT NULL,
	`domain` text,
	`evidence` text NOT NULL,
	`source_ids` text DEFAULT '[]',
	`is_myth` integer DEFAULT false NOT NULL,
	`counter_statement` text,
	`note` text
);
--> statement-breakpoint
CREATE TABLE `reflections` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'me' NOT NULL,
	`occurred_at` integer NOT NULL,
	`situation` text NOT NULL,
	`person_role` text NOT NULL,
	`what_worked` text,
	`what_was_hard` text,
	`outcome` text,
	`own_feeling` text,
	`read_interest_estimate` integer,
	`read_interest_actual` integer,
	`read_resolved_at` integer
);
--> statement-breakpoint
CREATE TABLE `scenarios` (
	`id` text PRIMARY KEY NOT NULL,
	`world` text NOT NULL,
	`title` text NOT NULL,
	`situation` text NOT NULL,
	`goal` text NOT NULL,
	`target_skills` text NOT NULL,
	`persona_ids` text NOT NULL,
	`has_business_goal` integer NOT NULL,
	`is_winnable` integer NOT NULL,
	`difficulty` integer NOT NULL,
	`training_note` text
);
--> statement-breakpoint
CREATE TABLE `session_turns` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`turn_index` integer NOT NULL,
	`speaker` text NOT NULL,
	`content` text NOT NULL,
	`modality` text DEFAULT 'text' NOT NULL,
	`response_time_ms` integer,
	`persona_state` text,
	`is_replay_of` text,
	`input_tokens` integer,
	`output_tokens` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_turns_stelle` ON `session_turns` (`session_id`,`turn_index`);--> statement-breakpoint
CREATE TABLE `skills` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`layer` text NOT NULL,
	`description` text,
	`why_it_matters` text,
	`depends_on` text DEFAULT '[]',
	`principle_ids` text DEFAULT '[]',
	`trained_by` text DEFAULT '[]',
	`is_machine_measurable` integer DEFAULT false NOT NULL,
	`mvp_scored` integer DEFAULT false NOT NULL,
	`levels` text,
	`common_mistakes` text DEFAULT '[]',
	`positive_indicators` text DEFAULT '[]',
	`negative_indicators` text DEFAULT '[]',
	`note` text
);
--> statement-breakpoint
CREATE TABLE `sources` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`authors` text,
	`year` integer,
	`publication` text,
	`type` text,
	`evidence` text NOT NULL,
	`relevance` integer,
	`url` text,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `user_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text DEFAULT 'me' NOT NULL,
	`scenario_id` text NOT NULL,
	`persona_id` text NOT NULL,
	`target_skill_ids` text NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`ended_by` text,
	`replay_from_turn` integer,
	`replay_old_text` text
);
--> statement-breakpoint
CREATE TABLE `warmups` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`duration_seconds` integer NOT NULL,
	`skill_ids` text NOT NULL,
	`principle_id` text NOT NULL,
	`instruction` text NOT NULL,
	`why` text NOT NULL
);
