[← Back to README](../README.md)

# API

web-base does not expose a REST API for third parties today. The public interface is a small set of Next Server Actions plus one HTTP route used by Liveblocks. This document records every shape.

## Server Actions

All Server Actions live in `workflows/actions.ts` and begin with `"use server"`. Every one of them reads `auth()` from `@clerk/nextjs/server`, requires an active organization, and operates strictly on `(id, orgId)`.

### `createWorkflowAction(name: string)`

| Field | Value |
| --- | --- |
| Purpose | Create a new workflow owned by the active organization, revalidate the sidebar and redirect to the editor. |
| Input | `name` — the display name. |
| Output | None; redirects to `/workflows/<id>` via `redirect()`. |
| Auth | Requires `orgId`. Throws `"No active organization"` otherwise. |
| Errors | Anything thrown by `createWorkflow` in `workflows/test-data-lib/data.ts`. |

### `deleteWorkflowAction(id: string)`

| Field | Value |
| --- | --- |
| Purpose | Delete a workflow and tear down its Liveblocks room. |
| Input | `id` — the workflow id. |
| Output | None; revalidates the sidebar and redirects to `/`. |
| Auth | Requires `orgId`; the delete query is scoped by it, so a foreign id matches nothing. |
| Errors | `"Workflow not found"` when the scoped delete returns undefined. A Liveblocks 404 while deleting a room that was never opened is swallowed. |

### `runWorkflowAction({ id, graph })`

| Field | Value |
| --- | --- |
| Purpose | Save the pending graph, trigger the `run-workflow` task and return realtime credentials for the client. |
| Input | `id: string`, `graph: WorkflowGraph` (shape in `lib/db/schema.ts`). |
| Output | `{ runId: string; publicAccessToken: string }`. The token is already scoped to this one run. |
| Auth | Requires `orgId`. |
| Errors | Thrown by `saveWorkflowGraph` or by the Trigger.dev SDK. |

### `cancelWorkflowRunAction(runId: string)`

| Field | Value |
| --- | --- |
| Purpose | Cancel an in-flight run. |
| Input | `runId` — the Trigger.dev run id. |
| Output | None. |
| Auth | Requires `orgId`. |
| Errors | Thrown by `runs.cancel`. |

## HTTP routes

Only one HTTP route is served by the app today.

### `POST /api/liveblocks/auth`

| Field | Value |
| --- | --- |
| Purpose | Issue a Liveblocks ID token for the signed-in user and their active organization, so the client can join the room keyed by the current workflow id. |
| Request body | Empty. The client (Liveblocks) calls this during its join handshake. |
| Response | `{ token: string }` from `liveblocks.identifyUser`, serialized by the Liveblocks SDK. Status `403` with `"Not signed in"` or `"No active organization"` when either is missing. |
| Auth | Reads Clerk session via `auth()`; user info via `currentUser()`. |
| Side effects | None. |

The token is an ID token (identity only). Room-level permissions are set when a room is created with `groupsAccesses` keyed by the organization id.

## Run metadata shape

The task writes three top-level keys to run metadata during execution. The client reads them through `useRealtimeRun`.

| Key | Type | What it means |
| --- | --- | --- |
| `steps` | `RunStep[]` | One entry per connected node in topological order; see below. |
| `sessionUrl` | `string` | Browserbase Live View URL; present once a browser node has opened the session. |
| `verification` | `PendingVerification` | Present only while a step is paused on a security checkpoint. |

```ts
type RunStep = {
  id: string
  status: "pending" | "running" | "waiting" | "done" | "failed"
  output?: string // text-flattened and trimmed to 500 characters
}

type PendingVerification = {
  stepId: string
  url: string
  tokenId: string
  publicToken: string
}
```

## Node executor contract

An executor receives `{ values, getStagehand }` and returns an object whose keys match the `outputs` declared in the node's manifest entry in `workflows/nodes/settings.ts`.

| Node type | Field keys | Output keys |
| --- | --- | --- |
| `start` | none | none |
| `open-url` | `url`, `Method` | `url`, `title` |
| `act` | `instruction` | `success`, `message`, `url` |
| `extract` | `instruction` | `extraction` |
| `observe` | `instruction` | `matches` |
| `screenshot` | none | `screenshot` |
| `agent` | `instruction` | `success`, `message`, `completed` |

A downstream node references an upstream output as `{{ nodeId.field }}`. The grammar is in `workflows/lib/interpolate.ts`; indexed access such as `{{ list.items[0].name }}` is supported.

## Code map

| File | What is in it |
| --- | --- |
| `workflows/actions.ts` | The Server Actions above. |
| `workflows/lib/trigger-run-workflow.ts` | The one helper that triggers the `run-workflow` task; owns the id and the payload type. |
| `workflows/lib/trigger-client.ts` | SDK configuration for `runs.cancel`. |
| `workflows/tasks/run-workflow.ts` | The task: toposort, per-node dispatch, metadata writes, verification wait. |
| `workflows/nodes/settings.ts` | The node registry. One entry per node type. |
| `workflows/nodes/node-executors.ts` | One executor per node type, keyed off the registry through a `satisfies` contract. |
| `workflows/nodes/executors/` | One file per executor: `act.ts`, `agent.ts`, `extract.ts`, `observe.ts`, `open-url.ts`, `screenshot.ts`. |
| `workflows/lib/browserbase.ts` | Lazy single Stagehand instance, session id, Live View URL helper. |
| `workflows/lib/interpolate.ts` | Placeholder resolution. |
| `workflows/lib/graphvalidator.ts` | Structural validation before a run. |
| `workflows/lib/secrets.ts` | Reads `WORKFLOW_SECRET_*` into Stagehand variables. |
| `workflows/lib/verification.ts` | `VerificationRequiredError` and the URL and message patterns that detect a checkpoint. |
| `workflows/test-data-lib/data.ts` | Org-scoped queries against the `workflows` table. |
| `app/api/liveblocks/auth/route.ts` | The HTTP route above. |
| `lib/db/schema.ts` | Drizzle schema; `workflow` row type via `$inferSelect`. |
| `lib/db/index.ts` | Neon client for Next; marked `server-only`. |
| `lib/db/client.ts` | Same client without `server-only`, for the worker. |
| `proxy.ts` | `clerkMiddleware` over every non-asset route. |
| `trigger.config.ts` | Trigger.dev project ref, dirs, retries, maxDuration. |
| `drizzle.config.ts` | drizzle-kit config; direct connection URL. |

## Error shapes

Server Actions throw plain `Error` objects. The client should treat the thrown message as human-readable text. Routes return a `Response` with a 403 status plus a short reason string on auth failure.

The task reports failures by setting `steps[i].status = "failed"` and rethrowing so the Trigger.dev run itself is marked failed. There is no bespoke error wire format.
