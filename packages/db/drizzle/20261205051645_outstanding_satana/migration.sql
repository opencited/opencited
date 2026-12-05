-- Migration B: drop the deprecated Clerk tenant column.
-- This PR expands and contracts in one go: drizzle-kit applies A, B and the
-- later migrations together in one transaction. Once any preview build
-- migrates, the shared staging/preview database loses the column and
-- main/staging (still on Clerk) breaks until this PR merges. Production
-- migrates at merge.
ALTER TABLE "domain_project" DROP COLUMN "clerk_organization_id";