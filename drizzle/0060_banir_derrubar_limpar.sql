CREATE TABLE "access_bans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"value" text NOT NULL,
	"person_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lifted_at" timestamp with time zone,
	"lifted_by" uuid,
	CONSTRAINT "access_bans_kind_valid" CHECK ("access_bans"."kind" in ('email', 'phone')),
	CONSTRAINT "access_bans_value_filled" CHECK (length(btrim("access_bans"."value")) > 0),
	CONSTRAINT "access_bans_lifted_matches" CHECK (("access_bans"."lifted_at" is null) = ("access_bans"."lifted_by" is null))
);
--> statement-breakpoint
ALTER TABLE "access_bans" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "access_removals" DROP CONSTRAINT "access_removals_action_valid";--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "sessions_valid_after" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "access_bans" ADD CONSTRAINT "access_bans_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_bans" ADD CONSTRAINT "access_bans_created_by_people_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_bans" ADD CONSTRAINT "access_bans_lifted_by_people_id_fk" FOREIGN KEY ("lifted_by") REFERENCES "public"."people"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "access_bans_active_idx" ON "access_bans" USING btree ("kind","value") WHERE "access_bans"."lifted_at" is null;--> statement-breakpoint
CREATE INDEX "access_bans_person_idx" ON "access_bans" USING btree ("person_id");--> statement-breakpoint
ALTER TABLE "access_removals" ADD CONSTRAINT "access_removals_action_valid" CHECK ("access_removals"."action" in ('drop', 'ban', 'unban', 'erase', 'keep', 'restore'));