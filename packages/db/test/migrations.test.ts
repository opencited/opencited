import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getTableConfig } from "drizzle-orm/pg-core";
import { domainProjectTable } from "../src/schema/domainProject";

const drizzleDir = join(import.meta.dir, "..", "drizzle");

function migration(tag: string): string {
	return readFileSync(join(drizzleDir, tag, "migration.sql"), "utf8");
}

const expand = migration("20261205051633_public_layla_miller");
const contract = migration("20261205051645_outstanding_satana");
const safety = migration("20261205072605_safe_domain_project_contract");
const rateLimitAndIndex = migration("20261205072548_goofy_star_brand");

describe("domain_project Better Auth migration", () => {
	it("has no Clerk column in the Drizzle schema", () => {
		const columns = getTableConfig(domainProjectTable).columns.map(
			(column) => column.name,
		);
		expect(columns).toContain("organization_id");
		expect(columns).not.toContain("clerk_organization_id");
	});

	it("expands, backfills, then contracts in timestamp order", () => {
		expect(expand).toContain('ADD COLUMN "organization_id"');
		expect(expand).toContain('SET "organization_id" = "clerk_organization_id"');
		expect(contract).toContain(
			'ALTER TABLE "domain_project" DROP COLUMN "clerk_organization_id"',
		);
		expect("20261205051633" < "20261205051645").toBe(true);
		expect("20261205051645" < "20261205072605").toBe(true);
	});

	it("makes the contract safe to re-run on the shared database", () => {
		expect(safety).toContain('ADD COLUMN IF NOT EXISTS "organization_id"');
		expect(safety).toContain("information_schema.columns");
		expect(safety).toContain("column_name = 'clerk_organization_id'");
		expect(safety).toContain('DROP COLUMN IF EXISTS "clerk_organization_id"');
	});

	it("adds the organization_id index in a new additive migration", () => {
		expect(rateLimitAndIndex).toContain(
			'CREATE INDEX IF NOT EXISTS "domain_project_organization_id_idx"',
		);
	});

	it("adds the database rate-limit table idempotently", () => {
		expect(rateLimitAndIndex).toContain(
			'CREATE TABLE IF NOT EXISTS "rate_limit"',
		);
	});
});
