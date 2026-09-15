ALTER TABLE "evaluation_jobs" ADD COLUMN "input_tokens" integer;--> statement-breakpoint
ALTER TABLE "evaluation_jobs" ADD COLUMN "output_tokens" integer;--> statement-breakpoint
ALTER TABLE "session_turns" ADD COLUMN "input_tokens" integer;--> statement-breakpoint
ALTER TABLE "session_turns" ADD COLUMN "output_tokens" integer;