<div align="center">

<h1>web-base</h1>

<p><strong>A multi-tenant visual workflow builder that drives a real cloud browser from a canvas of nodes.</strong></p>

<p>Build a graph of steps in the browser, press Run, watch a durable task walk the graph against a Browserbase session while progress streams back to the canvas in realtime.</p>

<p>
  <strong><a href="./docs/RESULTS.md">Results</a></strong> ·
  <strong><a href="./docs/ARCHITECTURE.md">Architecture</a></strong> ·
  <strong><a href="./docs/SETUP.md">Setup</a></strong> ·
  <strong><a href="./docs/API.md">API</a></strong> ·
  <strong><a href="./docs/TESTING.md">Testing</a></strong>
</p>

<p>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" />
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" />
  <img alt="Drizzle" src="https://img.shields.io/badge/Drizzle-ORM-C5F74F" />
  <img alt="Trigger.dev" src="https://img.shields.io/badge/Trigger.dev-v4-A855F7" />
  <img alt="CI" src="https://github.com/HarshaVardhanRobba/Web-base/actions/workflows/ci.yml/badge.svg?branch=main" />
  <img alt="Tests" src="https://img.shields.io/badge/vitest-47%20pass%20%2F%205%20fail-E6522C" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-blue" />
</p>

</div>

> **In one line.** Sign in, pick an organization, drop nodes on a shared canvas, press Run, and a durable Trigger.dev task topologically orders the graph and drives a Browserbase cloud browser through it while the UI follows along over a realtime stream.

**Demo video coming soon.** Live app: [web-base-workflow.vercel.app](https://web-base-workflow.vercel.app/)

<!-- TODO: replace with actual demo video link once recorded, for example:
[Watch the demo](https://example.com/web-base-demo)
-->

---

## Overview

web-base turns a browser-automation task into a graph you can read at a glance. Each node is one step, each edge carries data from one step to the next through a `{{ nodeId.field }}` placeholder, and a run executes the connected subgraph in topological order against one shared cloud browser. The canvas is a live Liveblocks room, so multiple teammates in the same organization can edit the same graph at the same time.

| What | Why it matters |
| --- | --- |
| Visual graph of typed nodes | A workflow reads like a picture, not a script. Data flow between steps is explicit. |
| Durable background execution | A run survives a tab close, a page reload, and a transient browser failure, because the work happens in a Trigger.dev task, not a request handler. |
| Multi-tenant by organization | Every query filters on `orgId`, so one organization cannot read or trigger another organization's workflows. |
| Realtime canvas and run status | Liveblocks keeps the canvas in sync. Trigger.dev streams per-node status back without polling. |

### Highlights

<table>
<tr>
<td width="50%">

<strong>Registry-driven nodes</strong><br />
Add a node type with three edits and TypeScript rejects a half-added state through a `satisfies` contract. Current registry: 7 node types.

</td>
<td width="50%">

<strong>Natural-language browser actions</strong><br />
The Act, Extract, Observe and Agent nodes take instructions in English and Stagehand plans the Playwright calls.

</td>
</tr>
<tr>
<td>

<strong>Lazy single session per run</strong><br />
A run opens one Browserbase session only when a node first needs it, and every later node shares it.

</td>
<td>

<strong>Human-in-the-loop checkpoints</strong><br />
A step that lands on a CAPTCHA or security interstitial pauses on a wait token for 15 minutes instead of failing.

</td>
</tr>
<tr>
<td>

<strong>Static gate on the worker bundle</strong><br />
`scripts/check-trigger.mjs` runs before every build and rejects a worker import that would crash the task runtime.

</td>
<td>

<strong>Pure-function test core</strong><br />
Vitest covers the interpolation grammar, the graph validator and the node registry parity. 15 tests pass in 1.00 second.

</td>
</tr>
<tr>
<td>

<strong>Secrets never reach the model</strong><br />
Env vars prefixed with `WORKFLOW_SECRET_` are substituted into Playwright arguments at the moment of the action; only the variable name appears in the model prompt.

</td>
<td>

<strong>Live View while a run executes</strong><br />
Once the browser opens, the run metadata carries a Browserbase Live View URL so a person can watch or step in.

</td>
</tr>
</table>

---

## Status

The project is usable but still growing. The table below is taken from the source, not from a roadmap document.

| Area | Built | Not yet built |
| --- | --- | --- |
| Node types | start, open-url, act, extract, observe, screenshot, agent | branching, loops, parallel fan-out, HTTP, JSON transform, LLM |
| Scheduling | Manual runs only | Cron per org, webhook trigger |
| Runs storage | Lives in Trigger.dev; a per-node summary is written to run metadata | A runs table in Postgres for history and partial reruns |
| Sharing | Per-organization only | Share link, template gallery, export and import |
| Billing | None | Usage metering against Browserbase minutes |
| Retries | Task-level retries configured in `trigger.config.ts` | Per-node retry policy and timeout |

---

## The problem

| Problem | What actually happens |
| --- | --- |
| Point-and-click automation tools break when a selector changes | A rewrite of the whole step, often by a person who did not build it originally. |
| Writing a Playwright script is quick but brittle | Each change needs code review and a deploy; non-developers cannot iterate. |
| Long browser work in a request handler times out or is dropped | A dropped tab, a serverless timeout or a deploy kills the job half-done. |
| Teams cannot edit the same workflow at the same time | Two people step on each other or wait for the other to finish. |
| A failed step leaves the browser on a random page | The next step runs against unexpected state and fails in a confusing way. |
| Secrets end up in prompts, logs or screenshots | A password typed into a workflow leaks to the LLM provider or the run log. |

<div align="center">

<em>Diagram of the problem domain goes here.</em>

</div>

<!-- TODO: add docs/img/problem.png once available -->

---

## How it solves it

Each node is a small typed executor registered in one map. A durable Trigger.dev task orders the graph, drives one Browserbase session, resolves `{{ nodeId.field }}` placeholders between steps, and streams per-node status back to the canvas.

```mermaid
flowchart LR
    U[User on canvas] -- edits --> LB[Liveblocks room]
    U -- press Run --> SA[runWorkflowAction]
    SA -- save graph --> PG[(Neon Postgres)]
    SA -- trigger --> TD[Trigger.dev task run-workflow]
    TD -- toposort --> EX[Node executors]
    EX -- act/observe/extract --> BB[Browserbase + Stagehand]
    TD -- metadata.set --> RT[Realtime stream]
    RT -- useRealtimeRun --> U
```

| Step | Component | What it does |
| --- | --- | --- |
| 1 | `proxy.ts` | Runs `clerkMiddleware` on every non-asset route so `auth()` is available on the server. |
| 2 | `workflows/actions.ts` | Server Actions: create, delete, save, trigger and cancel a workflow. |
| 3 | `workflows/lib/graphvalidator.ts` | Rejects a graph that cannot run (no Start, cycle, dangling edge, missing field). |
| 4 | `workflows/lib/trigger-run-workflow.ts` | The one helper that triggers the task. It owns both the id and the payload type, so they cannot drift. |
| 5 | `workflows/tasks/run-workflow.ts` | Loads the graph, topologically sorts the connected nodes, dispatches each one and writes status metadata. |
| 6 | `workflows/nodes/node-executors.ts` | One executor per node type, keyed off the registry through a `satisfies` contract. |
| 7 | `workflows/lib/browserbase.ts` | Lazy single Stagehand instance shared by every browser-touching node in the run. |
| 8 | `workflows/lib/interpolate.ts` | Resolves `{{ nodeId.field }}` against upstream outputs before the executor sees the value. |
| 9 | `app/api/liveblocks/auth/route.ts` | Issues a Liveblocks token scoped to the signed-in user and the active organization. |

| Problem above | How this solves it |
| --- | --- |
| Brittle selectors | Stagehand observes the page and plans the click, so a wording change on the page does not require a selector change in the node. |
| Code-only iteration | A node runs on a form, not on a code change; a non-developer can add a step. |
| Dropped long runs | The run is a Trigger.dev task with retries and a 1-hour max duration, not a request handler. |
| Simultaneous editing | The canvas is a Liveblocks room keyed by workflow id; two editors converge without manual merge. |
| Browser left in a bad state | A failed node throws and the run stops rather than continuing against an unknown page. |
| Secrets in prompts | `%TOKEN%` names are passed to Stagehand as variable names; only the Playwright arguments see the real value. |

<div align="center">

<em>Architecture diagram goes here.</em>

</div>

<!-- TODO: add docs/img/architecture.png once available -->

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for the detailed diagrams, the per-request flow and the trade-offs.

---

## Before and after

The baseline is a hand-written Playwright script that lives in a repo and is deployed for every change.

| Dimension | Playwright script | web-base |
| --- | --- | --- |
| Who can edit a step | A developer with repo access | Any member of the organization, on the canvas |
| Time from change to running | Code review plus deploy | Edit on canvas, press Run |
| Visibility while a run executes | Server logs | Live canvas, per-node status, Live View URL |
| Shared editing | One branch per editor | Multi-cursor in one room |
| Failure recovery | Rerun the whole script | coming soon (partial reruns need the runs table in Postgres) |
| Speed per step | coming soon | coming soon |
| Cost per run | coming soon | coming soon |

Measured numbers are being collected. See [docs/RESULTS.md](./docs/RESULTS.md).

---

## Results and screenshots

Verified numbers from the committed tree, Node 20 on Windows 11. Charts render inline through GitHub Mermaid.

### Test outcome

```mermaid
pie showData title Vitest outcome (52 tests, 3.20 s)
    "Pass" : 47
    "Fail (intentional, known finding)" : 5
```

### Tests per file

```mermaid
xychart-beta
    title "Vitest tests per file"
    x-axis ["interpolate", "verification", "graphvalidator", "data (PGlite)", "secrets", "parity"]
    y-axis "Tests" 0 --> 20
    bar [19, 11, 9, 7, 5, 1]
```

The 5 failing tests all live in `interpolate.test.ts` and are prototype-chain probes kept red until the fix lands; see [docs/TESTING.md](./docs/TESTING.md#known-findings).

### Suite growth

```mermaid
xychart-beta
    title "Test count and duration over time"
    x-axis ["Before (2026-12-07)", "After (2026-12-07)"]
    y-axis "Count / seconds" 0 --> 60
    bar [15, 52]
    line [1, 3.2]
```

Bars are test count; the line is total duration in seconds. The suite tripled in size without leaving the second-scale.

### Test layers

```mermaid
pie showData title Test layers
    "Vitest unit and integration" : 52
    "Playwright smoke" : 4
    "Playwright gated (happy path)" : 1
```

### The product

<p align="center">
  <img src="docs/img/welcome.png" alt="Welcome page: Automate the web, one node at a time." width="90%" />
</p>
<p align="center"><sub>Welcome page shown before sign-in.</sub></p>

<p align="center">
  <img src="docs/img/editor.png" alt="Workflow editor: canvas with Flipkart HDMI-cable graph, console tab underneath, toolbar on the right." width="90%" />
</p>
<p align="center"><sub>Editor with canvas, bottom panel (Browser, Console, Suggest) and node toolbar.</sub></p>

<table align="center">
<tr>
<td width="50%" align="center">
<img src="docs/img/suggest.png" alt="Suggest tab showing a finding about an unused Observe node and an input to ask for a flow." width="100%" />
<br /><sub>Suggest tab: analyzer findings and an intent box that generates a flow.</sub>
</td>
<td width="50%" align="center">
<img src="docs/img/console.png" alt="Console tab showing DONE step outputs per node." width="100%" />
<br /><sub>Console tab: per-node outputs streamed from the running task.</sub>
</td>
</tr>
</table>

<p align="center">
  <img src="docs/img/live-view.png" alt="Browserbase session replay showing the Flipkart HDMI cable search results page." width="90%" />
</p>
<p align="center"><sub>Browserbase Live View of a completed run.</sub></p>

<!-- TODO: swap the caption rows above for real image rows -->

---

## Setup info

### Prerequisites

| Tool | Windows | Linux | macOS |
| --- | --- | --- | --- |
| Node 20 or newer | [Install Node for Windows](https://nodejs.org/en/download) | [Install Node for Linux](https://nodejs.org/en/download) | [Install Node for macOS](https://nodejs.org/en/download) |
| Git | [Git for Windows](https://git-scm.com/download/win) | Bundled or `apt install git` | `brew install git` |
| Clerk account | [dashboard.clerk.com](https://dashboard.clerk.com) | same | same |
| Neon project | [console.neon.tech](https://console.neon.tech) | same | same |
| Trigger.dev project | [cloud.trigger.dev](https://cloud.trigger.dev) | same | same |
| Browserbase account | [browserbase.com/overview](https://www.browserbase.com/overview) | same | same |
| Liveblocks project | [liveblocks.io/dashboard](https://liveblocks.io/dashboard) | same | same |
| OpenAI API key | [platform.openai.com](https://platform.openai.com/api-keys) | same | same |

### 1. Clone and install

Same on every OS.

```bash
git clone https://github.com/HarshaVardhanRobba/Web-base.git
cd Web-base
npm install
```

### 2. Set the environment

Copy the example file and fill it in. The file is gitignored.

Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Linux and macOS:

```bash
cp .env.example .env.local
```

| Variable | What it is | Where to find it |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk client key | Clerk dashboard, API Keys |
| `CLERK_SECRET_KEY` | Clerk server key | Clerk dashboard, API Keys |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Sign in route | Set to `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Sign up route | Set to `/sign-up` |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | Fallback after sign in | Set to `/` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | Fallback after sign up | Set to `/` |
| `DATABASE_URL` | Neon pooled URL (has `-pooler` in the host) | Neon Connection Details, pooled |
| `DATABASE_URL_UNPOOLED` | Neon direct URL | Neon Connection Details, unpooled |
| `TRIGGER_SECRET_KEY` | Trigger.dev API key for the dev environment | Trigger.dev project settings, API Keys |
| `BROWSERBASE_API_KEY` | Browserbase key | Browserbase settings, API Key |
| `OPENAI_API_KEY` | OpenAI key used by Stagehand for Act, Extract, Observe and Agent | platform.openai.com |
| `LIVEBLOCKS_SECRET_KEY` | Liveblocks server key | Liveblocks project, API Keys, secret |
| `WORKFLOW_SECRET_<NAME>` | Any secret a node field references as `%NAME%` | Pick your own |

Organizations must be enabled in Clerk, under Configure, otherwise `/choose-organization` loops.

In `trigger.config.ts`, replace `project: "proj_begsbmhayulbbhcxjhug"` with your own Trigger.dev project reference. Yours cannot deploy to someone else's project.

### 3. Create the database tables

Same on every OS.

```bash
npm run db:migrate
```

Migrations use `DATABASE_URL_UNPOOLED` because the pooled connection cannot run DDL.

### 4. Start it

The app needs two processes: Next.js serves the UI, and the Trigger.dev CLI runs the worker. A run does nothing without the worker.

Terminal 1, same on every OS:

```bash
npm run dev
```

Terminal 2, same on every OS:

```bash
npx trigger.dev@latest dev
```

The first `trigger.dev` run opens a browser once to authenticate the CLI.

### 5. Use it

Open `http://localhost:3000`, sign up, create an organization when Clerk asks, and the sidebar lands you in the workflow list. Create a workflow, drag an **Open URL** node, connect **Start** to it, type a full URL such as `https://example.com`, press **Run**. Nodes light up as they execute and a Browserbase Live View link appears once the first node opens the browser.

### 6. Run the tests

Same on every OS.

```bash
npm test
```

15 tests pass in about 1.00 second.

<details>
<summary>Full script reference</summary>

```text
npm run dev           Next.js dev server
npm run build         Production build; preceded by check:trigger
npm run start         Serve the production build
npm test              Vitest, one run
npm run test:watch    Vitest, watch mode
npm run typecheck     tsc --noEmit
npm run lint          ESLint
npm run format        Prettier over every .ts and .tsx file
npm run check:trigger Static gate on the worker bundle
npm run db:generate   Generate a migration from the Drizzle schema
npm run db:migrate    Apply pending migrations
npm run db:push       Push the schema straight to the database
npm run db:studio     Drizzle Studio
npx trigger.dev dev   Trigger.dev dev worker, required for runs to execute
```

</details>

See [docs/SETUP.md](./docs/SETUP.md) for deployment, healthchecks and the full configuration reference.

---

## Project structure

```text
app/
  (auth)/                     Clerk sign-in and sign-up catch-all routes
  (dashboard)/                Sidebar shell; workflow list and /workflows/[id]
  (marketing)/welcome/        Public landing page shown before sign-in
  api/liveblocks/auth/        Liveblocks room authentication endpoint
  choose-organization/        Clerk task screen for picking an organization
  layout.tsx                  ClerkProvider, ThemeProvider, fonts, Toaster
components/
  ui/                         shadcn/ui primitives
  marketing/                  Hero, canvas preview, live-runs feed for welcome
  side-bar.tsx                Organization switcher and workflow list
lib/
  db/schema.ts                Drizzle tables and inferred row types
  db/index.ts                 Neon client for Next server code; server-only
  db/client.ts                Same client, without the server-only guard
workflows/
  actions.ts                  Server Actions: create, delete, save, run, cancel
  components/                 Canvas, node renderer, resizable shell, run feedback
  hooks/                      Client hooks for the editor
  lib/browserbase.ts          Lazy Browserbase session shared across a run
  lib/graphvalidator.ts       Structural checks run before a workflow starts
  lib/interpolate.ts          Placeholder resolution between nodes
  lib/secrets.ts              Reads WORKFLOW_SECRET_* env vars for Stagehand
  lib/trigger-run-workflow.ts The one helper that triggers the task
  lib/verification.ts         Detects a CAPTCHA or security checkpoint page
  nodes/settings.ts           Node registry; one entry per node type
  nodes/node-executors.ts     One executor per node type; satisfies contract
  nodes/executors/            One file per executor (act, extract, observe, ...)
  tasks/run-workflow.ts       The Trigger.dev task that walks the graph
  test-data-lib/data.ts       Org-scoped queries against the workflows table
src/trigger/                  Additional Trigger.dev task definitions
drizzle/                      Generated SQL migrations
designs/                      Reference screenshots for the editor UI
public/marketing/             Images used on the welcome page
worklog/                      Implementation notes
scripts/
  check-trigger.mjs           Static gate on what the worker is allowed to import
proxy.ts                      clerkMiddleware over every non-asset route
trigger.config.ts             Trigger.dev project ref, dirs, retries, maxDuration
drizzle.config.ts             Drizzle Kit config; uses DATABASE_URL_UNPOOLED
vitest.config.ts              Vitest config
```

## Learn more

| Document | What is in it |
| --- | --- |
| [docs/RESULTS.md](./docs/RESULTS.md) | Every measured number with the date, setup and method, plus what is not measured yet. |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Detailed diagrams, request flow, design decisions, trade-offs, and what did not work. |
| [docs/SETUP.md](./docs/SETUP.md) | Per-OS setup, deployment, healthchecks, and the full configuration reference. |
| [docs/API.md](./docs/API.md) | Server Actions, HTTP routes, request and response shapes, auth, and a code map. |
| [docs/TESTING.md](./docs/TESTING.md) | How to run the tests, the real count, and what each test file covers. |

## Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, React 19) |
| Authentication and tenancy | Clerk, with Organizations |
| Database | Neon Postgres over `@neondatabase/serverless`, Drizzle ORM |
| Background jobs | Trigger.dev v4 (`@trigger.dev/sdk`, `@trigger.dev/react-hooks`) |
| Browser automation | Browserbase with Stagehand (`@browserbasehq/stagehand`) |
| Canvas | React Flow v12 (`@xyflow/react`) |
| Collaboration | Liveblocks (room per workflow) |
| UI | shadcn/ui on Tailwind CSS v4, Base UI and Radix primitives, `next-themes` |
| Tests | Vitest |
| Hosting | Vercel for the Next app; Trigger.dev cloud for the worker |

## Inspiration

<!-- TODO: write this paragraph in your own words. What tool did you build this
after? What was the moment the shape clicked? Who is this for? -->

## Contributing and license

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [LICENSE](./LICENSE).

<div align="center">
<sub>Built with Next.js, Clerk, Neon, Trigger.dev, Browserbase, Liveblocks, React Flow, Stagehand and shadcn/ui.</sub>
</div>
