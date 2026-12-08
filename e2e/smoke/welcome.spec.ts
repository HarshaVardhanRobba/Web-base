import { expect, test } from "@playwright/test"

test.describe("welcome page", () => {
  test("renders the public landing route with the expected title", async ({
    page,
  }) => {
    const response = await page.goto("/welcome")
    expect(response, "server returned a response").not.toBeNull()
    expect(response!.status(), "welcome returns 200").toBe(200)
    await expect(page).toHaveTitle(/Automate the web/i)
  })

  test("has at least one visible heading", async ({ page }) => {
    await page.goto("/welcome")
    const anyHeading = page.locator("h1, h2").first()
    await expect(anyHeading).toBeVisible()
  })
})
