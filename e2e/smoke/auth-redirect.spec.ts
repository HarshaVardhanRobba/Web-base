import { expect, test } from "@playwright/test"

test.describe("auth redirects", () => {
  test("unauthenticated /workflows is redirected to /welcome (or sign-in)", async ({
    page,
  }) => {
    const response = await page.goto("/workflows", { waitUntil: "load" })
    expect(response, "server returned a response").not.toBeNull()
    // Clerk may redirect to /welcome (per proxy.ts) or to a hosted sign-in
    // page in production. Both are acceptable; what must not happen is a 200
    // on /workflows itself for an unauthenticated visitor.
    const url = page.url()
    const okTarget =
      /\/welcome($|[/?])/.test(url) ||
      /sign-in/i.test(url) ||
      /clerk/i.test(url)
    expect(okTarget, `landed on ${url}`).toBe(true)
  })
})
