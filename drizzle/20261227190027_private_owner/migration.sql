CREATE TABLE "google_flows" (
	"id" text PRIMARY KEY,
	"state" text NOT NULL,
	"nonce" text NOT NULL,
	"verifier" text NOT NULL,
	"origin" text NOT NULL,
	"link_session" text,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_limits" (
	"action" text PRIMARY KEY,
	"attempts" integer NOT NULL,
	"until" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owners" (
	"id" integer PRIMARY KEY,
	"email" text NOT NULL,
	"password_hash" text,
	"google_sub" text,
	"reset_hash" text,
	"reset_expires" timestamp with time zone,
	CONSTRAINT "single_owner" CHECK ("id" = 1)
);
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "owner_id" integer;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "origin" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "session_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "label" text;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "last_seen" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_session_id_key" UNIQUE("session_id");--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_owner_id_owners_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "owners"("id");--> statement-breakpoint
ALTER TABLE "google_flows" ADD CONSTRAINT "google_flows_link_session_devices_id_fkey" FOREIGN KEY ("link_session") REFERENCES "devices"("id") ON DELETE CASCADE;