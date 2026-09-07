CREATE TABLE "events" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text DEFAULT 'me' NOT NULL,
	"title" text NOT NULL,
	"type" text NOT NULL,
	"event_date" timestamp NOT NULL,
	"goal" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
