CREATE TABLE "warmups" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"duration_seconds" integer NOT NULL,
	"skill_ids" jsonb NOT NULL,
	"principle_id" text NOT NULL,
	"instruction" text NOT NULL,
	"why" text NOT NULL
);
