-- Bagian A: Maintenance Routing & Ticket-Asset Link
ALTER TABLE "asset_categories" ADD COLUMN IF NOT EXISTS "maintenance_department_id" uuid;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "asset_categories" ADD CONSTRAINT "asset_categories_maintenance_department_id_departments_id_fk" FOREIGN KEY ("maintenance_department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "maintenance_department_id" uuid;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "assets" ADD CONSTRAINT "assets_maintenance_department_id_departments_id_fk" FOREIGN KEY ("maintenance_department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "linked_asset_id" uuid;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "tickets" ADD CONSTRAINT "tickets_linked_asset_id_assets_id_fk" FOREIGN KEY ("linked_asset_id") REFERENCES "public"."assets"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tickets_linked_asset_id" ON "tickets" USING btree ("linked_asset_id");--> statement-breakpoint
-- Bagian B: Langganan & Lisensi Digital SaaS
DO $$ BEGIN
	CREATE TYPE "public"."subscription_billing_cycle" AS ENUM('monthly', 'quarterly', 'yearly');
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
	CREATE TYPE "public"."subscription_status" AS ENUM('active', 'paused', 'cancelled');
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
	CREATE TYPE "public"."subscription_seat_status" AS ENUM('active', 'revoked');
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "software_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(150) NOT NULL,
	"vendor" varchar(120) NOT NULL,
	"category" varchar(80) NOT NULL,
	"billing_cycle" "subscription_billing_cycle" DEFAULT 'monthly' NOT NULL,
	"cost_per_cycle" integer NOT NULL,
	"currency" varchar(8) DEFAULT 'IDR' NOT NULL,
	"total_seats" integer DEFAULT 1 NOT NULL,
	"renewal_date" date NOT NULL,
	"owner_department_id" uuid NOT NULL,
	"pic_employee_id" uuid,
	"status" "subscription_status" DEFAULT 'active' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chk_subscription_cost_non_negative" CHECK ("cost_per_cycle" >= 0),
	CONSTRAINT "chk_subscription_total_seats_positive" CHECK ("total_seats" >= 1)
);--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "software_subscriptions" ADD CONSTRAINT "software_subscriptions_owner_department_id_departments_id_fk" FOREIGN KEY ("owner_department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "software_subscriptions" ADD CONSTRAINT "software_subscriptions_pic_employee_id_employees_id_fk" FOREIGN KEY ("pic_employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_software_subscriptions_owner_dept" ON "software_subscriptions" USING btree ("owner_department_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_software_subscriptions_renewal_date" ON "software_subscriptions" USING btree ("renewal_date");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "subscription_seats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subscription_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"account_email" varchar(180),
	"status" "subscription_seat_status" DEFAULT 'active' NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	"notes" text
);--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "subscription_seats" ADD CONSTRAINT "subscription_seats_subscription_id_software_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."software_subscriptions"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "subscription_seats" ADD CONSTRAINT "subscription_seats_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "subscription_seats" ADD CONSTRAINT "subscription_seats_revoked_by_employees_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_unique_active_subscription_seat" ON "subscription_seats" USING btree ("subscription_id","employee_id") WHERE "status" = 'active';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_subscription_seats_employee_active" ON "subscription_seats" USING btree ("employee_id") WHERE "status" = 'active';
