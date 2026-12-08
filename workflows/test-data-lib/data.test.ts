import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

import type { WorkflowGraph } from "@/lib/db/schema"

// Wire the DB used by data.ts onto an in-memory PGlite instance. The mock has
// to be set before data.ts is imported, so it imports the mocked module.
const client = new PGlite()
const db = drizzle(client, { casing: "snake_case" })

vi.mock("@/lib/db/client", () => ({ db }))

beforeAll(async () => {
  // Minimal schema copied from lib/db/schema.ts. Keeping it inline sidesteps
  // the uuid-ossp extension dance and runs the exact DDL this test depends on.
  await client.exec(`
    create table if not exists workflows (
      id uuid primary key default gen_random_uuid(),
      org_id text not null,
      name text not null,
      graph jsonb,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now()
    );
  `)
})

afterAll(async () => {
  await client.close()
})

beforeEach(async () => {
  await client.exec("truncate workflows;")
})

// Import after the mock is registered so data.ts binds to the PGlite db.
const data = await import("./data")

describe("data.ts tenancy", () => {
  it("createWorkflow persists under the given org", async () => {
    const created = await data.createWorkflow("org_a", "Workflow A")
    expect(created.orgId).toBe("org_a")
    expect(created.name).toBe("Workflow A")
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it("getWorkflow for a foreign org returns undefined", async () => {
    const created = await data.createWorkflow("org_a", "A1")
    const asOtherOrg = await data.getWorkflow("org_b", created.id)
    expect(asOtherOrg).toBeUndefined()
  })

  it("listWorkflows filters strictly by org", async () => {
    await data.createWorkflow("org_a", "A1")
    await data.createWorkflow("org_a", "A2")
    await data.createWorkflow("org_b", "B1")

    const forA = await data.listWorkflows("org_a")
    const forB = await data.listWorkflows("org_b")

    expect(forA.map((row) => row.name).sort()).toEqual(["A1", "A2"])
    expect(forB.map((row) => row.name)).toEqual(["B1"])
  })

  it("deleteWorkflow from a foreign org deletes nothing and returns undefined", async () => {
    const created = await data.createWorkflow("org_a", "A1")

    const deletedByOther = await data.deleteWorkflow("org_b", created.id)
    expect(deletedByOther).toBeUndefined()

    const stillThere = await data.getWorkflow("org_a", created.id)
    expect(stillThere).toBeDefined()
    expect(stillThere?.id).toBe(created.id)
  })

  it("deleteWorkflow from the owning org deletes and returns the row", async () => {
    const created = await data.createWorkflow("org_a", "A1")
    const deleted = await data.deleteWorkflow("org_a", created.id)
    expect(deleted?.id).toBe(created.id)
    expect(await data.getWorkflow("org_a", created.id)).toBeUndefined()
  })

  it("saveWorkflowGraph on a foreign org leaves the row untouched", async () => {
    const created = await data.createWorkflow("org_a", "A1")
    const runnableGraph = {
      nodes: [
        {
          id: "start",
          type: "step",
          position: { x: 0, y: 0 },
          data: {
            type: "start",
            kind: "trigger",
            title: "Start",
            values: {},
          },
        },
        {
          id: "open",
          type: "step",
          position: { x: 0, y: 0 },
          data: {
            type: "open-url",
            kind: "action",
            title: "Open URL",
            values: { url: "https://example.com" },
          },
        },
      ],
      edges: [{ id: "e1", source: "start", target: "open" }],
    } as unknown as WorkflowGraph

    await data.saveWorkflowGraph({
      orgId: "org_b",
      id: created.id,
      graph: runnableGraph,
    })

    const stillEmpty = await data.getWorkflow("org_a", created.id)
    expect(stillEmpty?.graph).toBeNull()
  })

  it("saveWorkflowGraph rejects an invalid graph with the validator's messages", async () => {
    const created = await data.createWorkflow("org_a", "A1")
    const invalidGraph = { nodes: [], edges: [] } as unknown as WorkflowGraph

    await expect(
      data.saveWorkflowGraph({
        orgId: "org_a",
        id: created.id,
        graph: invalidGraph,
      })
    ).rejects.toThrow(/Start trigger/)
  })
})
