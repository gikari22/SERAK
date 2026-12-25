ALTER TABLE "asset_categories" ADD COLUMN "max_loan_days_override" integer;--> statement-breakpoint
ALTER TABLE "asset_categories" ADD COLUMN "grace_period_days_override" integer;--> statement-breakpoint
ALTER TABLE "asset_categories" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;