# OpenCited

OpenCited is an open-source platform for Answer Engine Optimization (AEO) — helping you analyze, track, and improve your website's visibility in AI-powered answer engines like ChatGPT, Perplexity, Google AI Overviews, Claude, Gemini, and more.

Built for developers, indie hackers, and marketing teams who want to understand and act on where they appear (or don't) in AI-generated answers — without paying $200-500/month for closed-source tools.

OpenCited is MIT licensed, self-hostable, and puts no limits on workspaces, domains, or users in the open-source version.

## Tech Stack

- **Runtime**: Bun 1.3.10, Node 24.14.1
- **Framework**: Next.js 16 (App Router)
- **UI**: React 19, Tailwind CSS v4, shadcn/ui
- **Auth**: Better Auth (Google OAuth + email magic link)
- **Database**: Neon Postgres (serverless)
- **Job Queue**: BullMQ + Valkey (Redis fork)
- **Browser Automation**: Playwright (Chromium)
- **Code Quality**: Biome (linting + formatting), TypeScript (strict mode)

## What's inside

### Apps

- `apps/web` — Next.js 16 web application with Better Auth authentication
- `apps/worker` — BullMQ worker process for background jobs (browser crawling, AI analysis)

### Packages

- `@opencited/ui` — React component library (shadcn/ui components)
- `@opencited/queue` — BullMQ job registry and dispatch (shared between tRPC and worker)
- `@opencited/actions` — Reusable database action functions
- `@opencited/db` — Drizzle ORM + Neon Postgres
- `@opencited/auth` — Better Auth server/client (Google OAuth, magic link, organizations)
- `@opencited/trpc` — tRPC server and client
- `@opencited/browser-crawler` — Playwright-based browser automation
- `@opencited/crawler` — Sitemap fetching and parsing
- `@opencited/tailwind-config` — Shared Tailwind v4 theme and PostCSS config
- `@opencited/typescript-config` — Shared TypeScript configurations

## AI Visibility Score

OpenCited computes a peer-relative **AI Visibility Score** (0–100) that measures how well your brand appears in AI-generated answers. The score is a weighted composite of five sub-scores, normalised against your tracked competitors.

### Composite formula

```
visibilityScore = 0.35 × mentionScore
                + 0.25 × positionScore
                + 0.20 × citationScore
                + 0.10 × sentimentScore
                + 0.10 × coMentionScore
```

### Sub-scores

| Sub-score | Weight | Description |
|-----------|--------|-------------|
| **Mention** | 0.35 | Whether your brand appears in the response at all (0 or 100) |
| **Position** | 0.25 | How prominently your brand is positioned — earlier mentions score higher (logarithmic decay) |
| **Citation** | 0.20 | Whether your domain is cited as a source (binary per crawl, ratio at aggregate) |
| **Sentiment** | 0.10 | Whether the response tone toward your brand is positive, neutral, or negative (LLM-as-judge) |
| **Co-mention** | 0.10 | Your brand's share of all brand mentions in the response |

### Worked example

A user tracks 2 competitors for their brand `MyBrand` and runs 3 crawls of one prompt on Perplexity:

| Crawl | Mention | Position | Citation | Sentiment | Co-mention | Composite |
|-------|---------|----------|----------|-----------|------------|-----------|
| 1 | 100 | 100 (rank 1) | 0 | 100 (positive) | 25 (1 of 4) | 73 |
| 2 | 100 | 50 (rank 3) | 100 (cited) | 50 (neutral) | 25 (1 of 4) | 75 |
| 3 | 100 | 100 (rank 1) | 0 | 50 (neutral) | 50 (2 of 4) | 70 |

After min-max normalisation against the peer set:

```
visibilityScore(MyBrand, Perplexity) = 0.35×100 + 0.25×100 + 0.20×0 + 0.10×57 + 0.10×50
                                     = 35 + 25 + 0 + 5.7 + 5
                                     → 71
```

### v1 known limitations

- **Own-domain citations only** — third-party "earned media" citations are not scored (v1.1)
- **No within-sentence position** — ordinal rank among brands, not character offset
- **Peer-relative only** — score depends on your tracked competitors; no global category baseline
- **No temporal decay** — a 1-month-old crawl is weighted equally to yesterday's
- **Equal-weight cross-engine** — all engines with data contribute equally to the final score

### Learn more

- [ADR-0002: AI Visibility Score](docs/adr/0002-visibility-score.md) — architectural decision record
- [Full formula specification](docs/agents/visibility-score.md) — normative reference with glossary, deterministic guarantees, and validation criteria

## Getting Started

### Prerequisites

- **Bun** 1.3.10+
- **Node.js** 24.14.1+
- **Docker** (for Valkey/Redis)

### Install dependencies

```sh
bun install
```

### Start Valkey (Redis) for background jobs

```sh
docker compose up redis -d
```

### Set up environment variables

Create a `.env.local` file in the root directory:

```bash
# Database
DATABASE_URL="postgresql://..."

# Better Auth (Google OAuth + email magic link)
BETTER_AUTH_SECRET="..."          # random, at least 32 characters
BETTER_AUTH_URL="http://localhost:3000"  # optional locally; required in production and staging
# Optional. Project-scoped Vercel preview origin glob (no bare *.vercel.app).
# One value covers hash deployments and opencited-web-git branch aliases.
# A glob can match any Vercel project whose name fits the pattern; keep it narrow.
AUTH_PREVIEW_ORIGIN_PATTERN="https://opencited-*-utkarsh-anands-projects-a49ed81f.vercel.app"
GOOGLE_CLIENT_ID="..."            # optional; Google sign-in needs both Google values
GOOGLE_CLIENT_SECRET="..."
AUTH_FROM_EMAIL="..."             # optional; falls back to SCAN_FROM_EMAIL

# Email delivery (magic links + invitations)
RESEND_API_KEY="re_..."
SCAN_FROM_EMAIL="onboarding@resend.dev"
# Magic-link delivery needs a verified sending domain in Resend.
# Set AUTH_FROM_EMAIL or SCAN_FROM_EMAIL to an address on that domain.

# Redis (for BullMQ worker)
REDIS_URL="redis://localhost:6379"

# LLM Provider (for AI analysis)
LLM_PROVIDER="openai"  # or "groq", "openai-compatible"
LLM_API_KEY="sk-..."
LLM_MODEL="gpt-4o-mini"
# LLM_BASE_URL="https://api.openai.com/v1"  # required for openai-compatible
```

### Run development servers

```sh
bun run dev
```

This starts:
- **Web app** at http://localhost:3000
- **Worker** (background job processor)
- **Drizzle Studio** for database management

### Run a specific app

```sh
bun run dev --filter=web
```

## Commands

| Command | Description |
|---------|-------------|
| `bun run dev` | Start all dev servers |
| `bun run build` | Build all packages |
| `bun run tsc` | Type-check all packages |
| `bun run lint` | Lint and auto-fix with Biome |
| `bun run format` | Format with Biome |
| `bun run commit` | Create a commit with Commitizen |
| `bun run crawl-health-check` | Enqueue a manual daily crawl health check on the worker |
| `docker compose up redis` | Start Valkey (Redis) for background jobs |

## Self-Hosting Guide

OpenCited consists of two main services:

1. **Web App** (`apps/web`) — Next.js application, deployable to Vercel, Railway, or any Node.js host
2. **Worker** (`apps/worker`) — BullMQ background job processor, requires Docker for Playwright/Chromium

### Infrastructure Requirements

| Service | Purpose | Options |
|---------|---------|---------|
| **Postgres** | Database | Neon (recommended), Supabase, or self-hosted Postgres |
| **Redis** | Job queue | Valkey (self-hosted via Docker), or any Redis-compatible service |
| **Auth** | Authentication | Better Auth (Google OAuth + email magic link) |
| **LLM API** | AI analysis | OpenAI, Groq, or any OpenAI-compatible API |

### Deploying the Web App

The web app is a standard Next.js application. Deploy to:

- **Vercel** (recommended): Connect your repo and deploy
- **Railway/Render**: Use the Dockerfile or Node.js buildpack
- **Self-hosted VM**: Run `bun run build && bun run start`

### Deploying the Worker on a VM

The worker runs background jobs (browser crawling, AI analysis) and requires Playwright/Chromium. It must be deployed via Docker.

#### Quick Deploy (Recommended)

1. **Clone the repository on your VM**

```bash
git clone https://github.com/opencited/opencited.git
cd opencited
```

2. **Create `.env.local` file** with the required environment variables (see [Worker Configuration](#worker-configuration) below)

```bash
cp apps/worker/.env.worker.example .env.local
# Edit .env.local with your values
```

3. **Deploy using the deployment script**

```bash
chmod +x scripts/deploy-worker.sh
./scripts/deploy-worker.sh setup
```

The script validates Docker, checks your `.env.local`, builds the image, and starts services.

#### Manual Deploy

If you prefer to run commands manually:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

#### Deployment Commands

| Command | Description |
|---------|-------------|
| `./scripts/deploy-worker.sh setup` | Full setup: validate, build, start |
| `./scripts/deploy-worker.sh deploy` | Build and start (Docker already installed) |
| `./scripts/deploy-worker.sh update` | Pull latest code, rebuild, restart |
| `./scripts/deploy-worker.sh restart` | Restart services without rebuilding |
| `./scripts/deploy-worker.sh stop` | Stop all services |
| `./scripts/deploy-worker.sh status` | Show service status and resource usage |
| `./scripts/deploy-worker.sh logs` | View live logs |
| `./scripts/deploy-worker.sh logs-f` | View last 100 lines of logs |

#### VM Requirements

| Resource | Minimum | Recommended |
|----------|---------|-------------|
| **RAM** | 4GB | 8GB+ |
| **CPU** | 2 cores | 4+ cores |
| **Disk** | 20GB | 40GB+ |
| **OS** | Ubuntu 22.04+, Debian 12+, or any Linux with Docker support |

The production compose file (`docker-compose.prod.yml`) runs both Valkey and the worker with health checks and auto-restart. See the [Dockerfile](apps/worker/Dockerfile) for the worker image configuration.

4. **Verify the worker is running**

```bash
curl http://localhost:3001/health
```

#### Troubleshooting

- **Build fails**: Ensure you have at least 4GB RAM available during Docker build
- **Worker crashes**: Check logs with `./scripts/deploy-worker.sh logs`
- **Redis connection error**: Verify Redis is healthy with `./scripts/deploy-worker.sh status`
- **Out of memory**: Reduce `WORKER_CONCURRENCY` in `.env.local` (default: 5, each job uses ~200-500MB)

### Worker Configuration

| Environment Variable | Description | Default |
|---------------------|-------------|---------|
| `REDIS_URL` | Redis/Valkey connection string | Required |
| `DATABASE_URL` | Postgres connection string | Required |
| `WORKER_CONCURRENCY` | Max concurrent jobs | `5` |
| `PORT` | Bull Board dashboard port | `3001` |
| `LLM_PROVIDER` | LLM provider (`openai`, `groq`, `openai-compatible`) | Required |
| `LLM_API_KEY` | LLM API key | Required |
| `LLM_MODEL` | LLM model identifier | Required |
| `THORDATA_PROXY_API_URL` | Proxy provider API URL (returns `host:port` list) | Optional |
| `PROXY_SERVER` | Single proxy fallback (used only when no proxy API is set) | Optional |
| `PROXY_USERNAME` | Proxy authentication username | Optional |
| `PROXY_PASSWORD` | Proxy authentication password | Optional |
| `STICKY_PROXY_ENABLED` | Reuse last successful proxy for faster crawls | `true` |
| `CRAWL_HEALTH_CHECK_CRON` | Daily canary cron (second precision, Asia/Kolkata by default) | `0 0 6 * * *` |
| `CRAWL_HEALTH_CHECK_TZ` | Timezone for the canary schedule | `Asia/Kolkata` |
| `CRAWL_HEALTH_CHECK_QUERY` | Fixed, brand-neutral query used by the canary | `What is the best CRM for small business?` |

**Proxy hierarchy:** Crawls use proxies in this order:
1. Custom proxy config (set per domainProject in UI settings) — supports batch list or API URL
2. `THORDATA_PROXY_API_URL` environment variable
3. `PROXY_SERVER` single proxy fallback

Sticky proxy is scoped per domainProject and cached in Redis with a 30-minute TTL.

### Monitoring

The worker exposes:

- **Health check**: `GET /health` — Returns Redis connectivity status
- **Bull Board**: `/admin/queues` — Web UI for inspecting job queues, statuses, and retrying failed jobs

`GET /health` only pings Redis. For the daily browser canary that catches
silent extraction failures, see
[Crawl health check](apps/worker/README.md#daily-crawl-health-check).

Use these endpoints with your monitoring system or reverse proxy.

### Scaling

- **Vertical**: Increase `WORKER_CONCURRENCY` (each job spawns a Chromium instance, ~200-500MB RAM per job)
- **Horizontal**: Run multiple worker instances pointing to the same Redis — BullMQ handles job distribution automatically

### External Access

The worker VM exposes two ports for external access:

| Port | Service | Purpose |
|------|---------|---------|
| `3001` | Worker HTTP | Health check (`/health`) and Bull Board dashboard (`/admin/queues`) |
| `6379` | Redis (Valkey) | Web app connects here to dispatch jobs via BullMQ |

**Connecting your web app to the worker Redis:**

Set `REDIS_URL` in your web app's environment to:

```
REDIS_URL=redis://:<REDIS_PASSWORD>@<vm-ip>:6379
```

Replace `<REDIS_PASSWORD>` with the value from your `.env.local` and `<vm-ip>` with your VM's public IP.

**Firewall:** Make sure your VM's firewall allows ports 3001 and 6379:

```bash
sudo ufw allow 3001
sudo ufw allow 6379
```

## Committing

Run `bun run commit` to create commits using Commitizen. Follow conventional commits format.

## Git Hooks

Pre-commit hook runs `format && lint && tsc` before each commit (via Husky).

## License

MIT
