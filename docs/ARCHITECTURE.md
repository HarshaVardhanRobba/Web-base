[← Back to README](../README.md)

# Architecture

This document explains how a request flows through the system, which process owns which responsibility, and why each major choice was made.

## Processes and services

| Process or service | What it owns | How it is reached |
| --- | --- | --- |
| Next.js app | UI, server components, server actions, Liveblocks auth route, Clerk middleware. | Vercel in production; `npm run dev` locally. |
| Trigger.dev worker | The `run-workflow` task and any other task under the directories in `trigger.config.ts`. | `npx trigger.dev dev` locally; the Trigger.dev cloud in production. |
| Neon Postgres | The `workflows` table with a jsonb `graph` column. | `@neondatabase/serverless` over the pooled URL at runtime; the direct URL from drizzle-kit. |
| Clerk | Users, sessions, organizations, the `/choose-organization` task URL. | `@clerk/nextjs` on the server; `clerkMiddleware` in `proxy.ts`. |
| Liveblocks | One room per workflow for live canvas edits and presence. | Browser client; server mints a token from `app/api/liveblocks/auth/route.ts`. |
| Browserbase | Cloud Chromium with Live View. | Stagehand client inside the worker. |
| Stagehand | Natural-language `act`, `observe`, `extract` and agent primitives over Playwright. | Inside the worker; model calls go to OpenAI. |
| OpenAI | LLM behind Stagehand's instruction planning. | Stagehand client, inside the worker. |

## Request flow for a run

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant N as Next server
    participant DB as Neon Postgres
    participant TD as Trigger.dev worker
    participant BB as Browserbase + Stagehand

    B->>N: press Run on the canvas
    N->>N: auth(); re-read orgId
    N->>DB: saveWorkflowGraph(orgId, id, graph)
    N->>N: graphvalidator.validate(graph)
    N->>TD: triggerRunWorkflow({workflowId, orgId})
    TD-->>N: { runId, publicAccessToken }
    N-->>B: runId + publicAccessToken
    B->>TD: useRealtimeRun(runId, publicAccessToken)
    TD->>DB: getWorkflow(orgId, workflowId)
    TD->>TD: toposort connected nodes
    loop each node
        TD->>BB: lazy getStagehand on first browser node
        TD->>BB: executor.run(values after interpolate)
        BB-->>TD: result
        TD->>TD: metadata.set per-node status + output summary
        TD-->>B: realtime push
    end
    TD->>BB: close session
    TD-->>B: final steps + sessionUrl
```

## Data flow

A graph is a plain JSON object with `nodes` and `edges`. It is stored as `jsonb` in a single column and typed with `typeof table.$inferSelect` through `lib/db/schema.ts`. During a run, each node's return value is stored in an in-memory `outputs` map keyed by node id. A placeholder such as `{{ openPage.title }}` is resolved by `workflows/lib/interpolate.ts` against that map before the executor sees the value.

Run metadata is the one channel for status back to the UI. The task writes a `steps` array and a `sessionUrl` and, during a security checkpoint, a `verification` object. Metadata writes are batched by the Trigger.dev SDK, so the task calls `metadata.flush()` at the points where the UI would otherwise miss a transition.

## Multi-tenancy

Every server action reads `auth()`, requires an active `orgId`, and every query in `workflows/test-data-lib/data.ts` filters on it. The Liveblocks auth route scopes the user to a group id equal to the organization id, which is also the room's group access key. The `run-workflow` task accepts the orgId in its payload and reads the workflow by `(id, orgId)`; a request that names another organization's workflow id returns no row.

## Why these choices

| Choice | Alternative | Why this way |
| --- | --- | --- |
| Trigger.dev v4 | Request handler, Vercel cron, a self-run queue | A workflow run is long, needs retries and realtime, and must survive a browser tab close. A request handler cannot do that. |
| Neon Postgres | RDS, Supabase, a SQLite file | Serverless compute, instant branches per environment, pooled driver that matches edge and Node runtimes. |
| Drizzle ORM | Prisma, Kysely, raw SQL | SQL-first, no code generator client to ship, excellent TypeScript inference from one schema file. |
| React Flow v12 | A custom canvas, D3, a diagram library | Mature canvas with controlled nodes and edges, a custom node type for the step, keyboard navigation out of the box. |
| Liveblocks | A home-grown WebSocket relay, a Postgres LISTEN channel | Presence, awareness and merge semantics are hosted; the canvas is a room keyed by workflow id. |
| Stagehand on Browserbase | Raw Playwright on a self-run fleet | Managed Chromium with Live View, natural-language primitives, cache for replayable actions. |
| Clerk | NextAuth, roll-your-own | Organizations are first class; the task URL flow forces a user into an org before reaching the app. |
| Registry-driven node system | A switch in each layer | One manifest, one executor map, one `satisfies` contract. Adding a node type is three edits that cannot drift. |

## Hard rules on the worker bundle

The worker runs plain Node outside Next. Four rules keep that boundary clean, and `scripts/check-trigger.mjs` enforces them across the whole module graph that any task can reach.

1. A file that defines a task must live under a directory listed in `trigger.config.ts`'s `dirs` option, or triggering its id at runtime will fail.
2. Nothing a task reaches may import `server-only`, `next/*`, `@clerk/nextjs` or a client-only React package. The worker has no Next runtime and cannot provide any of those.
3. Every package the worker imports must be declared in `package.json`. A package only present transitively in `node_modules` will disappear on the next install.
4. App code triggers a task through a helper that owns both the id and the payload type (`workflows/lib/trigger-run-workflow.ts`). App code never imports the task module at runtime; only `import type`.

Breaking any of these shows up as a crashed run or a task that never registers, so the check runs as `prebuild` on `npm run build` and separately as `npm run check:trigger`.

## Node executor contract

Each entry in `nodeExecutors` is a function that receives `{ values, getStagehand }` and returns an object whose keys match the `outputs` declared in the manifest. Outputs are read as `{{ nodeId.field }}` by downstream nodes. A failed executor throws; the run task catches the error, marks the step failed, flushes metadata and stops the run rather than continuing against an unknown page. A `VerificationRequiredError` thrown by Act or Agent is special-cased: the run pauses on a wait token for up to 15 minutes while a person clears the checkpoint in the Live View, then runs the same node again.

## Secrets

Env vars prefixed with `WORKFLOW_SECRET_` are read by `workflows/lib/secrets.ts` and passed to Stagehand as `variables`. A node field references them as `%NAME%`. The value is substituted into the Playwright argument at the moment of the action; only the name reaches the model prompt, so a password does not land in an LLM log or a screenshot.

## What did not work

The git history is small, so this section records anchors in the source where a sharp edge is called out in a comment, rather than a full postmortem. The TODO list below is what to write when a real failure happens.

- `disablePino: true` in `workflows/lib/browserbase.ts` disables Stagehand's Pino transport. The comment there explains why: Pino's transport is loaded by file path, and that path does not survive the Trigger.dev bundle, so the run dies with "Cannot find module .../lib/worker.js" before the browser opens.
- `metadata.flush()` is called at every transition in `workflows/tasks/run-workflow.ts`. Without it, the "running" status would be overwritten by "done" before the UI saw either one, because metadata writes are batched.
- `page.waitForLoadState("domcontentloaded", 3_000)` is called after an Act to give an in-flight navigation a moment to land, so `page.url()` returns the page after the click, not before.
- `workflows/lib/trigger-run-workflow.ts` exists to own both the task id and the payload type. An inline `tasks.trigger<typeof someTask>("id", ...)` would let the id and the type drift apart silently.
- `OUTPUT_LIMIT = 500` in `workflows/tasks/run-workflow.ts` trims a node's output summary before it rides the realtime socket. The untrimmed value stays in the in-memory `outputs` map for placeholders.

TODO when a failure teaches a new lesson: add the failure, the symptom, the root cause and the fix here.

## Stack

| Layer | Technology | Version pin |
| --- | --- | --- |
| Runtime | Node | 20 or newer |
| Framework | Next.js | 16.2.6 |
| UI | React | 19.2.4 |
| Database driver | `@neondatabase/serverless` | 1.1.0 |
| ORM | Drizzle | 0.45.2 |
| Background jobs | Trigger.dev SDK | 4.6.4 |
| Realtime client | `@trigger.dev/react-hooks` | 4.6.4 |
| Canvas | `@xyflow/react` | 12.11.3 |
| Collaboration client | `@liveblocks/react` | 3.24.1 |
| Collaboration server | `@liveblocks/node` | 3.24.1 |
| Browser automation | `@browserbasehq/stagehand` | 3.7.2 |
| Auth | `@clerk/nextjs` | 7.8.0 |
| Styling | Tailwind CSS v4 | 4 |
| Tests | Vitest | 4.1.11 |
