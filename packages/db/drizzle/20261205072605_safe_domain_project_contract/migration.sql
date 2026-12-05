-- Expand + contract safety net for domain_project.organization_id.
--
-- Migrations A (20261205051633) and B (20261205051645) already perform the
-- expand, backfill, and drop in order. A preview build may have applied one or
-- both against the shared staging/preview database, so this migration repeats
-- the same three steps idempotently. It is a no-op on a database that already
-- saw A and B, and it repairs a database that only saw A.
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
