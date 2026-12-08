import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { workflowSecrets } from "./secrets"

// Snapshot the env and restore it after each case; the module reads
// process.env every call, so mutating it per-test is safe.
let snapshot: NodeJS.ProcessEnv

beforeEach(() => {
  snapshot = { ...process.env }
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("WORKFLOW_SECRET_")) delete process.env[key]
  }
})

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("WORKFLOW_SECRET_")) delete process.env[key]
  }
  for (const [key, value] of Object.entries(snapshot)) {
    if (key.startsWith("WORKFLOW_SECRET_")) process.env[key] = value
  }
})

describe("workflowSecrets", () => {
  it("returns undefined when no prefixed vars are set", () => {
    expect(workflowSecrets()).toBeUndefined()
  })

  it("strips the WORKFLOW_SECRET_ prefix and keeps the rest of the key", () => {
    process.env.WORKFLOW_SECRET_LINKEDIN_PASSWORD = "p@ssw0rd"
    expect(workflowSecrets()).toEqual({ LINKEDIN_PASSWORD: "p@ssw0rd" })
  })

  it("picks up multiple prefixed vars", () => {
    process.env.WORKFLOW_SECRET_A = "1"
    process.env.WORKFLOW_SECRET_B = "2"
    const vars = workflowSecrets()
    expect(vars?.A).toBe("1")
    expect(vars?.B).toBe("2")
  })

  it("ignores vars that do not carry the prefix", () => {
    process.env.SOMETHING_ELSE = "irrelevant"
    expect(workflowSecrets()).toBeUndefined()
  })

  it("skips a prefixed var whose value is an empty string", () => {
    process.env.WORKFLOW_SECRET_EMPTY = ""
    expect(workflowSecrets()).toBeUndefined()
  })
})
