-- SERAK v1.7.0: Single System Owner Lock & Global Feature Flags (enabled_modules)
ALTER TABLE "employees" ADD COLUMN IF NOT EXISTS "is_system_owner" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_employees_single_system_owner" ON "employees" USING btree ("is_system_owner") WHERE "is_system_owner" = true;--> statement-breakpoint
UPDATE "employees"
SET "is_system_owner" = true,
    "updated_at" = now()
WHERE "id" = (
	SELECT "id"
	FROM "employees"
	WHERE "role" = 'admin' AND "status" = 'active'
	ORDER BY "created_at" ASC
	LIMIT 1
)
AND NOT EXISTS (
	SELECT 1
	FROM "employees"
	WHERE "is_system_owner" = true
);--> statement-breakpoint
INSERT INTO "system_settings" ("key", "value_json", "description")
VALUES (
	'enabled_modules',
	'{"hr_requests": true, "approvals": true, "assets": true, "tickets": true, "announcements": true, "analytics": true, "chatter": true}'::jsonb,
	'Konfigurasi modul fitur global SERAK (Owner-only feature flags).'
)
ON CONFLICT ("key") DO NOTHING;
