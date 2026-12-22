import { expect, test, type Page, type Request } from "@playwright/test"
import { TRAFFIC_PATH } from "../../apps/site/src/lib/traffic.ts"

// Traffic (#528): a public page posts its page view to the site's own endpoint and asks no other
// host for anything; the private part, the tester path and a visitor who asks not to be tracked
// post nothing. A browser driven by a program is not measured, so these tests take the mark off
// (`navigator.webdriver`), as usage.spec.ts does. The local server forwards nothing.

// The valid key of FIXTURE_KEYS in apps/site/preview-telemetry.mjs, as tester-path.spec.ts has it.
const VALID_KEY = "AB2CD3"

const asVisitor = (page: Page) =>
  page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false })
  })

/** Every report the page posts, and every request to a host other than the page's own. */
function watch(page: Page, origin: string) {
  const reports: Record<string, unknown>[] = []
  const elsewhere: string[] = []
  page.on("request", (request: Request) => {
    const url = new URL(request.url())
    if (!url.protocol.startsWith("http")) return
    if (url.origin !== origin) elsewhere.push(url.href)
    else if (url.pathname === TRAFFIC_PATH) {
      reports.push(JSON.parse(request.postData() ?? "{}") as Record<string, unknown>)
    }
  })
  return { reports, elsewhere }
}

/** Long enough for a beacon sent at load to be seen. */
const settle = (page: Page) => page.waitForTimeout(800)

test.describe("traffic: page views through the site's own endpoint", () => {
  test("a public page posts one report to its own origin and asks no other host", async ({
    page,
    baseURL,
  }) => {
    await asVisitor(page)
    const origin = new URL(baseURL!).origin
    const { reports, elsewhere } = watch(page, origin)
    await page.goto("/cv/?utm_source=newsletter&utm_campaign=premiere&k=SECRET#work")
    await expect.poll(() => reports.length).toBe(1)
    const report = reports[0]!
    expect(report.url).toBe("/cv/?utm_source=newsletter&utm_campaign=premiere")
    expect(report).not.toHaveProperty("referrer")
    for (const key of Object.keys(report)) {
      expect(["url", "title", "language", "screen"]).toContain(key)
    }
    expect(String(report.screen)).toMatch(/^\d+x\d+$/)

    // A contact link followed: one named event, from the one listener.
    const mail = page.locator('a[href^="mailto:"]').first()
    await mail.evaluate((a) => a.addEventListener("click", (e) => e.preventDefault()))
    await mail.click()
    await expect.poll(() => reports.length).toBe(2)
    expect(reports[1]!.name).toBe("contact")

    await settle(page)
    expect(elsewhere).toEqual([])
  })

  test("the home page reports itself too", async ({ page, baseURL }) => {
    await asVisitor(page)
    const { reports, elsewhere } = watch(page, new URL(baseURL!).origin)
    await page.goto("/")
    await expect.poll(() => reports.length).toBe(1)
    expect(reports[0]!.url).toBe("/")
    expect(elsewhere).toEqual([])
  })

  test("a page under /_/ posts nothing, even with the public page's markup", async ({
    page,
    baseURL,
  }) => {
    await asVisitor(page)
    const origin = new URL(baseURL!).origin
    // The CV's own HTML, served at a private address: only the path keeps the sender quiet.
    const html = await (await page.request.get("/cv/")).text()
    await page.route("**/_/probe/", (route) =>
      route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
    )
    const { reports } = watch(page, origin)
    await page.goto("/_/probe/")
    await settle(page)
    expect(reports).toEqual([])

    // A built private page (a lab) says so in its markup.
    await page.goto("/lab/")
    await expect(page.locator("html")).toHaveAttribute("data-traffic", "off")
    await settle(page)
    expect(reports).toEqual([])
  })

  test("the tester path posts nothing: an invitation's key never leaves", async ({
    page,
    baseURL,
  }) => {
    await asVisitor(page)
    const { reports } = watch(page, new URL(baseURL!).origin)
    await page.goto(`/t/?k=${VALID_KEY}`)
    await expect(page.locator("html")).toHaveAttribute("data-traffic", "off")
    await settle(page)
    expect(reports).toEqual([])
  })

  test("with Global Privacy Control, nothing is posted", async ({ page, baseURL }) => {
    await asVisitor(page)
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "globalPrivacyControl", { get: () => true })
    })
    const { reports } = watch(page, new URL(baseURL!).origin)
    await page.goto("/cv/")
    await settle(page)
    expect(reports).toEqual([])
  })

  test("a browser driven by a program posts nothing", async ({ page, baseURL }) => {
    const { reports } = watch(page, new URL(baseURL!).origin)
    await page.goto("/cv/")
    await settle(page)
    expect(reports).toEqual([])
  })
})
