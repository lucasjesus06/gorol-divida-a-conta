ALTER TABLE "outings" ADD COLUMN "icon_emoji" text;--> statement-breakpoint
ALTER TABLE "outings" ADD COLUMN "icon_color" text DEFAULT 'violet' NOT NULL;--> statement-breakpoint
ALTER TABLE "outings" ADD COLUMN "icon_shine" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "outings" ADD CONSTRAINT "outings_icon_emoji_valid" CHECK ("outings"."icon_emoji" is null or "outings"."icon_emoji" in ('🍺', '🎂', '🍖', '🏖️', '🍕', '⚽', '🎸', '🏠', '✈️', '🎉', '🎮', '💼'));--> statement-breakpoint
ALTER TABLE "outings" ADD CONSTRAINT "outings_icon_color_valid" CHECK ("outings"."icon_color" in ('violet', 'mint', 'pink', 'blue', 'amber', 'orange'));