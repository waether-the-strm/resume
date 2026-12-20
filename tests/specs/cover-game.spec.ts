import { expect, test, type Page } from "@playwright/test"
import { handOverClock, playToTheEnd } from "../bot-clock.ts"

// The game behind "Boring, gimme some fun!" (#317), the MVP, on the cover of a local build; production ships it too
// (seo.spec.ts checks its markup). The play itself is unit-tested (scripts/game/sim.test.ts); these check the
// page: what starts it, what it hides and gives back, the end and the board.

const PATH = "/cover/"

const split = (page: Page) => page.locator("[data-split]")
const whole = (page: Page) => page.locator(".ui-split__whole")
const fun = (page: Page) => page.locator(".ui-split__parts .ui-pill:not(.is-quiet)")
const game = (page: Page) => page.locator(".game")

async function openPair(page: Page, path = PATH) {
  await page.goto(path)
  await expect(split(page)).toHaveAttribute("data-state", "whole")
  await whole(page).click({ delay: 50 })
  await expect(split(page)).toHaveAttribute("data-state", "split")
}

test.describe("with reduced motion", () => {
  test("the filled pill stays the link to /play/", async ({ page }) => {
    await openPair(page)
    await fun(page).click()
    await expect(page).toHaveURL(/\/play\/$/)
  })
})

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test("a game that does not load leaves the pill a link: the press goes to /play/", async ({
    page,
  }) => {
    await page.route(/\/_astro\/game\.[^/]*\.js$/, (route) => route.abort())
    await openPair(page)
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    await fun(page).click()
    await expect(page).toHaveURL(/\/play\/$/)
  })

  test("a key let go elsewhere is let go; a second game after Escape starts clean", async ({
    page,
  }) => {
    await openPair(page)
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    await fun(page).click()
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 5000 })
    const paddle = page.locator(".game__paddle")
    const at = () => paddle.evaluate((p) => Number.parseFloat((p as HTMLElement).style.translate))
    // Held, then the window loses the keyboard: the key is let go there, and the paddle stops.
    await page.keyboard.down("ArrowLeft")
    await page.evaluate(() => window.dispatchEvent(new Event("blur")))
    // The drawn paddle eases into place by fractions of a pixel; a held key would carry it
    // hundreds of pixels in this time.
    await page.waitForTimeout(150)
    const stopped = await at()
    await page.waitForTimeout(300)
    expect(Math.abs((await at()) - stopped)).toBeLessThan(1)
    await page.keyboard.up("ArrowLeft")
    // Escape, then a second game from the same pill.
    await page.keyboard.press("Escape")
    await expect(game(page)).toHaveCount(0)
    if ((await split(page).getAttribute("data-state")) !== "split") {
      await whole(page).click({ delay: 50 })
    }
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    await fun(page).click()
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 5000 })
    await expect(page.locator(".game__hint")).toBeVisible()
    await expect(page.locator(".game__clock")).toHaveText(/^0\.0/)
  })

  test("the cursor stays while the mouse steers, and goes only while the keys do", async ({
    page,
  }) => {
    await openPair(page)
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    await fun(page).click()
    const stage = page.locator(".game.is-playing")
    await expect(stage).toBeVisible({ timeout: 5000 })
    await page.mouse.move(300, 300)
    await page.mouse.move(340, 300)
    await expect(stage).toHaveCSS("cursor", "default")
    await page.keyboard.press("ArrowLeft")
    await expect(stage).toHaveCSS("cursor", "none")
    await page.mouse.move(380, 300)
    await expect(stage).toHaveCSS("cursor", "default")
  })

  test("the cover carries none of the game until the press", async ({ page }) => {
    await page.goto(PATH)
    await expect(page.locator("script[data-game-words]")).toHaveCount(1)
    await expect(page.locator("style[data-game]")).toHaveCount(0)
    await expect(game(page)).toHaveCount(0)
  })

  test("a press turns every word into a brick, the pill into the paddle; Escape gives the cover back", async ({
    page,
  }) => {
    await openPair(page)
    // Wait until the pair can be pressed: the split's motion lands first.
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    const words = await page
      .locator(".cover__title, .cover__line, .cover__when")
      .evaluateAll((elements) =>
        elements
          .map((e) =>
            [...e.querySelectorAll("*"), e]
              .filter((n) => !n.closest("[hidden]"))
              .flatMap((n) =>
                [...n.childNodes]
                  .filter((c) => c.nodeType === Node.TEXT_NODE)
                  .flatMap((c) => c.textContent?.match(/\S+/g) ?? [])
              )
          )
          .flat()
      )
    await fun(page).click()
    await expect(page).toHaveURL(new RegExp(`${PATH}$`))
    await expect(game(page)).toBeVisible()
    await expect(page.locator(".game__brick")).toHaveCount(words.length)
    await expect(page.locator(".cover__words")).toHaveCSS("visibility", "hidden")
    // The flood sets the words and the pill lands: then the ball can be launched.
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 5000 })
    await expect(page.locator(".game__brick.is-set")).toHaveCount(words.length)
    await expect(page.locator(".game__paddle")).toHaveText("Boring, gimme some fun!")
    await expect(page.locator(".game__hint")).toBeVisible()
    await page.keyboard.press("Space")
    await expect(page.locator(".game__hint")).toBeHidden()
    await expect(page.locator(".game__clock")).not.toHaveText(/^0\.0/)
    await page.keyboard.press("Escape")
    await expect(game(page)).toHaveCount(0)
    await expect(page.locator(".cover__words")).toHaveCSS("visibility", "visible")
    await expect(page.locator("html")).not.toHaveClass(/is-gaming/)
  })

  test("the menu in the corner: the burger opens it and pauses the play, it shows the board and the settings, Escape folds it first", async ({
    page,
  }) => {
    await openPair(page)
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    await fun(page).click()
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 5000 })
    const menu = page.locator(".game__menu .ui-blob")
    const burger = page.getByRole("button", { name: "Game menu" })
    await expect(menu).toHaveClass(/is-compact/)
    await expect(burger).toHaveAttribute("aria-expanded", "false")
    const box = await burger.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
    await page.keyboard.press("Space")
    await expect(page.locator(".game__clock")).not.toHaveText(/^0\.0/)

    // Open: the play stops, the board shows first.
    await burger.click()
    await expect(burger).toHaveAttribute("aria-expanded", "true")
    await expect(page.locator(".game.is-paused")).toBeVisible()
    await expect(menu).toHaveClass(/is-board/)
    await expect(page.locator(".game__menu .game__board")).toBeVisible()
    const paused = await page.locator(".game__clock").textContent()
    await page.waitForTimeout(400)
    await expect(page.locator(".game__clock")).toHaveText(paused ?? "")

    // The settings: sound and shakes are kept where the rest of the site keeps them.
    await page.getByRole("button", { name: "settings" }).click()
    await expect(menu).toHaveClass(/is-settings/)
    const sound = page.locator(".game__menu .ui-blob__strip > button").first()
    const before = await page.evaluate(() => localStorage.getItem("strm-sound"))
    await sound.click()
    expect(await page.evaluate(() => localStorage.getItem("strm-sound"))).not.toBe(before)
    await page.locator(".game__menu .ui-blob__strip > button", { hasText: "shakes" }).click()
    expect(await page.evaluate(() => localStorage.getItem("strm-play-shakes"))).toBe("0")

    // Escape folds the menu and the play goes on (a smoke check: the clock moves again); a second
    // Escape leaves.
    await page.keyboard.press("Escape")
    await expect(burger).toHaveAttribute("aria-expanded", "false")
    await expect(game(page)).toBeVisible()
    await expect(page.locator(".game.is-paused")).toHaveCount(0)
    await expect(page.locator(".game__clock")).not.toHaveText(paused ?? "")
    await page.keyboard.press("Escape")
    await expect(game(page)).toHaveCount(0)
  })

  test("the menu by keyboard: Space and Enter open it without launching, Tab goes into it, folding keeps the focus", async ({
    page,
  }) => {
    await openPair(page)
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    await fun(page).click()
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 5000 })
    const burger = page.getByRole("button", { name: "Game menu" })
    await burger.focus()
    await page.keyboard.press("Space")
    await expect(burger).toHaveAttribute("aria-expanded", "true")
    // Nothing launched: the hint is still there and the clock has not started.
    await expect(page.locator(".game__hint")).toBeVisible()
    await expect(page.locator(".game__clock")).toHaveText(/^0\.0/)
    // The items follow the burger in the order of focus.
    await page.keyboard.press("Tab")
    await expect(page.getByRole("button", { name: "fastest" })).toBeFocused()
    // Escape on an item folds the menu and gives the focus back to the burger.
    await page.keyboard.press("Escape")
    await expect(burger).toHaveAttribute("aria-expanded", "false")
    await expect(burger).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(burger).toHaveAttribute("aria-expanded", "true")
    // Folded by the burger itself, the focus stays on it.
    await page.keyboard.press("Enter")
    await expect(burger).toHaveAttribute("aria-expanded", "false")
    await expect(burger).toBeFocused()
    await expect(page.locator(".game__hint")).toBeVisible()
  })

  test("a press outside the open menu folds it and launches nothing", async ({ page }) => {
    await openPair(page)
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    await fun(page).click()
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 5000 })
    const burger = page.getByRole("button", { name: "Game menu" })
    await burger.click()
    await expect(burger).toHaveAttribute("aria-expanded", "true")
    await page.mouse.click(40, 600)
    await expect(burger).toHaveAttribute("aria-expanded", "false")
    await expect(page.locator(".game__hint")).toBeVisible()
  })

  test("the menu's leave gives the cover back", async ({ page }) => {
    await openPair(page)
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    await fun(page).click()
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 5000 })
    await page.getByRole("button", { name: "Game menu" }).click()
    await page.getByRole("button", { name: "leave" }).click()
    await expect(game(page)).toHaveCount(0)
    await expect(page.locator(".cover__words")).toHaveCSS("visibility", "visible")
  })

  test("a bot plays to the end; the time goes on the shared board, and Again plays again", async ({
    page,
    browser,
  }) => {
    test.setTimeout(180_000)
    await page.goto(`${PATH}?play=bot`)
    const card = page.locator(".game__card")
    await expect(card).toBeVisible({ timeout: 150_000 })
    await expect(page.locator(".game__won")).toHaveText("Every letter is free")
    await expect(page.locator(".game__card .game__note")).toHaveText(
      "Everyone who played on a screen like yours: the ten fastest."
    )
    const time = (await page.locator(".game__result-time").innerText()).trim()
    expect(time).toMatch(/^\d+\.\d s$/)
    await expect(page.locator(".game__input")).toBeFocused()
    await page.locator(".game__input").fill("  Ada   Lovelace ")
    await page.locator(".game__save").click()
    const mine = page.locator(".game__entry.is-mine")
    await expect(mine).toContainText("Ada Lovelace")
    await expect(mine).toContainText(time)
    await expect(page.locator(".game__again")).toBeFocused()
    // Kept on the shared board, not in this browser: another visitor sees it.
    await expect(page.locator(".game__board-title")).toHaveText("Fastest on wide screens")
    const stored = await page.evaluate(() => localStorage.getItem("strm-play-board-wide"))
    expect(stored).toBeNull()
    const other = await browser.newPage()
    const board = await (
      await other.request.get(new URL("/api/board?screen=wide", page.url()).href)
    ).json()
    expect(board.entries.map((e: { name: string }) => e.name)).toContain("Ada Lovelace")
    await other.close()
    await page.locator(".game__again").click()
    await expect(card).toHaveCount(0)
    await expect(page.locator(".game__brick").first()).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(game(page)).toHaveCount(0)
  })

  test("the shake moves the stage, never the bricks' own boxes", async ({ page }) => {
    test.setTimeout(90_000)
    await page.goto(`${PATH}?play=bot`)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 10_000 })
    const boxes = () =>
      page
        .locator(".game__brick")
        .evaluateAll((bricks) =>
          bricks.map((b) => [(b as HTMLElement).style.translate, (b as HTMLElement).style.width])
        )
    const before = await boxes()
    // A break shakes the world the bricks sit in.
    await expect
      .poll(
        () => page.locator(".game__world").evaluate((w) => (w as HTMLElement).style.transform),
        { timeout: 60_000, intervals: [10] }
      )
      .toMatch(/^translate\(/)
    // Broken bricks leave; every brick still there stands where it stood.
    const stood = new Set(before.map((b) => b.join("|")))
    const after = await boxes()
    expect(after.length).toBeGreaterThan(0)
    for (const b of after) expect(stood.has(b.join("|"))).toBe(true)
  })
})

// The gem look (gems.ts), a prototype: forced on with `?gems=1`, since CI's GPU is software and
// would keep the CSS blocks. The stones are a layer, never the content.
test.describe("the gems", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test("they draw over the board, give it back when the context is lost, and go on leaving", async ({
    page,
  }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    await page.goto(`${PATH}?play&gems=1`)
    const stage = game(page)
    await expect(stage).toHaveClass(/\bhas-gems\b/, { timeout: 10_000 })
    await expect(stage).toHaveClass(/\bhas-gem-text\b/, { timeout: 10_000 })
    // The canvas is the view, times the pixel ratio (up to 2).
    const size = await page.locator(".game__gems").evaluate((c) => {
      const canvas = c as HTMLCanvasElement
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      return {
        w: canvas.width,
        h: canvas.height,
        ww: Math.round(canvas.clientWidth * dpr),
        hh: Math.round(canvas.clientHeight * dpr),
      }
    })
    expect(size.w).toBe(size.ww)
    expect(size.h).toBe(size.hh)
    // A resize during the play draws the board whole between bars, without an error, and waits
    // on the notice (ADR 0025).
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 10_000 })
    await page.setViewportSize({ width: 700, height: 700 })
    await page.setViewportSize({ width: 1100, height: 720 })
    await expect(page.locator(".game__resized")).toBeVisible()
    // The context is lost: the board falls back to the CSS blocks and the DOM's words.
    await page.locator(".game__gems").evaluate((c) => {
      const gl = (c as HTMLCanvasElement).getContext("webgl2")
      gl?.getExtension("WEBGL_lose_context")?.loseContext()
    })
    await expect(stage).not.toHaveClass(/\bhas-gems\b/)
    await expect(stage).not.toHaveClass(/\bhas-gem-text\b/)
    await expect(page.locator(".game__gems")).toHaveCount(0)
    await expect(page.locator(".game__brick.is-set").first()).not.toHaveCSS(
      "color",
      "rgba(0, 0, 0, 0)"
    )
    // The paddle is the pill again, with its words.
    await expect(page.locator(".game__paddle-label")).not.toHaveCSS("opacity", "0")
    await expect
      .poll(() => page.locator(".game__paddle").evaluate((p) => p.getBoundingClientRect().height))
      .toBeGreaterThan(30)
    // Escape plays on first, then leaves.
    await page.keyboard.press("Escape")
    await expect(page.locator(".game__resized")).toBeHidden()
    await page.keyboard.press("Escape")
    await expect(stage).toHaveCount(0)
    expect(errors).toEqual([])
  })
})

// Sound: counted on a stand-in for the browser's audio, so a test can tell whether anything
// would have played. The preference is the reader's (`strm-sound`).
const fakeAudio = () => {
  const w = window as unknown as { sounds: number; AudioContext: unknown }
  w.sounds = 0
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
  })
  const node = () => ({
    connect: (next: unknown) => next,
    gain: param(),
    frequency: param(),
    Q: param(),
    start() {},
    stop() {},
    type: "",
    buffer: null,
    loop: false,
  })
  w.AudioContext = class {
    state = "running"
    currentTime = 0
    sampleRate = 8000
    destination = {}
    createOscillator() {
      w.sounds += 1
      return node()
    }
    createBufferSource() {
      w.sounds += 1
      return node()
    }
    createGain = node
    createBiquadFilter = node
    createBuffer = () => ({ getChannelData: () => new Float32Array(8) })
    resume = async () => undefined
    close = async () => undefined
  }
}

test.describe("sound", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  for (const [label, stored, heard] of [
    ["on, the press is heard", null, true],
    ["off, nothing plays", "0", false],
  ] as const) {
    test(`with sound ${label}`, async ({ page }) => {
      await page.addInitScript(fakeAudio)
      if (stored !== null) {
        await page.addInitScript((v) => localStorage.setItem("strm-sound", v), stored)
      }
      await openPair(page)
      await expect(fun(page)).toHaveCSS("pointer-events", "auto")
      await fun(page).click()
      await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 5000 })
      await page.keyboard.press("Space")
      await page.waitForTimeout(300)
      const sounds = await page.evaluate(() => (window as unknown as { sounds: number }).sounds)
      if (heard) expect(sounds).toBeGreaterThan(0)
      else expect(sounds).toBe(0)
      await page.keyboard.press("Escape")
    })
  }
})

test.describe("the shared board, narrow screens", () => {
  test.use({
    contextOptions: { reducedMotion: "no-preference" },
    viewport: { width: 390, height: 844 },
  })

  test("a narrow board's time goes on the narrow board, not the wide one", async ({
    page,
    browser,
  }) => {
    test.setTimeout(180_000)
    await page.goto(`${PATH}?play=bot`)
    await expect(page.locator(".game__card")).toBeVisible({ timeout: 150_000 })
    await expect(page.locator(".game__board-title")).toHaveText("Fastest on narrow screens")
    await page.locator(".game__input").fill("Narrow Nell")
    await page.locator(".game__save").click()
    await expect(page.locator(".game__entry.is-mine")).toContainText("Narrow Nell")
    const other = await browser.newPage()
    const names = async (screen: string) =>
      (
        (await (
          await other.request.get(new URL(`/api/board?screen=${screen}`, page.url()).href)
        ).json()) as { entries: { name: string }[] }
      ).entries.map((e) => e.name)
    expect(await names("narrow")).toContain("Narrow Nell")
    expect(await names("wide")).not.toContain("Narrow Nell")
    await other.close()
  })
})

/** The board itself, read with its screen or saved to; not a run's start. */
const isBoard = (url: URL): boolean => url.pathname === "/api/board"

test.describe("the shared board, slow", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test("the end card works before the board arrives: a name saved at once stays on the page", async ({
    page,
  }) => {
    // Reading the board hangs for a while; starting a run and saving answer at once.
    await page.route(isBoard, async (route) => {
      if (route.request().method() === "GET") await new Promise((r) => setTimeout(r, 4_000))
      await route.continue()
    })
    await handOverClock(page)
    await page.goto(`${PATH}?play=bot`)
    await playToTheEnd(page)
    await expect(page.locator(".game__card")).toBeVisible()
    await expect(page.locator(".game__input")).toBeFocused()
    await page.locator(".game__input").fill("Quick")
    await page.keyboard.press("Enter")
    await expect(page.locator(".game__entry.is-mine")).toContainText("Quick")
    expect(new URL(page.url()).search).toBe("?play=bot")
    // The late board does not paint over the saved one.
    await page.waitForTimeout(4_500)
    await expect(page.locator(".game__entry.is-mine")).toContainText("Quick")
  })
})

test.describe("the shared board, unreachable", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test("the game still ends on a board: this browser's, and it says so", async ({ page }) => {
    await page.route("**/api/board**", (route) => route.abort())
    await handOverClock(page)
    await page.goto(`${PATH}?play=bot`)
    await playToTheEnd(page)
    await expect(page.locator(".game__card")).toBeVisible()
    await expect(page.locator(".game__card .game__note")).toHaveText(
      "The shared board could not be reached, so this one lives in this browser."
    )
    await page.locator(".game__input").fill("Offline")
    await page.locator(".game__save").click()
    await expect(page.locator(".game__entry.is-mine")).toContainText("Offline")
    const stored = await page.evaluate(() => localStorage.getItem("strm-play-board-wide"))
    expect(JSON.parse(stored ?? "[]")).toHaveLength(1)
  })

  test("a read that fails is that read alone: the save still goes to the shared board", async ({
    page,
  }) => {
    // The read fails; the save is answered as the server would take it, since a bot's time can
    // fall under the board's floor (MIN_MS) and be refused for that alone.
    await page.route(isBoard, (route) => {
      if (route.request().method() === "GET") return route.abort()
      const { run, name, ms, w, h } = route.request().postDataJSON() as {
        run?: string
        name: string
        ms: number
        w: number
        h: number
      }
      expect(run).toMatch(/^[a-z0-9]{16,40}$/)
      // The board's size goes with the time: it picks the board.
      const size = page.viewportSize()
      expect([w, h]).toEqual([size?.width, size?.height])
      return route.fulfill({
        status: 201,
        json: { entries: [{ name, ms, at: "2026-12-19 10:00:00" }], rank: 0 },
      })
    })
    await handOverClock(page)
    await page.goto(`${PATH}?play=bot`)
    await playToTheEnd(page)
    await expect(page.locator(".game__card")).toBeVisible()
    await expect(page.locator(".game__card .game__note")).toHaveText(
      "The shared board could not be reached, so this one lives in this browser."
    )
    await page.locator(".game__input").fill("Read Lost")
    const saved = page.waitForRequest(
      (r) => r.method() === "POST" && r.url().endsWith("/api/board")
    )
    await page.locator(".game__save").click()
    await saved
    await expect(page.locator(".game__entry.is-mine")).toContainText("Read Lost")
    await expect(page.locator(".game__card .game__note")).toHaveText(
      "Everyone who played on a screen like yours: the ten fastest."
    )
    expect(await page.evaluate(() => localStorage.getItem("strm-play-board-wide"))).toBeNull()
  })
})

// A window that changes shape during a game (ADR 0025): the board keeps its own, drawn whole
// between bars, and the play waits until the player starts over or plays on.
test.describe("a resized window", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  const clock = (page: Page) => page.locator(".game__clock").innerText()

  test("pauses the play, keeps the board's shape between bars, and plays on when asked", async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto(`${PATH}?play=bot`)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 10_000 })
    // The ball is in play: the clock runs.
    await expect.poll(() => clock(page), { timeout: 20_000 }).not.toMatch(/^0\.0/)
    await page.setViewportSize({ width: 900, height: 900 })
    const notice = page.locator(".game__resized")
    await expect(notice).toBeVisible()
    await expect(notice).toContainText("Window resized")
    await expect(page.locator(".game__resized-resume")).toBeFocused()
    await expect(game(page)).toHaveClass(/is-fitted/)
    await expect(page.locator(".game__bars")).toBeVisible()
    // The board keeps its size and shape, scaled to the new width, centred between two bars.
    const box = await game(page).boundingBox()
    expect(box?.width).toBeCloseTo(900, 0)
    expect(box?.height).toBeCloseTo((720 * 900) / 1280, 0)
    expect(box?.y).toBeCloseTo((900 - (720 * 900) / 1280) / 2, 0)
    // The play waits.
    const held = await clock(page)
    await page.waitForTimeout(800)
    expect(await clock(page)).toBe(held)
    await page.locator(".game__resized-resume").click()
    await expect(notice).toBeHidden()
    await expect(game(page)).toHaveClass(/is-fitted/)
    await expect.poll(() => clock(page), { timeout: 5_000 }).not.toBe(held)
    // Played on: a small nudge from the window the player accepted does not ask again.
    await page.setViewportSize({ width: 910, height: 900 })
    await page.waitForTimeout(300)
    await expect(notice).toBeHidden()
    // Asked again, then back to the board's own size: the bars and the notice go, and the
    // keyboard is on the game.
    await page.setViewportSize({ width: 600, height: 900 })
    await expect(notice).toBeVisible()
    // Modal: Tab stays on its two buttons, and the game behind is inert.
    await page.keyboard.press("Tab")
    await expect(page.locator(".game__resized-restart")).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(page.locator(".game__resized-resume")).toBeFocused()
    await expect(notice).toHaveAttribute("aria-modal", "true")
    expect(await game(page).evaluate((g) => (g as HTMLElement).inert)).toBe(true)
    await page.setViewportSize({ width: 1280, height: 720 })
    await expect(notice).toBeHidden()
    await expect(game(page)).not.toHaveClass(/is-fitted/)
    await expect(page.locator(".game__bars")).toBeHidden()
    await expect(game(page)).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(game(page)).toHaveCount(0)
    await expect(page.locator(".game__bars, .game__resized")).toHaveCount(0)
  })

  test("a small change is only fitted, the play goes on; a small step across 760 px asks", async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto(`${PATH}?play=bot`)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 10_000 })
    await expect.poll(() => clock(page), { timeout: 20_000 }).not.toMatch(/^0\.0/)
    // A browser's bar slides in: the board is fitted, nothing asks, the clock runs.
    await page.setViewportSize({ width: 1280, height: 660 })
    await expect(game(page)).toHaveClass(/is-fitted/)
    const before = await clock(page)
    await expect.poll(() => clock(page), { timeout: 5_000 }).not.toBe(before)
    await expect(page.locator(".game__resized")).toBeHidden()
    await page.keyboard.press("Escape")
    await expect(game(page)).toHaveCount(0)

    // From just wide of the line, a few pixels across it asks.
    await page.setViewportSize({ width: 780, height: 720 })
    await page.goto(`${PATH}?play=bot`)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 10_000 })
    await page.setViewportSize({ width: 750, height: 720 })
    await expect(page.locator(".game__resized")).toBeVisible()
  })

  test("Start over plays a new game that fills the new window; Escape plays on", async ({
    page,
  }) => {
    test.setTimeout(90_000)
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.goto(`${PATH}?play=bot`)
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 10_000 })
    await page.setViewportSize({ width: 1000, height: 800 })
    await expect(page.locator(".game__resized")).toBeVisible()
    // Escape answers the notice first: play on, the game stays.
    await page.keyboard.press("Escape")
    await expect(page.locator(".game__resized")).toBeHidden()
    await expect(game(page)).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator(".game__resized")).toBeVisible()
    await page.locator(".game__resized-restart").click()
    await expect(page.locator(".game__resized")).toBeHidden()
    await expect(game(page)).not.toHaveClass(/is-fitted/)
    const box = await game(page).boundingBox()
    expect([box?.width, box?.height]).toEqual([390, 844])
    await expect(page.locator(".game__brick").first()).toBeVisible()
  })
})

// The name on the board (#453, ADR 0022 amended 20 Dec): the card says what saving does, and a
// visitor may save under a first letter. The mask is made in the page: with the box ticked the
// full name never leaves the browser.
test.describe("the name on the board", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  const BULLETS = "•••"

  /** Plays a bot's game to the end card, answering a save as the server would take it, and keeps
   *  every body sent to the shared board. */
  async function toTheCard(page: Page): Promise<string[]> {
    const posted: string[] = []
    await page.route("**/api/board", (route) => {
      if (route.request().method() !== "POST") return route.continue()
      posted.push(route.request().postData() ?? "")
      const { name, ms } = route.request().postDataJSON() as { name: string; ms: number }
      return route.fulfill({
        status: 201,
        json: { entries: [{ name, ms, at: "2026-12-20 10:00:00" }], rank: 0 },
      })
    })
    await handOverClock(page)
    await page.goto(`${PATH}?play=bot`)
    await playToTheEnd(page)
    await expect(page.locator(".game__card")).toBeVisible()
    return posted
  }

  test("the card says what saving does, between the field and the button; the box is off, and the keyboard reaches it", async ({
    page,
  }) => {
    await toTheCard(page)
    const field = page.locator(".game__input")
    const note = page.locator(".game__name-note")
    await expect(note).toHaveText("Your name and time will be visible to everyone here.")
    // A reader hears the line as the field's description.
    await expect(field).toHaveAccessibleDescription(
      "Your name and time will be visible to everyone here."
    )
    const box = page.getByRole("checkbox", { name: "Show only my first letter" })
    await expect(box).toBeVisible()
    await expect(box).not.toBeChecked()
    // In this order in the form: the field, the line, the box, the button.
    const order = await page
      .locator(".game__form > *")
      .evaluateAll((nodes) => nodes.map((node) => node.className))
    expect(order).toEqual([
      "game__label",
      "game__input",
      "game__name-note",
      "game__initial",
      "ui-pill game__save",
    ])
    // The whole line is the target: at least 44 px tall. Its own height, not its box on screen:
    // the card is still scaling in (from 0.96) while this is read.
    const target = await page
      .locator(".game__initial")
      .evaluate((node) => (node as HTMLElement).offsetHeight)
    expect(target).toBeGreaterThanOrEqual(44)
    // Tab from the field reaches the box, Space ticks it, Tab goes on to the button.
    await expect(field).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(box).toBeFocused()
    await page.keyboard.press("Space")
    await expect(box).toBeChecked()
    await page.keyboard.press("Tab")
    await expect(page.locator(".game__save")).toBeFocused()
  })

  test("ticked: only the first letter and three bullets are sent, and the board shows them", async ({
    page,
  }) => {
    const posted = await toTheCard(page)
    await page.locator(".game__input").fill("  Marta  ")
    await page.getByRole("checkbox", { name: "Show only my first letter" }).check()
    // Enter in the field still saves.
    await page.locator(".game__input").press("Enter")
    const mine = page.locator(".game__entry.is-mine")
    await expect(mine).toContainText(`M${BULLETS}`)
    expect(posted).toHaveLength(1)
    expect(JSON.parse(posted[0] ?? "{}").name).toBe(`M${BULLETS}`)
    expect(posted.join("")).not.toContain("Marta")
    expect(posted.join("")).not.toContain("arta")
    // Saved is saved: the box cannot be unticked to save again.
    await expect(page.getByRole("checkbox", { name: "Show only my first letter" })).toBeDisabled()
    await expect(page.locator(".game__save")).toBeDisabled()
  })

  test("unticked: the name is sent as typed, as before", async ({ page }) => {
    const posted = await toTheCard(page)
    await page.locator(".game__input").fill("Marta")
    await page.locator(".game__save").click()
    await expect(page.locator(".game__entry.is-mine")).toContainText("Marta")
    expect(posted).toHaveLength(1)
    expect(JSON.parse(posted[0] ?? "{}").name).toBe("Marta")
    expect(posted.join("")).not.toContain(BULLETS)
  })

  test("ticked, without the shared board: this browser keeps only the first letter too", async ({
    page,
  }) => {
    await page.route("**/api/board**", (route) => route.abort())
    await handOverClock(page)
    await page.goto(`${PATH}?play=bot`)
    await playToTheEnd(page)
    await expect(page.locator(".game__card")).toBeVisible()
    await page.locator(".game__input").fill("Marta")
    await page.getByRole("checkbox", { name: "Show only my first letter" }).check()
    await page.locator(".game__save").click()
    await expect(page.locator(".game__entry.is-mine")).toContainText(`M${BULLETS}`)
    // The browser's board is kept per screen size since #445; this test's window is wide.
    const stored = await page.evaluate(() => localStorage.getItem("strm-play-board-wide"))
    expect(JSON.parse(stored ?? "[]").map((e: { name: string }) => e.name)).toEqual([`M${BULLETS}`])
    expect(stored).not.toContain("Marta")
  })
})
