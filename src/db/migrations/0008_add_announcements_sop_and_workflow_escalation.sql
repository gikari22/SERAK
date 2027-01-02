-- Bagian A: Pengumuman, Memo & Pusat SOP + Read Receipts
DO $$ BEGIN
	CREATE TYPE "public"."announcement_category" AS ENUM('pengumuman', 'memo', 'sop');
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "category" "announcement_category" DEFAULT 'pengumuman' NOT NULL;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "document_url" text;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "is_pinned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "requires_acknowledgment" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "published_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "announcements" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
DO $$ BEGIN
	IF EXISTS (
		SELECT 1 FROM information_schema.columns
		WHERE table_schema = 'public' AND table_name = 'announcements' AND column_name = 'start_date'
	) THEN
		ALTER TABLE "announcements" ALTER COLUMN "start_date" DROP NOT NULL;
	END IF;
	IF EXISTS (
		SELECT 1 FROM information_schema.columns
		WHERE table_schema = 'public' AND table_name = 'announcements' AND column_name = 'end_date'
	) THEN
		ALTER TABLE "announcements" ALTER COLUMN "end_date" DROP NOT NULL;
	END IF;
END $$;--> statement-breakpoint
ALTER TABLE "announcements" DROP CONSTRAINT IF EXISTS "announcements_target_department_id_departments_id_fk";--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "announcements" ADD CONSTRAINT "announcements_target_department_id_departments_id_fk" FOREIGN KEY ("target_department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_announcements_active_pinned_published" ON "announcements" USING btree ("is_active","is_pinned","published_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_announcements_target_dept" ON "announcements" USING btree ("target_department_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "announcement_reads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"announcement_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "announcement_reads" ADD CONSTRAINT "announcement_reads_announcement_id_announcements_id_fk" FOREIGN KEY ("announcement_id") REFERENCES "public"."announcements"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "announcement_reads" ADD CONSTRAINT "announcement_reads_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_announcement_reads_announcement_employee" ON "announcement_reads" USING btree ("announcement_id","employee_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_announcement_reads_employee" ON "announcement_reads" USING btree ("employee_id");--> statement-breakpoint
-- Bagian B: Workflow Rules, Approver Delegations OOO & Escalation Engine
ALTER TABLE "approval_rules" ADD COLUMN IF NOT EXISTS "escalation_hours" integer DEFAULT 48 NOT NULL;--> statement-breakpoint
UPDATE "approval_rules"
SET "escalation_hours" = GREATEST(1, LEAST(720, ROUND("escalate_after_minutes" / 60.0)::integer))
WHERE "escalate_after_minutes" IS NOT NULL;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "approval_rules" ADD CONSTRAINT "chk_approval_rules_escalation_hours" CHECK ("escalation_hours" >= 1 AND "escalation_hours" <= 720);
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
ALTER TABLE "approver_delegations" ADD COLUMN IF NOT EXISTS "reason" text;--> statement-breakpoint
ALTER TABLE "approver_delegations" ADD COLUMN IF NOT EXISTS "created_by" uuid;--> statement-breakpoint
ALTER TABLE "approver_delegations" ADD COLUMN IF NOT EXISTS "revoked_at" timestamp with time zone;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "approver_delegations" ADD CONSTRAINT "approver_delegations_created_by_employees_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."employees"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_approver_delegations_active_dates" ON "approver_delegations" USING btree ("lead_id","is_active","start_date","end_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_approver_delegations_delegate_active" ON "approver_delegations" USING btree ("delegate_id","is_active","start_date","end_date");--> statement-breakpoint
ALTER TABLE "requests" ADD COLUMN IF NOT EXISTS "escalated_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_requests_pending_escalation_sweep" ON "requests" USING btree ("status","lead_deadline_at") WHERE "status" = 'waiting_lead' AND "escalated_at" IS NULL;
