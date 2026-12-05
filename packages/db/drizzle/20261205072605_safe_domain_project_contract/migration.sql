-- Belt-and-braces idempotent expand + contract for domain_project.organization_id.
--
-- The migration runner applies all pending migrations atomically, so A
-- (20261205051633) and B (20261205051645) always land together. This file is
-- therefore a no-op on any database that ran A and B; it is kept as a safety
-- net for manually patched databases.
ALTER TABLE "domain_project" ADD COLUMN IF NOT EXISTS "organization_id" text;--> statement-breakpoint

DO $$
BEGIN
	IF EXISTS (
		SELECT 1
		FROM information_schema.columns
		WHERE table_schema = 'public'
			AND table_name = 'domain_project'
			AND column_name = 'clerk_organization_id'
	) THEN
		UPDATE "domain_project"
		SET "organization_id" = "clerk_organization_id"
		WHERE "organization_id" IS NULL;
	END IF;
END $$;--> statement-breakpoint

ALTER TABLE "domain_project" DROP COLUMN IF EXISTS "clerk_organization_id";
