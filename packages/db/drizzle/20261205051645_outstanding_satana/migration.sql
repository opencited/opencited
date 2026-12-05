-- Migration B: drop the deprecated Clerk tenant column.
-- Apply only after the new Better Auth code is deployed to that database.
-- Do NOT apply this to the shared staging/preview database until main/staging
-- is running the new code. Production can apply A, deploy, then B (or A+B
-- immediately before the production deploy).
ALTER TABLE "domain_project" DROP COLUMN "clerk_organization_id";