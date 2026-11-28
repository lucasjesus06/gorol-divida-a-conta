CREATE TABLE "pix_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"type" text NOT NULL,
	"value" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pix_keys_type_valid" CHECK ("pix_keys"."type" in ('cpf', 'cnpj', 'phone', 'email', 'random')),
	CONSTRAINT "pix_keys_value_filled" CHECK (length(btrim("pix_keys"."value")) > 0)
);
--> statement-breakpoint
ALTER TABLE "pix_keys" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pix_keys" ADD CONSTRAINT "pix_keys_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pix_keys_person_key_idx" ON "pix_keys" USING btree ("person_id","type","value");--> statement-breakpoint
CREATE UNIQUE INDEX "pix_keys_one_default_idx" ON "pix_keys" USING btree ("person_id") WHERE "pix_keys"."is_default";--> statement-breakpoint
INSERT INTO "pix_keys" ("person_id", "type", "value", "is_default") SELECT "id", "pix_key_type", "pix_key", true FROM "people" WHERE "pix_key" IS NOT NULL AND "pix_key_type" IS NOT NULL;
