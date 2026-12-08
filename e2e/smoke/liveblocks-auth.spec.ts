import { expect, test } from "@playwright/test"

test.describe("POST /api/liveblocks/auth", () => {
  test("rejects an unauthenticated request", async ({ request }) => {
    const res = await request.post("/api/liveblocks/auth", {
      data: { room: "any" },
    })

    // Not signed in and no active organization both return 403 per the route
    // handler. Anything 2xx would mean an unauthenticated client can join a
    // Liveblocks room, which is the bug this test guards against.
    expect(res.status()).toBe(403)

    const body = await res.text()
    expect(body).toMatch(/not signed in|no active organization/i)
  })
})
