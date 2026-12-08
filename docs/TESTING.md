[← Back to README](../README.md)

# Testing

The suite has two layers.

- **Vitest** for pure functions, structural rules, env-var handling and tenancy-scoped DB queries. A full run finishes in about four seconds. It uses an in-memory Postgres (PGlite) for the data-layer test; nothing in the Vitest run opens a network socket.
- **Playwright** for browser-level smoke tests against a running app, plus one gated happy-path spec that drives the full product.

Continuous integration runs the Vitest layer on every push and pull request, and the Playwright smoke layer only when a base URL is configured for the repo (so CI never touches a real browser without an explicit opt-in).

## Running locally

Same on every OS.

```bash
npm test                 # Vitest, one pass
npm run test:watch       # Vitest, watch mode
npm run typecheck        # tsc --noEmit
npm run check:trigger    # Static gate on what the worker is allowed to import
npm run test:e2e         # Playwright, uses PLAYWRIGHT_BASE_URL or localhost:3000
npm run test:e2e:install # One-time install of the Playwright Chromium driver
```

The Playwright smoke tests expect an app to be reachable at the base URL. For a local run, start the dev server in another terminal:

```bash
npm run dev
# then, in another terminal:
PLAYWRIGHT_BASE_URL=http://localhost:3000 npm run test:e2e -- e2e/smoke
```

Windows PowerShell uses `$env:PLAYWRIGHT_BASE_URL = "http://localhost:3000"` before the `npm` command instead of the inline assignment.

## Real test count

Measured on 2026-12-07, Node 20, Windows 11, `npm test` on the committed tree.

| Metric | Value |
| --- | --- |
| Vitest test files | 6 |
| Vitest tests passing | 47 |
| Vitest tests failing | 5 |
| Vitest total duration | 3.20 s |
| Playwright smoke specs | 4 |
| Playwright gated specs | 1 |

The five failing Vitest tests all live in `workflows/lib/interpolate.test.ts` and probe the placeholder resolver for prototype-chain traversal. They are deliberately kept failing; see **Known findings** below.

### Charts

```mermaid
pie showData title Vitest outcome (52 tests, 3.20 s)
    "Pass" : 47
    "Fail (intentional, known finding)" : 5
```

```mermaid
xychart-beta
    title "Vitest tests per file"
    x-axis ["interpolate", "verification", "graphvalidator", "data (PGlite)", "secrets", "parity"]
    y-axis "Tests" 0 --> 20
    bar [19, 11, 9, 7, 5, 1]
```

```mermaid
xychart-beta
    title "Suite growth: count and duration"
    x-axis ["Before", "After"]
    y-axis "Count / seconds" 0 --> 60
    bar [15, 52]
    line [1, 3.2]
```

```mermaid
pie showData title Test layers across the project
    "Vitest unit and integration" : 52
    "Playwright smoke" : 4
    "Playwright gated (happy path)" : 1
```

## Per-file coverage

### Vitest

| File | What it covers |
| --- | --- |
| `workflows/lib/interpolate.test.ts` | `{{ nodeId.field }}` resolution, dead paths, nested values, indexed access, whitespace, bracketed keys, JSON stringification for objects, arrays and primitives. Five prototype-chain probes (`__proto__`, `constructor`, function `.call`, direct `toString`) are currently failing and trip a real finding; see below. |
| `workflows/lib/graphvalidator.test.ts` | Structural rules before a run: exactly one Start trigger, cycles including a self-loop, no edges, multiple accumulated problems in one pass, a clean two-step graph. |
| `workflows/lib/verification.test.ts` | `looksLikeVerification` matches captcha and checkpoint URLs, matches message patterns for "unusual activity", "verify its you", "prove youre a human", "are you a robot", and rejects benign pages. `VerificationRequiredError` carries the URL. |
| `workflows/lib/secrets.test.ts` | `workflowSecrets` strips the `WORKFLOW_SECRET_` prefix, picks up multiple vars, ignores non-prefixed vars, skips empty values, returns `undefined` when none are set. Snapshots and restores the process env around each test. |
| `workflows/nodes/parity.test.ts` | Registry keys in `settings.ts` match executor keys in `node-executors.ts`, so a half-added node type fails a test rather than shipping. |
| `workflows/test-data-lib/data.test.ts` | Tenancy. Spins up an in-memory PGlite Postgres, wires it to Drizzle, mocks `@/lib/db/client` and asserts that `getWorkflow`, `listWorkflows`, `deleteWorkflow` and `saveWorkflowGraph` are all strictly scoped by `orgId`. A cross-org read returns `undefined`; a cross-org delete deletes nothing; a cross-org save is a no-op. |

### Playwright smoke (`e2e/smoke`)

| File | What it covers |
| --- | --- |
| `welcome.spec.ts` | `/welcome` returns 200 and the document title matches the marketing copy. |
| `auth-redirect.spec.ts` | `/workflows` without a session lands on `/welcome` or a Clerk sign-in URL, never on `/workflows` itself. |
| `liveblocks-auth.spec.ts` | `POST /api/liveblocks/auth` without a session returns 403 with a readable reason. |
| `headers.spec.ts` | `/welcome` is served as HTML with a `text/html` content type; the test records whether `x-powered-by` is leaked as a visible annotation in the report. |

### Playwright gated (`e2e/user-flow`)

| File | What it covers |
| --- | --- |
| `create-and-run.spec.ts` | Full happy path: sign in with a Clerk test account, land on the dashboard, create a workflow, add an Open URL node, press Run, wait for the step to reach `done`. Skipped unless `TEST_E2E=1`, `TEST_E2E_CLERK_USER` and `TEST_E2E_CLERK_PASSWORD` are set. Never run against a production account or the public live URL. |

## Known findings

### Placeholder resolver walks the prototype chain

Discovered by five tests in `workflows/lib/interpolate.test.ts` and kept failing until a fix lands.

**Setup.** The `outputs` map that `interpolate` walks is populated at runtime from node results. A node field is user-controlled text. The current `getByPath` reads `(value as Record<string, unknown>)[segment]` with no guard against prototype-chain keys.

**Observed.** Each of the following placeholders returns a host value instead of an empty string:

- `{{ x.__proto__.toString }}` with `x = {}` returns `function toString() { [native code] }`.
- `{{ x.constructor.name }}` with `x = {}` returns `Object`.
- `{{ run.call }}` where `run` is a function returns `function call() { [native code] }`.
- `{{ toString }}` on any outputs map returns `Object.prototype.toString`.

**Blast radius today.** A workflow author (inside the owning organization) can read a few host-level names through node fields. No cross-tenant leak, no code execution, no secret exposure. The test keeps the finding visible until a fix lands.

**Fix sketch.** In `getByPath`, reject the segments `__proto__`, `prototype` and `constructor`, and read with `Object.hasOwn(value, segment) ? value[segment] : undefined`.

## Static gates

Three checks run at build time and catch a class of bug the unit tests alone cannot reach.

| Check | Command | Catches |
| --- | --- | --- |
| Worker bundle gate | `npm run check:trigger` | A worker file importing `server-only`, `next/*`, `@clerk/nextjs` or any undeclared package, anywhere in the module graph reachable from a task. |
| Typecheck | `npm run typecheck` | The `satisfies` contract between `nodeRegistry` and `nodeExecutors`, Drizzle row types versus hand-written shapes, Trigger.dev task id and payload drift. |
| Lint | `npm run lint` | Standard ESLint plus the React, Next and Prettier rules. |

## Continuous integration

`.github/workflows/ci.yml` runs on push and pull_request, with two jobs.

- **checks**: install, typecheck, lint, `check:trigger`, `npm test`. Uses placeholder env values so modules that read env at load do not throw; no real secrets are stored in CI.
- **smoke**: Playwright smoke against `vars.PLAYWRIGHT_BASE_URL`. The job is skipped unless that variable is set in the repo settings, so a fork or a clean clone never tries to hit a URL it cannot reach. Reports are uploaded as an artifact named `playwright-report`.

## Prove it fails

An interview-friendly script that breaks the org filter on `getWorkflow`, runs only the tenancy test to show the failure, then restores the file and shows the test passing again.

```bash
node scripts/demo-tenancy-breaks.mjs
```

The script only touches `workflows/test-data-lib/data.ts` and restores it in a `finally` block.

## What is not tested

| Surface | Why not today | What would be needed |
| --- | --- | --- |
| `workflows/actions.ts` end to end | Calls Clerk `auth()` and Trigger.dev; needs a session harness and a Trigger dev worker. | A Clerk test harness plus `npx trigger.dev dev` running during the test. |
| `workflows/tasks/run-workflow.ts` | The task imports Trigger.dev, Browserbase and Stagehand at module load. | A Stagehand fake and a Browserbase sandbox; or a test runner that can boot Trigger.dev's test environment. |
| Liveblocks auth route | Calls `currentUser()` and the Liveblocks SDK over the network. | Clerk test keys and a Liveblocks test key, both in CI secrets. |
| Realtime UI | The run subscriber hook needs a real run. | The gated Playwright spec already covers the happy path; failure branches are still uncovered. |
| Executor-level behavior | Each executor calls Stagehand; mocking it correctly is not useful without Browserbase. | An integration environment with a scripted site under control. |

## 5-minute interview demo script

1. **(30 s)** Open the README, point at the badges, click into **docs/TESTING.md** and read the "Real test count" table out loud.
2. **(60 s)** Walk through the two layers. Vitest for the risky logic (tenancy, placeholder resolution, verification patterns, env handling). Playwright for the shape of the product.
3. **(60 s)** Show `workflows/test-data-lib/data.test.ts`. Point at the PGlite setup, the mock of `@/lib/db/client`, and the five assertions that prove `getWorkflow`, `listWorkflows`, `deleteWorkflow` and `saveWorkflowGraph` are scoped by `orgId`.
4. **(90 s)** Run `node scripts/demo-tenancy-breaks.mjs`. Narrate: the script removes the org filter, Vitest reports the tenancy test as failing, the script restores the file, Vitest reports green again. End with: "This is the test I would trust on day one."
5. **(60 s)** Open `workflows/lib/interpolate.test.ts`, point at the prototype-chain probes, and read the finding. Say what the fix is in one sentence and move on.
6. **(30 s)** Open `.github/workflows/ci.yml` and show: typecheck, lint, check:trigger, Vitest, then Playwright smoke gated on a repo variable. No secrets in CI by default.

Close: "Fifteen tests started; the suite is now 52. Five are red on purpose, naming a real finding. The rest run in three seconds."
