CREATE TABLE "access_removals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"done_by" uuid NOT NULL,
	"action" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "access_removals_action_valid" CHECK ("access_removals"."action" in ('keep', 'erase', 'restore'))
);
--> statement-breakpoint
ALTER TABLE "access_removals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "access_revoked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "access_revoked_by" uuid;--> statement-breakpoint
ALTER TABLE "access_removals" ADD CONSTRAINT "access_removals_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_removals" ADD CONSTRAINT "access_removals_done_by_people_id_fk" FOREIGN KEY ("done_by") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_removals_person_idx" ON "access_removals" USING btree ("person_id","created_at");