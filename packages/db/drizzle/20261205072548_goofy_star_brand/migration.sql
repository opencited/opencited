CREATE TABLE IF NOT EXISTS "rate_limit" (
	"id" text PRIMARY KEY UNIQUE,
	"key" text NOT NULL UNIQUE,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "domain_project_organization_id_idx" ON "domain_project" ("organization_id");
