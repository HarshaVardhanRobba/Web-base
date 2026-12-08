#!/usr/bin/env node
// Prove-it-fails demo. Used for the interview walkthrough.
//
// Breaks the org-scoped WHERE in workflows/test-data-lib/data.ts, runs the
// tenancy test file, shows the failure, then restores the file and shows the
// test passing again. Never modifies anything outside the one file it names.

import { readFileSync, writeFileSync } from "node:fs"
import { spawnSync } from "node:child_process"

const file = "workflows/test-data-lib/data.ts"
const original = readFileSync(file, "utf8")

const broken = original.replace(
  "await db\n    .select()\n    .from(workflows)\n    .where(and(eq(workflows.id, id), eq(workflows.orgId, orgId)))\n    .limit(1);",
  "await db\n    .select()\n    .from(workflows)\n    .where(eq(workflows.id, id))\n    .limit(1);"
)

if (broken === original) {
  console.error(
    "Could not patch getWorkflow; the source may have changed. Update this script."
  )
  process.exit(2)
}

function run(label) {
  console.log(`\n==== ${label} ====`)
  const result = spawnSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["vitest", "run", "workflows/test-data-lib/data.test.ts"],
    { stdio: "inherit" }
  )
  return result.status ?? 1
}

try {
  writeFileSync(file, broken)
  console.log("Broke the org filter in getWorkflow.")
  const broke = run("Run 1: tests against the broken code (expect failure)")
  if (broke === 0) {
    console.error(
      "The broken code still passed the suite. The guard is weaker than expected."
    )
  } else {
    console.log("Observed the expected failure.")
  }
} finally {
  writeFileSync(file, original)
  console.log("\nRestored workflows/test-data-lib/data.ts.")
}

const fixed = run("Run 2: tests against the restored code (expect pass)")
process.exit(fixed === 0 ? 0 : 1)
