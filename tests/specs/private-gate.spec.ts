import { readFile } from "node:fs/promises"
import { expect, test, type Page, type Route } from "@playwright/test"
import { APP_CSS_PATH } from "../../apps/site/src/lib/private-rooms.ts"
import { handlePrivate, type PrivateEnv } from "../../apps/site/src/worker/private.ts"
import { FIXTURE_END, usageFixtureRows } from "../../apps/site/src/worker/usage-fixture.ts"
import { memoryUsage } from "../../apps/site/src/worker/usage.ts"

// The gate of /_/ on a stage with a password (a preview), as the Worker runs it: every request
// under /_/ (the room and its stylesheet) goes through `handlePrivate`, with the gate's own
// in-memory limit at its fallback, the same number as FEEDBACK_LIMIT. The local server opens /_/
// without a password (FEEDBACK_DEV) and counts nothing, so this spec answers those requests
// itself. The built files come from dist; the rows are the fixture's.

const DIST = new URL("../../apps/site/dist/", import.meta.url)
const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
}

/** The Worker's ASSETS binding, read from the build. */
const ASSETS = {
  async fetch(request: Request | string): Promise<Response> {
    const path = new URL(typeof request === "string" ? request : request.url).pathname
    const file = path.endsWith("/") ? `${path}index.html` : path
    try {
      const body = await readFile(new URL(`.${file}`, DIST))
      const type = TYPES[file.split(".").pop() ?? ""] ?? "application/octet-stream"
      return new Response(body, { headers: { "content-type": type } })
    } catch {
      return new Response("missing", { status: 404 })
    }
  },
}

async function gate(page: Page): Promise<void> {
  const env: PrivateEnv = { FEEDBACK_PASSWORD: "pw", ASSETS }
  const usage = memoryUsage()
  usage.rows.push(...usageFixtureRows())
  const options = {
    hits: new Map<string, number[]>(),
    usage,
    now: () => FIXTURE_END + 3_600_000,
  }
  await page.route("**/_/**", async (route: Route) => {
    const request = route.request()
    // Signed in: the browser sends the password with every request of the realm.
    const response = await handlePrivate(
      new Request(request.url(), {
        method: request.method(),
        headers: { ...request.headers(), authorization: `Basic ${btoa("jan:pw")}` },
      }),
      env,
      options
    )
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    })
  })
}

/** The app stylesheet is on the page with its rules: the page has its layout. */
const styled = (page: Page) =>
  page.evaluate((href) => {
    const sheet = [...document.styleSheets].find((s) => s.href?.endsWith(href))
    try {
      return (sheet?.cssRules.length ?? 0) > 0
    } catch {
      return false
    }
  }, APP_CSS_PATH)

test("forty filter clicks in a row: each answer is the room, with its layout", async ({ page }) => {
  test.setTimeout(120_000)
  await gate(page)
  await page.goto("/_/usage/")
  const filters = [
    ["Period", "30 days"],
    ["Device", "Phone"],
    ["Period", "180 days"],
    ["Device", "All devices"],
    ["Period", "7 days"],
    ["Device", "Desktop"],
  ] as const
  for (let i = 0; i < 40; i++) {
    const [group, name] = filters[i % filters.length]!
    const answered = page.waitForResponse((r) => r.request().resourceType() === "document")
    await page.getByRole("navigation", { name: group }).getByRole("link", { name }).click()
    expect((await answered).status(), `click ${i + 1}`).toBe(200)
    await page.waitForLoadState("load")
    expect(await styled(page), `click ${i + 1}: the stylesheet`).toBe(true)
  }
})
