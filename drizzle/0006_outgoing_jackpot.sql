ALTER TABLE "evaluations" ADD COLUMN "alternative" text;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD COLUMN "replay_from_turn" integer;--> statement-breakpoint
ALTER TABLE "user_sessions" ADD COLUMN "replay_old_text" text;