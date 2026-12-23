import { expect, test, type Page, type Request } from "@playwright/test"
import { handOverClock, playToTheEnd } from "../bot-clock.ts"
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

/**
 * The game's opening runs a fixed number of frames, each counted as at most 100 ms, so its length
 * in real time is the cost of a frame. On a loaded machine drawing the stones in software it was
 * measured at 3 to 14 s (about 16 frames); this is a ceiling for a condition, not a pause.
 */
const GAME_STARTS_MS = 30_000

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
    // What the browser itself delivers before the test moves the mouse, heard as the tracker
    // hears it. Once in CI a batch left with no input from the test (#462): if it happens again,
    // the message names the event the tracker took for a person.
    await page.addInitScript(() => {
      const heard: string[] = []
      ;(window as unknown as { heard: string[] }).heard = heard
      for (const name of [
        "pointerdown",
        "pointermove",
        "touchstart",
        "keydown",
        "wheel",
        "scroll",
      ]) {
        addEventListener(
          name,
          (event) => {
            if (!event.isTrusted || heard.length >= 5) return
            const { pointerType, clientX, clientY, movementX, movementY } = event as PointerEvent
            const where = clientX === undefined ? "" : ` at ${clientX},${clientY}`
            const moved = movementX === undefined ? "" : `, moved ${movementX},${movementY}`
            heard.push(
              `${event.type} ${pointerType ?? ""}${where}${moved}, ${Math.round(event.timeStamp)} ms`
            )
          },
          { capture: true, passive: true }
        )
      }
    })
    const sent = batches(page)
    await page.goto(PATH)
    // Nothing goes before a person shows.
    await page.waitForTimeout(2_600)
    const heard = await page.evaluate(() => (window as unknown as { heard: string[] }).heard)
    expect(
      sent,
      `before any input, the browser delivered: ${heard.join("; ") || "nothing"}`
    ).toEqual([])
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

  test("a tagged link: the visit keeps the registry's tags; the bar loses them", async ({
    page,
  }) => {
    await asVisitor(page)
    const sent = batches(page)
    const pages: Record<string, unknown>[] = []
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/api/page") {
        pages.push(JSON.parse(request.postData() ?? "{}") as Record<string, unknown>)
      }
    })
    await page.goto(
      `${PATH}?utm_source=linkedin&utm_medium=post&utm_campaign=premiere-2027-01&keep=1#x`
    )
    // The tags leave the address bar; another parameter and the hash stay.
    await expect.poll(() => page.evaluate(() => location.search + location.hash)).toBe("?keep=1#x")
    const answered = page.waitForResponse((response) => response.url().endsWith(API))
    await page.mouse.move(200, 200)
    await answered
    expect(sent[0]?.events[0]?.t).toBe("visit")
    expect(sent[0]?.events[0]?.f).toMatchObject({
      source: "linkedin",
      medium: "post",
      campaign: "premiere-2027-01",
    })
    // The page view read the address before it was cleaned.
    await expect.poll(() => pages.length).toBe(1)
    expect(pages[0]?.url).toBe(
      `${PATH}?utm_source=linkedin&utm_medium=post&utm_campaign=premiere-2027-01`
    )
  })

  test("an unknown tag is not in the batch", async ({ page }) => {
    await asVisitor(page)
    const sent = batches(page)
    await page.goto(`${PATH}?utm_source=LinkedIn&utm_medium=someone&utm_campaign=acme-corp`)
    await expect.poll(() => page.evaluate(() => location.search)).toBe("")
    const answered = page.waitForResponse((response) => response.url().endsWith(API))
    await page.mouse.move(200, 200)
    await answered
    const visit = sent[0]?.events[0]?.f ?? {}
    expect(visit).not.toHaveProperty("source")
    expect(visit).not.toHaveProperty("medium")
    expect(visit).not.toHaveProperty("campaign")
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

// The game says what happened (#413). It is played with motion allowed (`?play` needs it).
// Batches wait two seconds before they go; the last one, as the page is hidden, goes by a beacon,
// read here as the test above reads it.

interface Beacons {
  beaconSent(body: string): void
}

/** Every batch the page sends, by `fetch` or by a beacon, each once. */
async function everyBatch(page: Page): Promise<Sent[]> {
  const sent: Sent[] = []
  const seen = new Set<string>()
  const keep = (body: string | null): void => {
    if (!body || seen.has(body)) return
    seen.add(body)
    sent.push(JSON.parse(body) as Sent)
  }
  page.on("request", (request: Request) => {
    if (new URL(request.url()).pathname === API) keep(request.postData())
  })
  await page.exposeFunction("beaconSent", (body: string) => keep(body))
  await page.addInitScript(() => {
    const send = navigator.sendBeacon.bind(navigator)
    navigator.sendBeacon = (url, data) => {
      if (data instanceof Blob) {
        void data.text().then((body) => (window as never as Beacons).beaconSent(body))
      }
      return send(url, data)
    }
  })
  return sent
}

type Reported = Sent["events"][number]
const events = (sent: Sent[], type?: string): Reported[] =>
  sent.flatMap((batch) => batch.events).filter((event) => !type || event.t === type)
const fieldsOf = (sent: Sent[], type: string) => events(sent, type).map((event) => event.f)

const hide = (page: Page) =>
  page.evaluate(() => {
    for (const [name, value] of [
      ["visibilityState", "hidden"],
      ["hidden", true],
    ] as const) {
      Object.defineProperty(document, name, { get: () => value, configurable: true })
    }
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }))
  })

test.describe("what the game reports", () => {
  test.describe.configure({ timeout: 90_000 })
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test("`?play`: the start, from the query, with its render and the reason for it", async ({
    page,
  }) => {
    await asVisitor(page)
    const sent = await everyBatch(page)
    await page.goto(`${PATH}?play`)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: GAME_STARTS_MS })
    await page.mouse.move(200, 200)
    await expect.poll(() => fieldsOf(sent, "game_start"), { timeout: 5_000 }).toHaveLength(1)
    const [start] = fieldsOf(sent, "game_start")
    expect(start).toMatchObject({ game: 1, from: "query" })
    expect(["gems", "css"]).toContain(start?.render)
    expect(["chosen", "no-webgl2", "software", "failed", "off", "lost"]).toContain(start?.why)
    // Without the stones, a reason why not; with them, chosen.
    expect(start?.why === "chosen").toBe(start?.render === "gems")
    // From the press to the first frame. A frame's time is where the frame began, which can be
    // before the moment the page took as the press, so the page says 0 then, never less; it is
    // whole milliseconds and within the wait.
    expect(Number.isInteger(start?.loadMs)).toBe(true)
    expect(Number(start?.loadMs)).toBeGreaterThanOrEqual(0)
    expect(Number(start?.loadMs)).toBeLessThan(GAME_STARTS_MS)
    expect(start?.bricks).toBe(await page.locator(".game__brick").count())
  })

  test("the first move and launch by the mouse, the keys after it, and leaving", async ({
    page,
  }) => {
    await asVisitor(page)
    const sent = await everyBatch(page)
    await page.goto(`${PATH}?play`)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: GAME_STARTS_MS })
    await page.mouse.move(500, 400)
    await page.mouse.move(540, 400)
    await page.mouse.down()
    await page.mouse.up()
    await expect(page.locator(".game__hint")).toBeHidden()
    await page.keyboard.press("ArrowLeft")
    await page.keyboard.press("ArrowLeft")
    await page.keyboard.press("Escape")
    await expect(page.locator(".game")).toHaveCount(0)
    await expect.poll(() => fieldsOf(sent, "game_exit"), { timeout: 5_000 }).toHaveLength(1)

    expect(fieldsOf(sent, "game_move")).toEqual([
      { game: 1, control: "mouse", waitMs: expect.any(Number) },
    ])
    expect(fieldsOf(sent, "game_launch")).toEqual([
      { game: 1, control: "mouse", waitMs: expect.any(Number) },
    ])
    // Another control once, however many times it is pressed.
    expect(fieldsOf(sent, "game_control")).toEqual([{ game: 1, to: "keys", n: 1 }])
    const [end] = fieldsOf(sent, "game_end")
    expect(end).toMatchObject({ game: 1, outcome: "left", switches: 1, menus: 0, lost: 0 })
    // The bricks on the board, as at the start; the bricks broken, fewer than all of them.
    expect(end?.bricks).toBe(fieldsOf(sent, "game_start")[0]?.bricks)
    expect(end?.broken).toBeGreaterThanOrEqual(0)
    expect(end?.broken).toBeLessThan(Number(end?.bricks))
    expect(["mouse", "keys"]).toContain(end?.control)
    expect(["under30", "30to50", "over50"]).toContain(end?.fps)
    expect(fieldsOf(sent, "game_exit")).toEqual([{ game: 1, via: "escape", after: "play" }])
    // In the order it happened.
    const order = events(sent)
      .map((event) => event.t)
      .filter((t) => t.startsWith("game_"))
    expect(order).toEqual([
      "game_start",
      "game_move",
      "game_launch",
      "game_control",
      "game_end",
      "game_exit",
    ])
  })

  test("leaving a game that drew the stones is not an error", async ({ page }) => {
    await asVisitor(page)
    const sent = await everyBatch(page)
    await page.goto(`${PATH}?play&gems=1`)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: GAME_STARTS_MS })
    await expect(page.locator(".game__gems")).toHaveCount(1)
    await page.mouse.move(200, 200)
    await page.keyboard.press("Escape")
    await expect(page.locator(".game")).toHaveCount(0)
    await expect.poll(() => fieldsOf(sent, "game_exit"), { timeout: 5_000 }).toHaveLength(1)
    // The context is let go on leaving; its event comes a moment after.
    await page.waitForTimeout(1_000)
    expect(fieldsOf(sent, "error")).toEqual([])
  })

  test("a context lost during play is one error", async ({ page }) => {
    await asVisitor(page)
    const sent = await everyBatch(page)
    await page.goto(`${PATH}?play&gems=1`)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: GAME_STARTS_MS })
    await expect(page.locator(".game__gems")).toHaveCount(1)
    await page.mouse.move(200, 200)
    await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>(".game__gems")
      canvas?.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext()
    })
    await expect.poll(() => fieldsOf(sent, "error"), { timeout: 5_000 }).toHaveLength(1)
    expect(fieldsOf(sent, "error")).toEqual([{ kind: "webgl-lost" }])
    await page.keyboard.press("Escape")
    await expect(page.locator(".game")).toHaveCount(0)
    await page.waitForTimeout(500)
    expect(fieldsOf(sent, "error")).toHaveLength(1)
  })

  test("the menu, and a setting changed in it", async ({ page }) => {
    await asVisitor(page)
    const sent = await everyBatch(page)
    await page.goto(`${PATH}?play`)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: GAME_STARTS_MS })
    const burger = page.getByRole("button", { name: "Game menu" })
    await burger.click()
    await page.getByRole("button", { name: "settings" }).click()
    await page.locator(".game__menu .ui-blob__strip > button", { hasText: "shakes" }).click()
    await page.getByRole("button", { name: "leave" }).click()
    await expect(page.locator(".game")).toHaveCount(0)
    await expect.poll(() => fieldsOf(sent, "game_exit"), { timeout: 5_000 }).toHaveLength(1)
    expect(fieldsOf(sent, "menu")).toEqual([
      { where: "game", action: "open" },
      { where: "game", action: "close" },
    ])
    expect(fieldsOf(sent, "setting")).toEqual([{ name: "shake", value: "off", where: "game" }])
    expect(fieldsOf(sent, "game_end")[0]).toMatchObject({ outcome: "left", menus: 1 })
    expect(fieldsOf(sent, "game_exit")).toEqual([{ game: 1, via: "menu", after: "play" }])
  })

  test("the page hidden during play: the end goes out with the last batch", async ({ page }) => {
    await asVisitor(page)
    const sent = await everyBatch(page)
    await page.goto(`${PATH}?play`)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: GAME_STARTS_MS })
    await page.keyboard.press("Space")
    await hide(page)
    await expect.poll(() => fieldsOf(sent, "leave"), { timeout: 5_000 }).toHaveLength(1)
    const last = sent.find((batch) => batch.events.some((event) => event.t === "leave"))
    const types = last?.events.map((event) => event.t) ?? []
    expect(types).toContain("game_end")
    expect(types.indexOf("game_end")).toBeLessThan(types.indexOf("leave"))
    expect(fieldsOf(sent, "game_end")).toEqual([
      expect.objectContaining({ game: 1, outcome: "hidden", control: "keys" }),
    ])
    // Once a game: hidden again, it is not said again.
    await hide(page)
    await page.waitForTimeout(300)
    expect(fieldsOf(sent, "game_end")).toHaveLength(1)
  })

  test("a bot plays to the end: the end, the time saved, another game", async ({ page }) => {
    await asVisitor(page)
    const sent = await everyBatch(page)
    // The page's clock runs ahead of the server's, which refuses a time longer than the wall clock
    // saw (`judge`): the save is answered as the server would take it. The real server's side of a
    // save is the real game's test in cover-game.spec.ts.
    await page.route("**/api/board", (route) => {
      if (route.request().method() !== "POST") return route.continue()
      const { name, ms } = route.request().postDataJSON() as { name: string; ms: number }
      return route.fulfill({
        status: 201,
        json: { entries: [{ name, ms, at: "2026-12-19 10:00:00" }], rank: 0 },
      })
    })
    await handOverClock(page)
    await page.goto(`${PATH}?play=bot`)
    // A person is here: batches may go before the page is left.
    await page.mouse.move(200, 200)
    const card = page.locator(".game__card")
    await playToTheEnd(page)
    await expect(card).toBeVisible()
    await page.locator(".game__input").fill("Grace Hopper")
    await page.locator(".game__name-save").click()
    await expect(page.locator(".game__entry.is-mine")).toContainText("Grace Hopper")
    await page.locator(".game__again").click()
    await expect(card).toHaveCount(0)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: GAME_STARTS_MS })
    await expect.poll(() => fieldsOf(sent, "game_start"), { timeout: 5_000 }).toHaveLength(2)

    const [end] = fieldsOf(sent, "game_end")
    expect(end).toMatchObject({ game: 1, outcome: "won", switches: 0 })
    // Won: every brick on the board was broken.
    expect(end?.bricks).toBe(fieldsOf(sent, "game_start")[0]?.bricks)
    expect(end?.broken).toBe(end?.bricks)
    expect(end?.freed).toBeGreaterThan(0)
    expect(end?.playMs).toBeGreaterThan(0)
    expect(end?.scoreMs).toBeGreaterThanOrEqual(0)
    // Whole seconds, in milliseconds: never equal to the time on the board (ADR 0022, 20 Dec).
    expect(Number(end?.playMs) % 1000).toBe(0)
    expect(Number(end?.scoreMs) % 1000).toBe(0)
    expect(typeof end?.lost).toBe("number")
    expect(fieldsOf(sent, "game_ball_lost")).toHaveLength(Math.min(12, Number(end?.lost)))
    expect(["under30", "30to50", "over50"]).toContain(end?.fps)
    expect(["gems", "css"]).toContain(end?.render)
    // The bot is not a player: no control is said for it.
    expect(end?.control).toBeUndefined()
    expect(fieldsOf(sent, "game_move")).toEqual([])
    const [save] = fieldsOf(sent, "game_save")
    expect(save).toMatchObject({ game: 1, result: "saved", initial: false })
    expect(save?.place).toBeGreaterThanOrEqual(1)
    expect(fieldsOf(sent, "game_start")[1]).toMatchObject({ game: 2, from: "again" })
    const order = events(sent).map((event) => event.t)
    expect(order.indexOf("game_end")).toBeLessThan(order.indexOf("game_save"))
    // Nothing typed is ever reported.
    expect(JSON.stringify(sent)).not.toContain("Grace")
  })

  test("a time saved under its first letter: the save says so, and nothing of the name", async ({
    page,
  }) => {
    await asVisitor(page)
    const sent = await everyBatch(page)
    await page.route("**/api/board", (route) => {
      if (route.request().method() !== "POST") return route.continue()
      const { name, ms } = route.request().postDataJSON() as { name: string; ms: number }
      return route.fulfill({
        status: 201,
        json: { entries: [{ name, ms, at: "2026-12-20 10:00:00" }], rank: 0 },
      })
    })
    await handOverClock(page)
    await page.goto(`${PATH}?play=bot`)
    await page.mouse.move(200, 200)
    const card = page.locator(".game__card")
    await playToTheEnd(page)
    await expect(card).toBeVisible()
    await page.locator(".game__input").fill("Marta")
    await page.getByRole("checkbox", { name: "Show only my first letter" }).check()
    await page.locator(".game__name-save").click()
    await expect(page.locator(".game__entry.is-mine")).toContainText("M\u2022\u2022\u2022")
    // Leaving sends what is left.
    await page.locator(".game__again").click()
    await expect(card).toHaveCount(0)
    await expect.poll(() => fieldsOf(sent, "game_save"), { timeout: 5_000 }).toHaveLength(1)
    expect(fieldsOf(sent, "game_save")[0]).toMatchObject({
      game: 1,
      result: "saved",
      initial: true,
    })
    const [end] = fieldsOf(sent, "game_end")
    expect(Number(end?.playMs) % 1000).toBe(0)
    expect(Number(end?.scoreMs) % 1000).toBe(0)
    expect(JSON.stringify(sent)).not.toContain("Marta")
    expect(JSON.stringify(sent)).not.toContain("\u2022")
  })

  test("a time saved, removed and saved again: each says its own, and no skip after", async ({
    page,
  }) => {
    await asVisitor(page)
    const sent = await everyBatch(page)
    await page.route("**/api/board", (route) => {
      const method = route.request().method()
      if (method === "DELETE") return route.fulfill({ status: 200, json: { entries: [] } })
      if (method !== "POST") return route.continue()
      const { name, ms } = route.request().postDataJSON() as { name: string; ms: number }
      return route.fulfill({
        status: 201,
        json: { entries: [{ name, ms, at: "2026-12-20 10:00:00" }], rank: 0 },
      })
    })
    await handOverClock(page)
    await page.goto(`${PATH}?play=bot`)
    await page.mouse.move(200, 200)
    const card = page.locator(".game__card")
    await playToTheEnd(page)
    await expect(card).toBeVisible()
    await page.locator(".game__input").fill("Marta")
    await page.locator(".game__name-save").click()
    await page.getByRole("button", { name: "Remove" }).click()
    await expect(page.locator(".game__input")).toBeFocused()
    await page.getByRole("checkbox", { name: "Show only my first letter" }).check()
    await page.locator(".game__name-save").click()
    await expect(page.locator(".game__status-text")).toHaveText("Saved to the board.")
    await page.locator(".game__again").click()
    await expect(card).toHaveCount(0)
    await expect.poll(() => fieldsOf(sent, "game_save"), { timeout: 5_000 }).toHaveLength(3)
    expect(fieldsOf(sent, "game_save")).toEqual([
      { game: 1, result: "saved", place: 1, initial: false },
      { game: 1, result: "removed", place: 0, initial: false },
      { game: 1, result: "saved", place: 1, initial: true },
    ])
    expect(JSON.stringify(sent)).not.toContain("Marta")
  })

  test("a time not saved: the skip says whether the box was ticked", async ({ page }) => {
    await asVisitor(page)
    const sent = await everyBatch(page)
    await handOverClock(page)
    await page.goto(`${PATH}?play=bot`)
    await page.mouse.move(200, 200)
    const card = page.locator(".game__card")
    await playToTheEnd(page)
    await expect(card).toBeVisible()
    await page.getByRole("checkbox", { name: "Show only my first letter" }).check()
    await page.locator(".game__again").click()
    await expect(card).toHaveCount(0)
    await expect.poll(() => fieldsOf(sent, "game_save"), { timeout: 5_000 }).toHaveLength(1)
    expect(fieldsOf(sent, "game_save")[0]).toEqual({
      game: 1,
      result: "skipped",
      place: 0,
      initial: true,
    })
  })
})

test.describe("a tap in a browser whose click has no pointer type (WebKit)", () => {
  test.use({
    contextOptions: { reducedMotion: "no-preference" },
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  })

  const split = (page: Page) => page.locator(".cover__cv [data-split]")
  const fieldsOf = (sent: Sent[], type: string) =>
    sent.flatMap((batch) => batch.events.filter((event) => event.t === type).map((e) => e.f))

  test("a tap on nothing and a tap on the pair are a touch", async ({ page }) => {
    await asVisitor(page)
    await page.addInitScript(() => {
      // As WebKit: a click is not told its pointer's type.
      const own = Object.getOwnPropertyDescriptor(PointerEvent.prototype, "pointerType")
      Object.defineProperty(PointerEvent.prototype, "pointerType", {
        configurable: true,
        get() {
          return this.type === "click" ? undefined : own?.get?.call(this)
        },
      })
    })
    const sent = batches(page)
    await page.goto(PATH)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    const title = page.locator(".cover__title")
    const at = await title.boundingBox()
    if (!at) throw new Error("the title has no box")
    await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2)
    await expect
      .poll(() => fieldsOf(sent, "dead_click"), { timeout: 5_000 })
      .toEqual([{ target: "title", pointer: "touch" }])

    const whole = page.locator(".cover__cv .ui-split__whole")
    const box = await whole.boundingBox()
    if (!box) throw new Error("the pill has no box")
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
    const fun = page.locator(".cover__cv .ui-split__parts .ui-pill").first()
    const choice = page.waitForRequest(
      (request) =>
        new URL(request.url()).pathname === API && /pill_choice/.test(request.postData() ?? "")
    )
    await fun.tap()
    await choice
    expect(fieldsOf(sent, "pill_press")[0]).toMatchObject({ pointer: "touch" })
    expect(fieldsOf(sent, "pill_choice")).toEqual([
      expect.objectContaining({ choice: "fun", pointer: "touch" }),
    ])
  })
})

test.describe("a tap on iOS, whose click says mouse (#442)", () => {
  test.use({
    contextOptions: { reducedMotion: "no-preference" },
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  })

  const split = (page: Page) => page.locator(".cover__cv [data-split]")
  const fieldsOf = (sent: Sent[], type: string) =>
    sent.flatMap((batch) => batch.events.filter((event) => event.t === type).map((e) => e.f))

  test("a tap on nothing and a tap on the pair are a touch, not the click's mouse", async ({
    page,
  }) => {
    await asVisitor(page)
    await page.addInitScript(() => {
      // As iOS: the `pointerdown` of a tap says touch, the click it makes says mouse.
      const own = Object.getOwnPropertyDescriptor(PointerEvent.prototype, "pointerType")
      Object.defineProperty(PointerEvent.prototype, "pointerType", {
        configurable: true,
        get() {
          return this.type === "click" ? "mouse" : own?.get?.call(this)
        },
      })
    })
    const sent = batches(page)
    await page.goto(PATH)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    const title = await page.locator(".cover__title").boundingBox()
    if (!title) throw new Error("the title has no box")
    await page.touchscreen.tap(title.x + title.width / 2, title.y + title.height / 2)
    await expect
      .poll(() => fieldsOf(sent, "dead_click"), { timeout: 5_000 })
      .toEqual([{ target: "title", pointer: "touch" }])

    const box = await page.locator(".cover__cv .ui-split__whole").boundingBox()
    if (!box) throw new Error("the pill has no box")
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
    const choice = page.waitForRequest(
      (request) =>
        new URL(request.url()).pathname === API && /pill_choice/.test(request.postData() ?? "")
    )
    await page.locator(".cover__cv .ui-split__parts .ui-pill").first().tap()
    await choice
    expect(fieldsOf(sent, "pill_press")[0]).toMatchObject({ pointer: "touch" })
    expect(fieldsOf(sent, "pill_choice")).toEqual([
      expect.objectContaining({ choice: "fun", pointer: "touch" }),
    ])
  })
})

test.describe("one opening, one choice; a game not yet drawn has not ended (#442)", () => {
  test.describe.configure({ timeout: 90_000 })
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  const split = (page: Page) => page.locator(".cover__cv [data-split]")
  const whole = (page: Page) => page.locator(".cover__cv .ui-split__whole")
  const fun = (page: Page) => page.locator(".cover__cv .ui-split__parts .ui-pill:not(.is-quiet)")

  async function openPair(page: Page) {
    await asVisitor(page)
    const sent = await everyBatch(page)
    await page.goto(PATH)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await whole(page).click({ delay: 50 })
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    return sent
  }

  test("a second press on the game while it loads is not a second choice", async ({ page }) => {
    // A slow phone: the game's code takes a while to come.
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(/\/_astro\/game\.[^/]*\.js$/, async (route) => {
      await held
      await route.continue()
    })
    const sent = await openPair(page)
    await fun(page).click()
    await page.waitForTimeout(300)
    // Nothing on screen says the press was taken, and the pill is still there to be pressed.
    await expect(page.locator(".game")).toHaveCount(0)
    await expect(fun(page)).toBeVisible()
    await fun(page).click()
    release()
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: GAME_STARTS_MS })
    await expect.poll(() => fieldsOf(sent, "game_start"), { timeout: 5_000 }).toHaveLength(1)
    expect(fieldsOf(sent, "pill_choice")).toEqual([
      expect.objectContaining({ choice: "fun", pointer: "mouse", n: 1 }),
    ])
  })

  test("a page hidden before the game's first frame reports no end, and a start once shown", async ({
    page,
  }) => {
    const sent = await openPair(page)
    // A hidden page draws no frames: from here, frames wait until the page is shown.
    await page.evaluate(() => {
      const waiting: FrameRequestCallback[] = []
      const own = window.requestAnimationFrame.bind(window)
      Object.assign(window, { framesWaiting: waiting, ownFrame: own })
      window.requestAnimationFrame = (callback) => {
        waiting.push(callback)
        return waiting.length
      }
    })
    await fun(page).click()
    await expect(page.locator(".game")).toHaveCount(1, { timeout: 10_000 })
    await hide(page)
    await expect.poll(() => fieldsOf(sent, "leave"), { timeout: 5_000 }).toHaveLength(1)
    expect(fieldsOf(sent, "game_start")).toEqual([])
    expect(fieldsOf(sent, "game_end")).toEqual([])

    // Shown again: the first frame comes, and with it the start.
    await page.evaluate(() => {
      for (const [name, value] of [
        ["visibilityState", "visible"],
        ["hidden", false],
      ] as const) {
        Object.defineProperty(document, name, { get: () => value, configurable: true })
      }
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true }))
      const view = window as never as {
        framesWaiting: FrameRequestCallback[]
        ownFrame: typeof requestAnimationFrame
      }
      window.requestAnimationFrame = view.ownFrame
      for (const callback of view.framesWaiting.splice(0)) view.ownFrame(callback)
    })
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: GAME_STARTS_MS })
    await expect.poll(() => fieldsOf(sent, "game_start"), { timeout: 5_000 }).toHaveLength(1)
    // Hidden now, under a game on screen: that end is said.
    await hide(page)
    await expect
      .poll(() => fieldsOf(sent, "game_end"), { timeout: 5_000 })
      .toEqual([expect.objectContaining({ game: 1, outcome: "hidden" })])
  })

  test("a choice made while the pair still tears says how long after the press", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await asVisitor(page)
    const sent = await everyBatch(page)
    await page.goto(PATH)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await whole(page).click({ delay: 50 })
    // The pair takes presses before it has landed. A tap in that moment, as on a phone: the press
    // and its click are sent at the first frame the pair is pressable and still tearing.
    const tore = await page.evaluate(
      () =>
        new Promise<boolean>((resolve) => {
          const root = document.querySelector<HTMLElement>(".cover__cv [data-split]")
          const parts = root?.querySelector<HTMLElement>(".ui-split__parts")
          const pill = parts?.querySelector<HTMLElement>(".ui-pill:not(.is-quiet)")
          const frame = (): void => {
            if (!root || !parts || !pill) return resolve(false)
            if (root.dataset.state === "split") return resolve(false)
            if (root.dataset.state === "splitting" && !parts.inert) {
              pill.dispatchEvent(
                new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" })
              )
              pill.dispatchEvent(
                new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 })
              )
              return resolve(true)
            }
            requestAnimationFrame(frame)
          }
          requestAnimationFrame(frame)
        })
    )
    expect(tore).toBe(true)
    await expect.poll(() => fieldsOf(sent, "pill_choice"), { timeout: 5_000 }).toHaveLength(1)
    const [choice] = fieldsOf(sent, "pill_choice")
    expect(choice).toMatchObject({ choice: "fun", pointer: "touch", openMs: 0, n: 1 })
    // From the press that opened the pair: more than nothing, less than the tear takes.
    expect(choice?.pressMs).toBeGreaterThan(0)
    expect(choice?.pressMs).toBeLessThan(3_000)
    // The choice came before the pair landed.
    const order = events(sent)
      .map((event) => event.t)
      .filter((t) => t === "pill_choice" || t === "pill_split")
    expect(order[0]).toBe("pill_choice")
  })
})

test.describe("leaving more than once (#442)", () => {
  test("the time in view adds up across leaves, so the last leave is the visit's end", async ({
    page,
  }) => {
    await asVisitor(page)
    const sent = await everyBatch(page)
    await page.goto(PATH)
    await page.mouse.move(200, 200)
    await page.waitForTimeout(400)
    await hide(page)
    await expect.poll(() => fieldsOf(sent, "leave"), { timeout: 5_000 }).toHaveLength(1)
    // Away for a while: that time is not in view.
    await page.waitForTimeout(1_200)
    await page.evaluate(() => {
      for (const [name, value] of [
        ["visibilityState", "visible"],
        ["hidden", false],
      ] as const) {
        Object.defineProperty(document, name, { get: () => value, configurable: true })
      }
      document.dispatchEvent(new Event("visibilitychange", { bubbles: true }))
    })
    await page.waitForTimeout(400)
    await hide(page)
    await expect.poll(() => fieldsOf(sent, "leave"), { timeout: 5_000 }).toHaveLength(2)
    const [first, last] = events(sent, "leave")
    const firstMs = Number(first?.f.activeMs)
    const lastMs = Number(last?.f.activeMs)
    // Cumulative: the second counts the first's time and its own, not the time away.
    expect(lastMs).toBeGreaterThan(firstMs + 300)
    expect(Number(last?.at)).toBeGreaterThan(Number(first?.at) + 1_200)
    expect(lastMs).toBeLessThan(Number(last?.at) - 1_000)
    expect(last?.f.acted).toBe(true)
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
    await page.route("**/_/feedback/", (route) =>
      route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
    )
    await page.goto("/_/feedback/")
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
    // A mouse resting on the pair holds it open: move it off.
    await page.mouse.move(5, 5)
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
    // The pair stands 12 s at rest, then merges back (params.ts, `mergeAfter`; 3.5 s until 22 Dec).
    await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 20_000 })
    await expect.poll(() => fieldsOf(sent, "pill_merge"), { timeout: 5_000 }).toHaveLength(1)
    const [merge] = fieldsOf(sent, "pill_merge")
    expect(merge?.via).toBe("idle")
    expect(merge?.openMs).toBeGreaterThan(11_000)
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
    // The press, from the pointerdown to the letting go (a hold of about 900 ms).
    expect(strain?.heldMs).toBeGreaterThan(800)
    expect(strain?.heldMs).toBeLessThan(1_300)
    expect(Number.isInteger(strain?.heldMs)).toBe(true)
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
