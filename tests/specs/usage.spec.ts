import { expect, test, type Page, type Request } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"

// What the site measures about its own use (ADR 0022): the tracker's own events, on the cover.
// A browser driven by a program is not measured, so every other spec posts nothing; these tests
// take the mark off (`navigator.webdriver`) to see what a visitor's browser would send.

const PATH = "/cover/"
const API = "/api/usage"

interface Sent {
  v: number
  visit: string
  page: string
  events: { t: string; at: number; f: Record<string, unknown> }[]
}

const asVisitor = (page: Page) =>
  page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false })
  })

/** Every batch the page posts, as it was sent. */
function batches(page: Page): Sent[] {
  const sent: Sent[] = []
  page.on("request", (request: Request) => {
    if (new URL(request.url()).pathname !== API) return
    sent.push(JSON.parse(request.postData() ?? "{}") as Sent)
  })
  return sent
}

const types = (sent: Sent[]) => sent.flatMap((batch) => batch.events.map((event) => event.t))

test.describe("what the cover reports about its own use", () => {
  test("a browser driven by a program is not measured", async ({ page }) => {
    const sent = batches(page)
    await page.goto(PATH)
    await page.mouse.move(200, 200)
    await page.waitForTimeout(2_600)
    await page.goto("about:blank")
    expect(sent).toEqual([])
  })

  test("a visitor: the visit and the first sign of a person, in one batch", async ({ page }) => {
    await asVisitor(page)
    const sent = batches(page)
    await page.goto(PATH)
    // Nothing goes before a person shows.
    await page.waitForTimeout(2_600)
    expect(sent).toEqual([])
    const answered = page.waitForResponse((response) => response.url().endsWith(API))
    await page.mouse.move(200, 200)
    expect((await answered).status()).toBe(204)

    expect(sent).toHaveLength(1)
    const [batch] = sent
    expect(batch?.v).toBe(1)
    expect(batch?.page).toBe("cover")
    expect(batch?.visit).toMatch(/^[a-z0-9-]{16,40}$/)
    expect(types(sent)).toEqual(["visit", "first_input"])
    const visit = batch?.events[0]?.f ?? {}
    expect(visit).toMatchObject({
      width: "1024",
      tall: false,
      pointer: "fine",
      hover: true,
      motion: "reduced",
      lang: "en",
      ref: "direct",
    })
    expect(batch?.events[1]?.f).toEqual({ kind: "pointer" })
    // Only what the list names: words, numbers, yes or no.
    for (const value of Object.values(visit)) {
      expect(["string", "boolean", "number"]).toContain(typeof value)
    }
    expect(JSON.stringify(sent)).not.toContain("Mozilla")
  })

  test("leaving without a touch still says so, as the page is hidden", async ({ page }) => {
    await asVisitor(page)
    // The last batch goes by a beacon, whose body the runner does not show: it is read here.
    const beacons: Sent[] = []
    await page.exposeFunction("beaconSent", (body: string) => void beacons.push(JSON.parse(body)))
    await page.addInitScript(() => {
      const send = navigator.sendBeacon.bind(navigator)
      navigator.sendBeacon = (url, data) => {
        if (data instanceof Blob) {
          void data.text().then((body) => (window as never as Beacons).beaconSent(body))
        }
        return send(url, data)
      }
      interface Beacons {
        beaconSent(body: string): void
      }
    })
    const answered = page.waitForResponse((response) => response.url().endsWith(API))
    await page.goto(PATH)
    await page.waitForTimeout(300)
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        get: () => "hidden",
        configurable: true,
      })
      // As the browser fires it: at the document, and it bubbles.
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true }))
    })
    expect((await answered).status()).toBe(204)
    await expect.poll(() => types(beacons)).toEqual(["visit", "leave"])
    const leave = beacons[0]?.events[1]?.f ?? {}
    expect(leave.acted).toBe(false)
    expect(leave.activeMs).toBeGreaterThan(200)
  })

  test("a new load is a new visit: nothing joins the two", async ({ page }) => {
    await asVisitor(page)
    const sent = batches(page)
    for (const round of [1, 2]) {
      await page.goto(PATH)
      await page.mouse.move(200 + round, 200)
      await expect.poll(() => sent.length, { timeout: 5_000 }).toBe(round)
    }
    const [first, second] = sent.map((batch) => batch.visit)
    expect(first).not.toBe(second)
    // The id is kept nowhere in the browser.
    const kept = await page.evaluate(
      () => document.cookie + JSON.stringify(localStorage) + JSON.stringify(sessionStorage)
    )
    expect(kept).not.toContain(first)
    expect(kept).not.toContain(second)
    expect(await page.evaluate(() => document.cookie)).toBe("")
  })

  for (const [name, off] of [
    [
      "Global Privacy Control",
      () => Object.defineProperty(Navigator.prototype, "globalPrivacyControl", { get: () => true }),
    ],
    [
      "Do Not Track",
      () => Object.defineProperty(Navigator.prototype, "doNotTrack", { get: () => "1" }),
    ],
    ["the switch in this browser", () => window.localStorage.setItem("strm-measure", "off")],
  ] as const) {
    test(`a visitor who asks not to be tracked is not measured: ${name}`, async ({ page }) => {
      await asVisitor(page)
      await page.addInitScript(off)
      const sent = batches(page)
      await page.goto(PATH)
      await page.mouse.move(200, 200)
      await page.waitForTimeout(2_600)
      await page.goto("about:blank")
      expect(sent).toEqual([])
    })
  }
})

test.describe("the page where the game is not played", () => {
  test("reports its visit as the page `play`", async ({ page }) => {
    await asVisitor(page)
    const sent = batches(page)
    await page.goto("/play/")
    await page.mouse.move(200, 200)
    await expect.poll(() => types(sent), { timeout: 5_000 }).toEqual(["visit", "first_input"])
    expect(sent[0]?.page).toBe("play")
  })
})

test.describe("Jan's browser is not counted", () => {
  test("after the panel has been opened, the cover on the same origin posts nothing", async ({
    page,
  }) => {
    const html = renderPage(
      buildReport(fixtureRows(), new Date("2026-12-14T09:00:00Z"), fixtureConfig),
      {
        config: fixtureConfig,
      }
    )
    await page.route("**/_feedback-review", (route) =>
      route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
    )
    await page.goto("/_feedback-review")
    expect(await page.evaluate(() => localStorage.getItem("strm-measure"))).toBe("off")

    await asVisitor(page)
    const sent = batches(page)
    await page.goto("/cover/")
    await page.mouse.move(200, 200)
    await page.waitForTimeout(2_600)
    await page.goto("about:blank")
    expect(sent).toEqual([])
  })
})
