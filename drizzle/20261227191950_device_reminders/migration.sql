CREATE TABLE "reminder_schedule" (
	"key" text PRIMARY KEY,
	"task_id" text NOT NULL,
	"date" text NOT NULL,
	"kind" text NOT NULL,
	"target" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reminder_worker" (
	"id" integer PRIMARY KEY,
	"checked_at" timestamp with time zone NOT NULL,
	"missed" integer DEFAULT 0 NOT NULL,
	"enabled" boolean NOT NULL
);
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "push_mode" text DEFAULT 'detail' NOT NULL;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "subscribed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sent_reminders" ADD COLUMN "target" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sent_reminders" ADD COLUMN "attempted" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sent_reminders" ADD COLUMN "status" text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "sent_reminders" ADD COLUMN "attempts" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "sent_reminders" ADD COLUMN "retry_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sent_reminders" ADD COLUMN "code" integer;