import { expect, test } from "@playwright/test"

// Gated happy-path spec. Skipped unless TEST_E2E=1 and the Clerk test
// credentials below are set. It drives a real Clerk account and a real
// Trigger.dev + Browserbase run, so run it only against a disposable
// development organization. The spec writes nothing to a production account
// and is never pointed at the public live URL.

const enabled = process.env.TEST_E2E === "1"
const user = process.env.TEST_E2E_CLERK_USER ?? ""
const password = process.env.TEST_E2E_CLERK_PASSWORD ?? ""

test.describe("create and run a workflow (gated)", () => {
  test.skip(
    !enabled || !user || !password,
    "Set TEST_E2E=1 and TEST_E2E_CLERK_USER / TEST_E2E_CLERK_PASSWORD to run."
  )

  test("signs in, creates a workflow, runs an Open URL step", async ({
    page,
  }) => {
    // 1. Visit the welcome page and head to sign-in.
    await page.goto("/welcome")
    await page
      .getByRole("link", { name: /sign in/i })
      .first()
      .click()

    // 2. Clerk hosted sign-in. Field selectors mirror the Clerk defaults.
    await page.getByLabel(/email address|email/i).fill(user)
    await page.getByRole("button", { name: /continue|next/i }).click()
    await page.getByLabel(/password/i).fill(password)
    await page.getByRole("button", { name: /continue|sign in/i }).click()

    // 3. Land on the dashboard, create a workflow.
    await page.waitForURL(/\/workflows|\/choose-organization/)
    if (page.url().includes("choose-organization")) {
      test.fail(
        true,
        "Signed-in test account has no active organization; create one in Clerk first."
      )
    }

    await page.getByRole("button", { name: /new workflow|create/i }).click()
    await page.waitForURL(/\/workflows\/[0-9a-f-]+/)

    // 4. Drag an Open URL node, wire Start to it, fill the URL.
    //    The canvas uses @xyflow/react; interactions need real events.
    await page.getByText(/open url/i).first().dragTo(page.locator("canvas"))
    const urlInput = page.getByLabel(/url/i).first()
    await urlInput.fill("https://example.com")

    // 5. Press Run and wait for the Open URL step to reach done.
    await page.getByRole("button", { name: /^run$/i }).click()
    await expect(
      page.getByText(/done|succeeded|completed/i).first()
    ).toBeVisible({ timeout: 90_000 })
  })
})
