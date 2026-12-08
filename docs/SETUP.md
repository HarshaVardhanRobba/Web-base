[← Back to README](../README.md)

# Setup

This document goes deeper than the README on installing, configuring and running the project per operating system, and on deploying it to Vercel plus Trigger.dev.

## 1. Install prerequisites

| Tool | Windows | Linux | macOS |
| --- | --- | --- | --- |
| Node 20 or newer | [nodejs.org](https://nodejs.org/en/download) | `apt install nodejs` or nvm | `brew install node` |
| Git | [git-scm.com](https://git-scm.com/download/win) | `apt install git` | `brew install git` |
| PowerShell 7 (optional) | [learn.microsoft.com](https://learn.microsoft.com/powershell/scripting/install/installing-powershell) | `apt install powershell` | `brew install --cask powershell` |
| Clerk account | [dashboard.clerk.com](https://dashboard.clerk.com) | same | same |
| Neon project | [console.neon.tech](https://console.neon.tech) | same | same |
| Trigger.dev project | [cloud.trigger.dev](https://cloud.trigger.dev) | same | same |
| Browserbase account | [browserbase.com/overview](https://www.browserbase.com/overview) | same | same |
| Liveblocks project | [liveblocks.io/dashboard](https://liveblocks.io/dashboard) | same | same |
| OpenAI API key | [platform.openai.com](https://platform.openai.com/api-keys) | same | same |

## 2. Clone and install

Same on every OS.

```bash
git clone https://github.com/HarshaVardhanRobba/Web-base.git
cd Web-base
npm install
```

## 3. Configuration reference

Create `.env.local` from `.env.example` (if present) or from the table below. The file is gitignored.

Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Linux and macOS:

```bash
cp .env.example .env.local
```

| Variable | Required | Read by | Example value |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | yes | Clerk on the client | `pk_test_...` |
| `CLERK_SECRET_KEY` | yes | Clerk on the server | `sk_test_...` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | yes | Clerk routing | `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | yes | Clerk routing | `/sign-up` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | yes | Clerk routing | `/` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | yes | Clerk routing | `/` |
| `DATABASE_URL` | yes | `@neondatabase/serverless` at runtime; must be the pooled URL (`-pooler` in the host) | `postgresql://...-pooler.../neondb` |
| `DATABASE_URL_UNPOOLED` | yes | drizzle-kit for migrations | `postgresql://.../neondb` |
| `TRIGGER_SECRET_KEY` | yes | Trigger.dev SDK; `TRIGGER_KEY` accepted as a fallback | `tr_dev_...` or `tr_prod_...` |
| `BROWSERBASE_API_KEY` | yes | `workflows/lib/browserbase.ts`, read lazily when a browser-touching node first runs | `bb_live_...` |
| `BROWSERBASE_PROJECT_ID` | optional | Same file; used with context persistence | `bp_...` |
| `BROWSERBASE_CONTEXT_ID` | optional | Same file; a persistent Browserbase context carries cookies between runs | `bc_...` |
| `OPENAI_API_KEY` | yes | Stagehand model config in the worker | `sk-...` |
| `LIVEBLOCKS_SECRET_KEY` | yes | `app/api/liveblocks/auth/route.ts` and `workflows/actions.ts` | `sk_dev_...` |
| `WORKFLOW_SECRET_<NAME>` | optional | `workflows/lib/secrets.ts`; a node field references it as `%NAME%` | your value |

Two values fail loudly on module load (`LIVEBLOCKS_SECRET_KEY`, `DATABASE_URL_UNPOOLED`), and two fail late at run time (`BROWSERBASE_API_KEY`, `OPENAI_API_KEY`) because the browser is opened lazily.

Enable Organizations in the Clerk dashboard under Configure, otherwise `/choose-organization` loops.

Replace the committed Trigger.dev project reference in `trigger.config.ts` with your own; you cannot deploy to a project you do not own.

## 4. Create the tables

Same on every OS.

```bash
npm run db:migrate
```

Migrations use `DATABASE_URL_UNPOOLED`; `drizzle.config.ts` throws at load if it is not set. Open the tables in a browser with `npm run db:studio`.

## 5. Run the two processes

Terminal 1, same on every OS:

```bash
npm run dev
```

Terminal 2, same on every OS:

```bash
npx trigger.dev@latest dev
```

The first `trigger.dev dev` run opens a browser once to authenticate the CLI against your account and links the directory to the project reference set in step 3.

## 6. Run the tests

Same on every OS.

```bash
npm test
```

See [docs/TESTING.md](./TESTING.md) for the file-by-file breakdown.

## Deployment

### Next app on Vercel

| Setting | Value |
| --- | --- |
| Framework preset | Next.js (auto-detected via `vercel.json`) |
| Install command | `npm install` |
| Build command | `npm run build` (runs `check:trigger` first) |
| Output | Next.js managed by Vercel |
| Environment variables | Set every variable in the table above except the Browserbase and OpenAI keys, which can live in Trigger.dev only. Scope each one to Production, Preview and Development as appropriate. |

A production deployment redeploys on pushes to `main` when the Vercel GitHub integration is connected. Preview deployments can point at a Neon branch; use Neon's branch-per-PR integration if you need an isolated database.

### Trigger.dev worker

The worker is deployed separately from Vercel. The Next app and the worker share no process.

```bash
npx trigger.dev@latest deploy
```

Set the worker environment variables in the Trigger.dev dashboard, under Environment variables, in the `prod` tab. The worker reads `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `BROWSERBASE_API_KEY`, `BROWSERBASE_PROJECT_ID`, `BROWSERBASE_CONTEXT_ID`, `OPENAI_API_KEY`, `TRIGGER_SECRET_KEY` and any `WORKFLOW_SECRET_*`. Setting them in Vercel does not reach the worker.

### Services, ports, volumes, healthchecks, restart policy

| Service | Port | Volume | Healthcheck | Restart |
| --- | --- | --- | --- | --- |
| Next (local) | 3000 | none | implicit on the page served | the user restarts `npm run dev` |
| Trigger.dev worker (local) | managed by the CLI | none | the CLI stream | the user restarts `npx trigger.dev dev` |
| Next (production) | Vercel-managed | Vercel-managed | Vercel platform | Vercel platform |
| Worker (production) | Trigger.dev-managed | Trigger.dev-managed | Trigger.dev platform | Trigger.dev platform |
| Neon | 5432 | Neon-managed storage | Neon dashboard | Neon platform |

### Applying config and code changes

| Change | Where to apply | Redeploy |
| --- | --- | --- |
| New env var used by Next | Vercel project settings | Vercel redeploy (or push to `main`) |
| New env var used by the worker | Trigger.dev dashboard, prod tab | `npx trigger.dev deploy` |
| Schema change | `lib/db/schema.ts` → `npm run db:generate` → commit SQL under `drizzle/` → `npm run db:migrate` against `DATABASE_URL_UNPOOLED` for each environment | app redeploy |
| New or edited node type | Edit the three places listed in the README's **Adding a workflow node** section | Vercel redeploy for the UI, `npx trigger.dev deploy` for the worker |
| Package upgrade | `package.json` → `npm install` → commit the lockfile | both platforms redeploy |

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| Run stays pending forever | The worker is not running: start `npx trigger.dev@latest dev` locally, or deploy the worker. |
| `BROWSERBASE_API_KEY is not set` | Missing from the environment the worker reads; it is read lazily, so earlier steps succeed before this appears. |
| `OPENAI_API_KEY is not set` | Same: must be in the worker's environment, not just the Next app's. |
| Redirected to `/choose-organization` in a loop | Organizations are not enabled in the Clerk dashboard. |
| Migration fails on a pooled connection | `DATABASE_URL_UNPOOLED` is pointing at the `-pooler` host. |
| Task id not found when running | `trigger.config.ts` still holds the original project reference, or the CLI is linked to a different project. |
| "Cannot find module .../lib/worker.js" from Pino | A transient Stagehand version issue; `disablePino: true` already set in `workflows/lib/browserbase.ts` guards against it. |
