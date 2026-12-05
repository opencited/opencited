# `@opencited/auth`

Better Auth server and client for OpenCited. Sign-in is Google OAuth (when configured) plus email magic link. Organizations come from Better Auth's organization plugin; a personal organization is created automatically at first sign-in.

## Env vars (names only)

| Name | Required | Purpose |
|---|---|---|
| `BETTER_AUTH_SECRET` | yes | Signing secret (at least 32 characters) |
| `BETTER_AUTH_URL` | production / staging | Canonical URL of the deployment. Preview deployments fall back to `https://${VERCEL_BRANCH_URL ?? VERCEL_URL}`; local runs fall back to `http://localhost:3000` |
| `RESEND_API_KEY` | yes | Resend API key for magic links and invitations |
| `AUTH_FROM_EMAIL` | no | From-address; falls back to `SCAN_FROM_EMAIL` |
| `SCAN_FROM_EMAIL` | fallback | Existing scan from-address |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | Google sign-in is enabled only when both are set |
| `OAUTH_PROXY_SECRET` | no | Enables `oAuthProxy` for Vercel preview OAuth |
| `AUTH_PREVIEW_ORIGIN_PATTERN` | no | Project-scoped preview origin glob, for example `https://opencited-*-utkarsh-anands-projects-a49ed81f.vercel.app` |
| `AUTH_TEST_MODE` | no | QA bypass; refused on production deployments |
| `AUTH_TEST_SECRET` | no | Secret required by the QA bypass (at least 32 characters) |

Magic-link and invitation delivery require a verified sending domain in Resend. In production, an `@resend.dev` from-address is rejected at send time.

## Base URL

`resolveBaseUrl` picks the URL used for magic links, invitation links, and `trustedOrigins`:

1. `BETTER_AUTH_URL` when set.
2. On `VERCEL_ENV=preview`: `https://${VERCEL_BRANCH_URL ?? VERCEL_URL}`.
3. `http://localhost:3000` in development and tests.
4. Otherwise this throws and names `BETTER_AUTH_URL`; production and staging must set it.

A non-Vercel `next build` runs with `NODE_ENV=production`, so it also requires `BETTER_AUTH_URL`.

## Trusted origins

`trustedOrigins` always includes the current base URL, the production URL (`VERCEL_PROJECT_PRODUCTION_URL` when present), `https://staging.opencited.com`, and `http://localhost:3000`. Production also trusts the project-scoped preview pattern from `AUTH_PREVIEW_ORIGIN_PATTERN` because the OAuth proxy redirects back to the preview deployment. Preview deployments additionally trust the exact `VERCEL_URL` and `VERCEL_BRANCH_URL` hosts.

There is no bare `https://*.vercel.app` entry. Set `AUTH_PREVIEW_ORIGIN_PATTERN` to this project's own Vercel host glob. The current project uses:

```
AUTH_PREVIEW_ORIGIN_PATTERN="https://opencited-*-utkarsh-anands-projects-a49ed81f.vercel.app"
```

This one value covers both the deployment URL (`opencited-<hash>-…`) and the branch URL (`opencited-web-git-<branch>-…`), because the real deployment URL prefix is `opencited-`. A glob can match any Vercel project whose name fits the pattern, so keep it as narrow as the real URLs allow. If the variable is unset, no preview wildcard is trusted.

## Database

The auth tables live in `packages/db/src/schema/auth.ts` and are generated from Better Auth's Drizzle schema. Regenerate them from `packages/auth` with:

```sh
bunx auth@latest generate --config ./auth.generate.ts --adapter drizzle --dialect postgresql
```

The adapter uses the relations-v2 entrypoint:

```ts
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
```

The app uses one long-lived Neon pool (`getDbInstance()` in `@opencited/db`), created lazily and reused for the process lifetime.

### Migrations: expand and contract in this PR

This PR ships the expand and the contract together:

- **Migration A** (`20261205051633_public_layla_miller`) creates the Better Auth tables, adds `domain_project.organization_id`, and copies the old tenant id into it.
- **Migration B** (`20261205051645_outstanding_satana`) drops `domain_project.clerk_organization_id`.
- **Rate limit and index** (`20261205072548_goofy_star_brand`) adds the auth `rate_limit` table and the `domain_project.organization_id` index.
- **Safety net** (`20261205072605_safe_domain_project_contract`) repeats the same three steps with `ADD COLUMN IF NOT EXISTS`, a guarded backfill that is a no-op once the old column is gone, and `DROP COLUMN IF EXISTS`. It is a belt-and-braces no-op on any database that ran A and B, kept for manually patched databases.

drizzle-kit applies all pending migrations in a single transaction, tracked by name, so A, B, and the later migrations land together.

The Vercel build command is `turbo run migrate build`, so every preview build applies all pending migrations to the shared database. **Once any preview build runs, the shared staging/preview database no longer has `clerk_organization_id`, and `main`/staging (still on Clerk) is expected to be broken until this PR merges.** Production migrates at merge.

### Remapping the existing brand after the owner signs in

Migration A and the safety net copy the old Clerk organization id into `organization_id`, so the existing brand is not attached to the new Better Auth organization yet. After the first sign-in, find the personal organization and point the existing project at it:

```sql
SELECT id, name, slug FROM organization;

UPDATE domain_project
SET organization_id = '<paste organization.id>'
WHERE organization_id IS NULL OR organization_id LIKE 'org_%';
```

The in-migration backfill already covers rows created by `main` while Clerk was live. If there is more than one `domain_project` row, use a specific project `id` in the `WHERE` clause instead.

**Do not use the onboarding wizard for the existing brand.** The wizard creates a second `domain_project` row, leaving the original project and its crawls orphaned.

## Rate limiting

Better Auth rate limiting uses `storage: "database"` and the `rate_limit` table, so limits are shared across serverless instances. The defaults are 60 requests per 60 seconds per IP + path, with stricter rules:

- `/sign-in/magic-link`: 3 per 60 seconds.
- `/organization/invite-member`: 5 per 60 seconds.

## QA bypass

Set `AUTH_TEST_MODE=true` and `AUTH_TEST_SECRET` (at least 32 characters) on a non-production deployment. The sign-in page then shows a test form that accepts addresses matching:

```
/^opencited-qa\+[^@\s]+@example\.com$/
```

The module refuses to start when `AUTH_TEST_MODE` is enabled with `VERCEL_ENV=production`, or when `VERCEL_ENV` is unset and `NODE_ENV=production`. The test route rejects a request whose `Origin` header is present and not trusted, and applies a best-effort in-memory limit of 10 attempts per IP per minute.

## OAuth proxy

Set `OAUTH_PROXY_SECRET` on preview deployments, staging, and production. The plugin is registered only when the secret is present, with `productionURL` set to `VERCEL_PROJECT_PRODUCTION_URL` when available (falling back to the resolved base URL).
