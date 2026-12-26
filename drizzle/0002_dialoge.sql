CREATE TABLE `dialogs` (
	`id` text PRIMARY KEY NOT NULL,
	`scenario_id` text NOT NULL,
	`persona_id` text NOT NULL,
	`steps` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rueckfragen` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`step_id` text NOT NULL,
	`question` text NOT NULL,
	`answer` text NOT NULL,
	`input_tokens` integer,
	`output_tokens` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `rueckfragen_session` ON `rueckfragen` (`session_id`);--> statement-breakpoint
ALTER TABLE `session_turns` ADD `option_id` text;