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

test.describe("the pill and the cover say what happened", () => {
  // The pill's motion is what is measured: these tests allow it.
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  const split = (page: Page) => page.locator(".cover__cv [data-split]")
  const whole = (page: Page) => page.locator(".cover__cv .ui-split__whole")
  const cv = (page: Page) => page.locator(".cover__cv .ui-split__parts .ui-pill.is-quiet")

  /** The fields of every event of one type, in the order they were sent. */
  const fieldsOf = (sent: Sent[], type: string) =>
    sent.flatMap((batch) => batch.events.filter((event) => event.t === type).map((e) => e.f))

  /** The cover as a visitor's browser sees it, at a size. */
  async function visit(page: Page, width = 1440, height = 900) {
    await page.setViewportSize({ width, height })
    await asVisitor(page)
    await keepBeacons(page)
    const sent = batches(page)
    await page.goto(PATH)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    return sent
  }

  /**
   * The batch sent as the page goes goes by a beacon, and the runner never sees a request the old
   * page makes as it is left. Each beacon's body is kept in the tab's session storage, which the
   * next page of the site can read (`beaconsKept`). The page's own sending is not changed.
   */
  const keepBeacons = (page: Page) =>
    page.addInitScript(() => {
      const Native = Blob
      const texts = new WeakMap<Blob, string>()
      window.Blob = class extends Native {
        constructor(parts?: BlobPart[], options?: BlobPropertyBag) {
          super(parts, options)
          if (parts?.every((part) => typeof part === "string")) texts.set(this, parts.join(""))
        }
      }
      const send = navigator.sendBeacon.bind(navigator)
      navigator.sendBeacon = (url, data) => {
        const text = data instanceof Native ? texts.get(data) : undefined
        if (text) {
          const kept = JSON.parse(sessionStorage.getItem("beacons") ?? "[]") as unknown[]
          sessionStorage.setItem("beacons", JSON.stringify([...kept, JSON.parse(text)]))
        }
        return send(url, data)
      }
    })
  const beaconsKept = (page: Page) =>
    page.evaluate(() => JSON.parse(sessionStorage.getItem("beacons") ?? "[]") as Sent[])

  async function holdOnPill(page: Page, ms: number) {
    const box = await whole(page).boundingBox()
    if (!box) throw new Error("the pill has no box")
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(ms)
  }

  for (const [width, height, layout] of [
    [1440, 900, "row"],
    [390, 844, "column"],
  ] as const) {
    test(`a press reports the press and the split, laid out in a ${layout} at ${width}`, async ({
      page,
    }) => {
      const sent = await visit(page, width, height)
      await whole(page).click({ delay: 50 })
      await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
      await expect.poll(() => fieldsOf(sent, "pill_split"), { timeout: 5_000 }).toHaveLength(1)
      expect(fieldsOf(sent, "pill_press")).toHaveLength(1)
      expect(fieldsOf(sent, "pill_press")[0]).toMatchObject({ pointer: "mouse", n: 1 })
      expect(fieldsOf(sent, "pill_split")).toEqual([{ via: "press", layout, n: 1 }])
    })
  }

  test("the pair left alone merges by itself, and says how long it stood", async ({ page }) => {
    const sent = await visit(page)
    await whole(page).click({ delay: 50 })
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
    // The pair stands 3.5 s at rest, then merges back (params.ts, `mergeAfter`).
    await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 10_000 })
    await expect.poll(() => fieldsOf(sent, "pill_merge"), { timeout: 5_000 }).toHaveLength(1)
    const [merge] = fieldsOf(sent, "pill_merge")
    expect(merge?.via).toBe("idle")
    expect(merge?.openMs).toBeGreaterThan(3_000)
  })

  test("choosing the CV reports the choice before the page goes", async ({ page }) => {
    const sent = await visit(page)
    await whole(page).click({ delay: 50 })
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
    await cv(page).click()
    await expect(page).toHaveURL(/\/cv\/$/)
    const all = [...sent, ...(await beaconsKept(page))]
    expect(fieldsOf(all, "pill_choice")).toHaveLength(1)
    const [choice] = fieldsOf(all, "pill_choice")
    expect(choice).toMatchObject({ choice: "cv", pointer: "mouse", n: 1 })
    expect(choice?.openMs).toBeGreaterThanOrEqual(0)
  })

  test("a press after the hint said pssst… says so", async ({ page }) => {
    const sent = await visit(page)
    // At the defaults "pssst…" is on at about 7.6 s and "hold me!" joins it 1.2 s later.
    await expect(split(page)).toHaveAttribute("data-hint", "pssst", { timeout: 15_000 })
    await whole(page).click({ delay: 50 })
    await expect.poll(() => fieldsOf(sent, "pill_press"), { timeout: 5_000 }).toHaveLength(1)
    expect(fieldsOf(sent, "pill_press")[0]).toEqual({
      pointer: "mouse",
      hint: "pssst",
      seen: "pssst",
      n: 1,
    })
    // The moments shown before it, once each, in the first round.
    expect(fieldsOf(sent, "pill_hint")).toEqual([
      { moment: "twitch", round: 1 },
      { moment: "pssst", round: 1 },
    ])
  })

  test("a held press let go on the pill tears it", async ({ page }) => {
    const sent = await visit(page)
    await holdOnPill(page, 900)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    await page.mouse.up()
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
    await expect.poll(() => fieldsOf(sent, "pill_split"), { timeout: 5_000 }).toHaveLength(1)
    const [strain] = fieldsOf(sent, "pill_strain")
    expect(strain).toMatchObject({ end: "tear", pointer: "mouse" })
    expect(strain?.heldMs).toBeGreaterThan(500)
    expect(fieldsOf(sent, "pill_split")[0]).toMatchObject({ via: "strain", layout: "row" })
    // One press, not two: the click that ends the tear is not another.
    expect(fieldsOf(sent, "pill_press")).toHaveLength(1)
  })

  test("a held press let go off the pill eases back, and nothing opens", async ({ page }) => {
    const sent = await visit(page)
    await holdOnPill(page, 600)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    await page.mouse.move(5, 5)
    await page.mouse.up()
    await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 3_000 })
    await expect.poll(() => fieldsOf(sent, "pill_strain"), { timeout: 5_000 }).toHaveLength(1)
    expect(fieldsOf(sent, "pill_strain")[0]).toMatchObject({ end: "back", pointer: "mouse" })
    expect(fieldsOf(sent, "pill_split")).toEqual([])
    expect(fieldsOf(sent, "pill_merge")).toEqual([])
  })

  test("a click on the title lands on nothing, and says so", async ({ page }) => {
    const sent = await visit(page)
    await page.locator(".cover__title").click()
    await expect
      .poll(() => fieldsOf(sent, "dead_click"), { timeout: 5_000 })
      .toEqual([{ target: "title", pointer: "mouse" }])
  })

  test("a click that folds the open blob is not a dead click", async ({ page }) => {
    const sent = await visit(page)
    const blob = page.locator(".ui-blob")
    await page.locator(".ui-blob__title").click()
    await expect(blob).toHaveClass(/is-open/)
    await page.locator(".cover__title").click()
    await expect(blob).not.toHaveClass(/is-open/)
    // The menu's close is reported; the press that folded it is not a dead click.
    await expect
      .poll(() => fieldsOf(sent, "menu"), { timeout: 5_000 })
      .toEqual([
        { where: "blob", action: "open" },
        { where: "blob", action: "close" },
      ])
    expect(fieldsOf(sent, "dead_click")).toEqual([])
    // With the blob folded, the next click on the title is one.
    await page.locator(".cover__title").click()
    await expect
      .poll(() => fieldsOf(sent, "dead_click"), { timeout: 5_000 })
      .toEqual([{ target: "title", pointer: "mouse" }])
  })

  test("the blob opened and its theme changed are reported", async ({ page }) => {
    const sent = await visit(page)
    await page.locator(".ui-blob__title").click()
    await expect(page.locator(".ui-blob")).toHaveClass(/is-open/)
    await page.locator("[data-blob='theme']").click()
    await expect
      .poll(() => fieldsOf(sent, "setting"), { timeout: 5_000 })
      .toEqual([{ name: "theme", value: "light", where: "blob" }])
    expect(fieldsOf(sent, "menu")[0]).toEqual({ where: "blob", action: "open" })
    // A control is not a dead click.
    expect(fieldsOf(sent, "dead_click")).toEqual([])
  })

  test("Enter on the whole pill follows its link, and says where", async ({ page }) => {
    const sent = await visit(page)
    await page.mouse.move(200, 200)
    await whole(page).focus()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/cv\/$/)
    const all = [...sent, ...(await beaconsKept(page))]
    expect(fieldsOf(all, "nav")).toEqual([{ to: "cv", from: "pill" }])
    expect(fieldsOf(all, "pill_press")).toHaveLength(1)
    expect(fieldsOf(all, "pill_press")[0]).toMatchObject({ pointer: "key", n: 1 })
  })

  test("the pill's lab posts nothing", async ({ page }) => {
    await asVisitor(page)
    const sent = batches(page)
    await page.goto("/lab/split-pill/")
    const pill = page.locator("[data-split] .ui-split__whole").first()
    await pill.click({ delay: 50 })
    await page.waitForTimeout(2_600)
    await page.goto("about:blank")
    expect(sent).toEqual([])
  })
})
