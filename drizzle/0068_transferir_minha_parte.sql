CREATE TABLE "debt_transfer_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transfer_id" uuid NOT NULL,
	"creditor_id" uuid NOT NULL,
	"amount_cents" bigint NOT NULL,
	CONSTRAINT "debt_transfer_items_amount_positive" CHECK ("debt_transfer_items"."amount_cents" > 0)
);
--> statement-breakpoint
ALTER TABLE "debt_transfer_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "debt_transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"outing_id" uuid NOT NULL,
	"from_id" uuid NOT NULL,
	"to_id" uuid NOT NULL,
	"amount_cents" bigint NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "debt_transfers_status_valid" CHECK ("debt_transfers"."status" in ('pending', 'accepted', 'declined', 'cancelled')),
	CONSTRAINT "debt_transfers_amount_positive" CHECK ("debt_transfers"."amount_cents" > 0),
	CONSTRAINT "debt_transfers_different_people" CHECK ("debt_transfers"."from_id" <> "debt_transfers"."to_id"),
	CONSTRAINT "debt_transfers_decided_matches_status" CHECK (("debt_transfers"."status" = 'pending') = ("debt_transfers"."decided_at" is null))
);
--> statement-breakpoint
ALTER TABLE "debt_transfers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_kind_valid";--> statement-breakpoint
ALTER TABLE "debt_transfer_items" ADD CONSTRAINT "debt_transfer_items_transfer_id_debt_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "public"."debt_transfers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debt_transfer_items" ADD CONSTRAINT "debt_transfer_items_creditor_id_people_id_fk" FOREIGN KEY ("creditor_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debt_transfers" ADD CONSTRAINT "debt_transfers_outing_id_outings_id_fk" FOREIGN KEY ("outing_id") REFERENCES "public"."outings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debt_transfers" ADD CONSTRAINT "debt_transfers_from_id_people_id_fk" FOREIGN KEY ("from_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "debt_transfers" ADD CONSTRAINT "debt_transfers_to_id_people_id_fk" FOREIGN KEY ("to_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "debt_transfer_items_creditor_idx" ON "debt_transfer_items" USING btree ("transfer_id","creditor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "debt_transfers_one_pending_idx" ON "debt_transfers" USING btree ("outing_id","from_id") WHERE "debt_transfers"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "debt_transfers_outing_idx" ON "debt_transfers" USING btree ("outing_id","status");--> statement-breakpoint
CREATE INDEX "debt_transfers_to_idx" ON "debt_transfers" USING btree ("to_id","status");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_kind_valid" CHECK ("notifications"."kind" in ('guest_requested_account', 'join_requested', 'payment_declared', 'bill_part_transferred', 'payment_reminder', 'outing_closed', 'participant_removed', 'participant_left', 'closing_vote_requested', 'closing_vote_resolved', 'outing_reopened', 'amnesty_granted', 'shared_fund_requested', 'shared_fund_resolved', 'payment_receipt_review', 'payment_contested', 'ownership_offered', 'ownership_answered', 'ownership_changed', 'ownership_received', 'debt_transfer_requested', 'debt_transfer_answered'));