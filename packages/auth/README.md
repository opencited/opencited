# `@opencited/auth`

Better Auth server and client for OpenCited. Sign-in is Google OAuth (when configured) plus email magic link. Organizations come from Better Auth's organization plugin; a personal organization is created automatically at first sign-in.

## Env vars (names only)

| Name | Required | Purpose |
|---|---|---|
| `BETTER_AUTH_SECRET` | yes | Signing secret (at least 32 characters) |
| `BETTER_AUTH_URL` | yes | Canonical URL of the deployment |
| `RESEND_API_KEY` | yes | Resend API key for magic links and invitations |
| `AUTH_FROM_EMAIL` | no | From-address; falls back to `SCAN_FROM_EMAIL` |
| `SCAN_FROM_EMAIL` | fallback | Existing scan from-address |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | Google sign-in is enabled only when both are set |
| `OAUTH_PROXY_SECRET` | no | Enables `oAuthProxy` for Vercel preview OAuth |
| `AUTH_TEST_MODE` | no | QA bypass; refused on production deployments |
| `AUTH_TEST_SECRET` | no | Secret required by the QA bypass |

Magic-link and invitation delivery require a verified sending domain in Resend. In production, an `@resend.dev` from-address is rejected at send time.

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

### Migrations: expand then contract

- **Migration A** (`20261205051633_public_layla_miller`) is additive: it creates the Better Auth tables, adds `domain_project.organization_id`, and copies the old tenant id into it. It is safe to apply to the shared staging/preview database while `main` still runs Clerk.
- **Migration B** (`20261205051645_outstanding_satana`) drops `domain_project.clerk_organization_id`. Apply it only after the new auth code is deployed to that database.

Apply A, deploy the new code, verify, then apply B. On production you can apply A immediately before the production deploy and B after the new code is live.

### Remapping the existing brand after the owner signs in

Migration A copies the old Clerk organization id into `organization_id`, so the existing brand is not attached to the new Better Auth organization yet. After the first sign-in, find the personal organization and point the existing project at it:

```sql
SELECT id, name, slug FROM organization;

UPDATE domain_project
SET organization_id = '<paste organization.id>'
WHERE organization_id LIKE 'org_%';
```

If there is more than one `domain_project` row, use a specific project `id` in the `WHERE` clause instead.

**Do not use the onboarding wizard for the existing brand.** The wizard creates a second `domain_project` row, leaving the original project and its crawls orphaned.

## QA bypass

Set `AUTH_TEST_MODE=true` and `AUTH_TEST_SECRET` on a non-production deployment. The sign-in page then shows a test form that accepts addresses matching:

```
/^opencited-qa\+.+@example\.com$/
```

The module refuses to start when `AUTH_TEST_MODE` is enabled with `VERCEL_ENV=production`, or when `VERCEL_ENV` is unset and `NODE_ENV=production`.

## OAuth proxy

Set `OAUTH_PROXY_SECRET` on preview deployments (and on the production deployment it proxies to). The plugin is registered only when the secret is present, with `productionURL` set to `BETTER_AUTH_URL`.
