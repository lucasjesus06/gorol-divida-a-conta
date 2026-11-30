CREATE TABLE "ocr_readings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"source" text NOT NULL,
	"image_width" integer,
	"image_height" integer,
	"size_bytes" integer NOT NULL,
	"duration_ms" integer NOT NULL,
	"text_length" integer NOT NULL,
	"refused" boolean DEFAULT false NOT NULL,
	"note_kind" text,
	"suggested_total_cents" bigint,
	"items_count" integer,
	"warnings_count" integer,
	"saved_total_cents" bigint,
	"saved_at" timestamp with time zone,
	"receipt_outcome" text,
	"issue_codes" text[] DEFAULT '{}'::text[] NOT NULL,
	"rating" text,
	"wrong_parts" text[] DEFAULT '{}'::text[] NOT NULL,
	"rated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ocr_readings_kind_valid" CHECK ("ocr_readings"."kind" in ('note', 'receipt')),
	CONSTRAINT "ocr_readings_source_valid" CHECK ("ocr_readings"."source" in ('photo', 'print', 'pdf_text', 'pdf_scan')),
	CONSTRAINT "ocr_readings_note_kind_valid" CHECK ("ocr_readings"."note_kind" is null or "ocr_readings"."note_kind" in ('invoice', 'card_slip', 'unknown')),
	CONSTRAINT "ocr_readings_outcome_valid" CHECK ("ocr_readings"."receipt_outcome" is null or "ocr_readings"."receipt_outcome" in ('settled', 'review', 'refused')),
	CONSTRAINT "ocr_readings_rating_valid" CHECK ("ocr_readings"."rating" is null or "ocr_readings"."rating" in ('good', 'bad')),
	CONSTRAINT "ocr_readings_rated_matches" CHECK (("ocr_readings"."rating" is null) = ("ocr_readings"."rated_at" is null)),
	CONSTRAINT "ocr_readings_saved_matches" CHECK (("ocr_readings"."saved_total_cents" is null) = ("ocr_readings"."saved_at" is null)),
	CONSTRAINT "ocr_readings_note_fields" CHECK ("ocr_readings"."kind" = 'note' or ("ocr_readings"."note_kind" is null and "ocr_readings"."suggested_total_cents" is null and "ocr_readings"."saved_total_cents" is null and "ocr_readings"."rating" is null)),
	CONSTRAINT "ocr_readings_receipt_fields" CHECK ("ocr_readings"."kind" = 'receipt' or "ocr_readings"."receipt_outcome" is null)
);
--> statement-breakpoint
ALTER TABLE "ocr_readings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "ocr_readings_created_idx" ON "ocr_readings" USING btree ("created_at");--> statement-breakpoint
-- Só o servidor grava e lê as leituras: nada pelo cliente comum.
revoke all on ocr_readings from authenticated;