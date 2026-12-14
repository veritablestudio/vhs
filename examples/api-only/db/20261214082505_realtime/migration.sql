CREATE SCHEMA "vhs";
--> statement-breakpoint
CREATE TABLE "vhs"."outbox" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"channel" text NOT NULL,
	"user_id" text,
	"actor_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "outbox_channel_created_at" ON "vhs"."outbox" ("channel","created_at");