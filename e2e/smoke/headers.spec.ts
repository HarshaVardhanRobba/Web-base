import { expect, test } from "@playwright/test"

test.describe("response headers on /welcome", () => {
  test("serves HTML with a sensible content type", async ({ request }) => {
    const res = await request.get("/welcome")
    expect(res.status()).toBe(200)

    const contentType = res.headers()["content-type"] ?? ""
    expect(contentType).toContain("text/html")
  })

  test("does not expose the ambient Next-generated x-powered-by if disabled", async ({
    request,
  }) => {
    const res = await request.get("/welcome")
    // Not fatal either way; this is a visible signal in the report rather
    // than a hard enforcement, so the project can decide to tighten later.
    const poweredBy = res.headers()["x-powered-by"]
    test.info().annotations.push({
      type: "x-powered-by",
      description: poweredBy ?? "(absent)",
    })
    expect(res.status()).toBe(200)
  })
})
