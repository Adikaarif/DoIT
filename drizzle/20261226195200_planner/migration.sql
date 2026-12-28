CREATE TABLE "devices" (
	"id" text PRIMARY KEY,
	"expires" timestamp with time zone NOT NULL,
	"subscription" jsonb
);
--> statement-breakpoint
CREATE TABLE "planners" (
	"id" integer PRIMARY KEY,
	"version" integer DEFAULT 1 NOT NULL,
	"latest" text,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sent_reminders" (
	"key" text PRIMARY KEY,
	"created" timestamp with time zone DEFAULT now() NOT NULL
);
