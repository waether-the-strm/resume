import { expect, test, type Page } from "@playwright/test"

// The tester path (#291, ADR 0015). The suite runs on a local build, where `/` is the home page
// and the preview server gates /t/ with two fixture invitations (apps/site/preview-telemetry.mjs;
// tests/README.md): one valid, one revoked.

// The same two keys as FIXTURE_KEYS in apps/site/preview-telemetry.mjs.
const valid = "AB2CD3"
const revoked = "ZZ9YY8"

function collectPosts(page: Page): Record<string, unknown>[] {
  const posts: Record<string, unknown>[] = []
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/telemetry")) {
      const body = request.postData()
      if (body) posts.push(JSON.parse(body) as Record<string, unknown>)
    }
  })
  return posts
}

test.describe("a valid link", () => {
  test("shows the home page with the testing layer open, unlisted", async ({ page }) => {
    await page.goto(`/t/?tester=Ada&k=${valid}`)
    await expect(page.locator(".message .headline")).toContainText("clear at a glance")
    await expect(page.locator("[data-testing='modal']")).toBeVisible()
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex")
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0)
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0)
  })

  test("a lower-case key opens it too", async ({ page }) => {
    await page.goto(`/t/?tester=Ada&k=${valid.toLowerCase()}`)
    await expect(page.locator("[data-testing='modal']")).toBeVisible()
  })

  test("sends the key with session_start, and remembers the way back", async ({ page }) => {
    const posts = collectPosts(page)
    await page.goto(`/t/?tester=Ada&k=${valid}&copy=b`)
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "Start reading" })
      .click()
    await expect.poll(() => posts.filter((post) => post.type === "session_start").length).toBe(1)
    expect(posts.find((post) => post.type === "session_start")).toMatchObject({
      type: "session_start",
      testerName: "Ada",
      inviteKey: valid,
    })
    const remembered = await page.evaluate(() => localStorage.getItem("strm.testing.invite"))
    expect(remembered).toBe(`tester=Ada&k=${valid}&copy=b`)
    const key = await page.evaluate(() => sessionStorage.getItem("strm.testing.key"))
    expect(key).toBe(valid)
  })
})

test.describe("a link the gate refuses ends on the home page, with no layer", () => {
  const refused: [string, string][] = [
    ["no key", "/t/?tester=Ada"],
    ["no query", "/t/"],
    ["the slash missing and no key", "/t"],
    ["a junk key", "/t/?tester=Ada&k=nope"],
    ["a malformed key", "/t/?tester=Ada&k=AB2CD0"],
    ["an unknown key", "/t/?tester=Ada&k=ZZZZZZ"],
    ["the revoked key", `/t/?tester=Ada&k=${revoked}`],
  ]
  for (const [name, address] of refused) {
    test(name, async ({ page }) => {
      const posts = collectPosts(page)
      await page.goto(address)
      await page.waitForLoadState("networkidle")
      const url = new URL(page.url())
      expect(url.pathname).toBe("/")
      // The home page ignores the signal in the fragment; the cover reads it (way-back.ts).
      await expect(page.locator(".message .headline")).toContainText("clear at a glance")
      await expect(page.locator("[data-testing]")).toHaveCount(0)
      expect(posts).toEqual([])
    })
  }

  test("the answer is a 302 to /#closed", async ({ request }) => {
    const response = await request.get("/t/?k=nope", { maxRedirects: 0 })
    expect(response.status()).toBe(302)
    expect(response.headers().location).toBe("/#closed")
  })
})

test("the way back is on the production cover only, not on the preview-style /cover/", async ({
  request,
}) => {
  // seo.spec.ts checks that the production build's `/` carries it.
  const cover = await (await request.get("/cover/")).text()
  expect(cover).not.toContain("strm.testing.invite")
  expect(cover).not.toContain("#closed")
})
