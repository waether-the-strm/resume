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
  const calm = (page: Page) => page.locator("[data-calm-pair]")

  test("both ways on are there from the start, and the pill that splits is not", async ({
    page,
  }) => {
    await page.goto(PATH)
    const cv = calm(page).getByRole("link", { name: "Read the CV" })
    const play = calm(page).getByRole("link", { name: "Let's have some fun!" })
    await expect(cv).toBeVisible()
    await expect(cv).toHaveAttribute("href", "/cv/")
    await expect(play).toBeVisible()
    await expect(whole(page)).toBeHidden()
    const [left, right] = [await cv.boundingBox(), await play.boundingBox()]
    expect(left!.x + left!.width).toBeLessThan(right!.x)
  })

  test("the game starts there too, its shakes off; Escape gives the two buttons back", async ({
    page,
  }) => {
    await page.goto(PATH)
    const play = calm(page).getByRole("link", { name: "Let's have some fun!" })
    await play.click()
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 15_000 })
    await expect(page).toHaveURL(new RegExp(`${PATH}$`))
    await page.getByRole("button", { name: "Game menu" }).click()
    await page.locator(".game__menu .ui-blob__more").click()
    const shakes = page.locator(".game__menu .ui-blob__strip button", { hasText: "shakes" })
    await expect(shakes.locator(".is-on")).toHaveText("off")
    await shakes.click()
    await expect(shakes.locator(".is-on")).toHaveText("on")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
    await expect(game(page)).toHaveCount(0)
    await expect(play).toBeVisible()
    await expect(play).toBeFocused()
  })

  test("the page's own full motion brings the pill back in the same place", async ({ page }) => {
    await page.goto(PATH)
    const before = await page.locator(".cover__cv").boundingBox()
    await page.evaluate(() => document.documentElement.setAttribute("data-motion", "full"))
    await expect(whole(page)).toBeVisible()
    await expect(calm(page)).toBeHidden()
    // The words rise in once more as motion comes on; the place is where they come to rest.
    await expect.poll(() => page.locator(".cover__cv").boundingBox()).toEqual(before)
  })
})

test.describe("with reduced motion and no JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("only the CV is offered: the game needs the script", async ({ page }) => {
    await page.goto(PATH)
    await expect(page.getByRole("link", { name: "Read the CV" })).toHaveCount(1)
    await expect(page.locator("[data-calm-pair] .is-quiet")).toBeHidden()
  })
})

test("/play/ offers the game and never says there is none", async ({ page }) => {
  await page.goto("/play/")
  await expect(page.locator("main")).not.toContainText(/not yet|will be here/i)
  await page.getByRole("link", { name: "Start the game" }).click()
  await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 15_000 })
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

    // Open: the play stops; the board is not in the menu, its cell opens the board's card.
    await burger.click()
    await expect(burger).toHaveAttribute("aria-expanded", "true")
    await expect(page.locator(".game.is-paused")).toBeVisible()
    await expect(page.locator(".game__menu .game__board")).toHaveCount(0)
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

  test("the menu's fastest opens both boards as tabs, the screen's own first; no name to give; Escape goes back to the game", async ({
    page,
  }) => {
    const asked: string[] = []
    await page.route("**/api/board?*", (route) => {
      const screen = new URL(route.request().url()).searchParams.get("screen") ?? ""
      asked.push(screen)
      return route.fulfill({
        json: { entries: [{ name: screen === "wide" ? "Wendy" : "Nell", ms: 30_000, at: "" }] },
      })
    })
    await openPair(page)
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    await fun(page).click()
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 5000 })
    await page.keyboard.press("Space")
    await expect(page.locator(".game__clock")).not.toHaveText(/^0\.0/)
    await page.getByRole("button", { name: "Game menu" }).click()
    await page.getByRole("button", { name: "fastest" }).click()
    const card = page.locator(".game__card.is-view")
    await expect(card).toBeVisible()
    await expect(page.getByRole("button", { name: "Game menu" })).toHaveAttribute(
      "aria-expanded",
      "false"
    )
    // The play waits while the board is open.
    await expect(page.locator(".game.is-paused")).toBeVisible()
    const paused = await page.locator(".game__clock").textContent()
    // Narrow first, then Wide, whatever the screen; the screen's own is chosen and focused.
    const tabs = page.getByRole("tab")
    await expect(tabs).toHaveText(["Narrow", "Wide"])
    const wide = page.getByRole("tab", { name: "Fastest on wide screens" })
    await expect(wide).toHaveAttribute("aria-selected", "true")
    await expect(wide).toBeFocused()
    await expect(card.getByRole("tabpanel")).toContainText("Wendy")
    await expect(card.locator(".game__note")).toHaveText(
      "Everyone who played on a screen like yours: the ten fastest."
    )
    // No name to give: nobody has finished a game.
    await expect(card.locator(".game__input")).toHaveCount(0)
    // The arrow keys move between the tabs and show the board.
    await page.keyboard.press("ArrowLeft")
    const narrow = page.getByRole("tab", { name: "Fastest on narrow screens" })
    await expect(narrow).toBeFocused()
    await expect(narrow).toHaveAttribute("aria-selected", "true")
    await expect(card.getByRole("tabpanel")).toContainText("Nell")
    await expect(card.locator(".game__note")).toHaveText(
      "Everyone who played on a narrow screen: the ten fastest."
    )
    expect(asked).toEqual(["wide", "narrow"])
    await expect(page.locator(".game__clock")).toHaveText(paused ?? "")
    // Behind the card nothing is drawn: the clock, written every drawn frame, is not touched.
    const writes = await page.locator(".game__clock").evaluate(
      (clock) =>
        new Promise<number>((done) => {
          let n = 0
          const watch = new MutationObserver((records) => (n += records.length))
          watch.observe(clock, { childList: true, characterData: true, subtree: true })
          window.setTimeout(() => {
            watch.disconnect()
            done(n)
          }, 500)
        })
    )
    expect(writes).toBe(0)
    // Escape closes the board and the play goes on; a second leaves.
    await page.keyboard.press("Escape")
    await expect(card).toHaveCount(0)
    await expect(game(page)).toBeVisible()
    await expect(page.locator(".game__clock")).not.toHaveText(paused ?? "")
    await page.getByRole("button", { name: "Game menu" }).click()
    await page.getByRole("button", { name: "fastest" }).click()
    await page.getByRole("button", { name: "Back to the game" }).click()
    await expect(card).toHaveCount(0)
    await expect(game(page)).toBeFocused()
  })

  test("a bot plays to the end; the time goes on the shared board, comes off with Remove, goes on again, and Again plays again", async ({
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
    // As the field holds it (at most 16 characters): what comes back after Remove.
    const typed = await page.locator(".game__input").inputValue()
    await page.locator(".game__name-save").click()
    const mine = page.locator(".game__entry.is-mine")
    await expect(mine).toContainText("Ada Lovelace")
    await expect(mine).toContainText(time)
    await expect(page.locator(".game__again")).toBeFocused()
    await expect(page.locator(".game__status-text")).toHaveText("Saved to the board.")
    // Kept on the shared board, not in this browser: another visitor sees it.
    await expect(page.getByRole("tab", { selected: true })).toHaveAccessibleName(
      "Fastest on wide screens"
    )
    const stored = await page.evaluate(() => localStorage.getItem("strm-play-board-wide"))
    expect(stored).toBeNull()
    const other = await browser.newPage()
    const names = async () =>
      (
        (await (
          await other.request.get(new URL("/api/board?screen=wide", page.url()).href)
        ).json()) as { entries: { name: string }[] }
      ).entries.map((e) => e.name)
    expect(await names()).toContain("Ada Lovelace")
    // Remove: off the shared board, the field back with the name in it; then saved again.
    await page.getByRole("button", { name: "Remove" }).click()
    await expect(page.locator(".game__input")).toBeFocused()
    await expect(page.locator(".game__input")).toHaveValue(typed)
    expect(await names()).not.toContain("Ada Lovelace")
    await page.locator(".game__input").fill("Ada")
    await page.locator(".game__name-save").click()
    await expect(mine).toContainText("Ada")
    expect(await names()).toContain("Ada")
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
    await expect(page.getByRole("tab", { selected: true })).toHaveAccessibleName(
      "Fastest on narrow screens"
    )
    await page.locator(".game__input").fill("Narrow Nell")
    await page.locator(".game__name-save").click()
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
    await page.locator(".game__name-save").click()
    await expect(page.locator(".game__entry.is-mine")).toContainText("Offline")
    const stored = await page.evaluate(() => localStorage.getItem("strm-play-board-wide"))
    expect(JSON.parse(stored ?? "[]")).toHaveLength(1)
    // Removed from this browser's board too, and the time can go on it again.
    await page.getByRole("button", { name: "Remove" }).click()
    await expect(page.locator(".game__input")).toBeFocused()
    const after = await page.evaluate(() => localStorage.getItem("strm-play-board-wide"))
    expect(JSON.parse(after ?? "[]")).toHaveLength(0)
    await page.locator(".game__name-save").click()
    await expect(page.locator(".game__entry.is-mine")).toContainText("Offline")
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
    await page.locator(".game__name-save").click()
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
    // The new game's stones are the page's words as it is laid out now, not where they stood in
    // the wider window: every one inside the new one.
    const right = await page
      .locator(".game__brick")
      .evaluateAll((nodes) => Math.max(...nodes.map((n) => n.getBoundingClientRect().right)))
    expect(right).toBeLessThanOrEqual(390)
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

  test("the card says what saving does under the list; the box is off, and the keyboard reaches it", async ({
    page,
  }) => {
    await toTheCard(page)
    const field = page.locator(".game__input")
    const note = page.locator(".game__name-note")
    await expect(note).toHaveText("Your name and time will be visible to everyone here.")
    // A reader hears the field by its label, and the line as its description.
    await expect(field).toHaveAccessibleName("Your name for the board")
    await expect(field).toHaveAccessibleDescription(
      "Your name and time will be visible to everyone here."
    )
    await expect(field).toHaveAttribute("placeholder", "Your name")
    const box = page.getByRole("checkbox", { name: "Show only my first letter" })
    await expect(box).toBeVisible()
    await expect(box).not.toBeChecked()
    // The field and its button in the player's row; under the list, the line and the box.
    const parts = (selector: string) =>
      page
        .locator(selector)
        .evaluateAll((nodes) => nodes.map((node) => node.className.replace(/ is-\S+/g, "")))
    expect(await parts(".game__entry.is-open > *")).toEqual(["game__name", "game__entry-time"])
    expect(await parts(".game__name > *")).toEqual(["game__input", "game__name-save"])
    expect(await parts(".game__under > *")).toEqual(["game__name-note", "game__initial"])
    expect(await parts(".game__card > *")).toEqual([
      "game__head",
      "game__standings",
      "game__actions",
    ])
    // Each target at least 44 px tall: the box's line, and the joined control (its button is
    // 42 px inside the control's border). Their own heights: the card is still scaling in.
    const height = (selector: string) =>
      page.locator(selector).evaluate((node) => (node as HTMLElement).offsetHeight)
    expect(await height(".game__initial")).toBeGreaterThanOrEqual(44)
    expect(await height(".game__name")).toBeGreaterThanOrEqual(44)
    // Tab from the field reaches its button, then the box; Space ticks it.
    await expect(field).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(page.locator(".game__name-save")).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(box).toBeFocused()
    await page.keyboard.press("Space")
    await expect(box).toBeChecked()
  })

  test("the joined button waits for a name: disabled while the cleaned name is empty", async ({
    page,
  }) => {
    await toTheCard(page)
    const field = page.locator(".game__input")
    const save = page.locator(".game__name-save")
    await expect(save).toHaveText("Save")
    await field.fill("   ")
    await expect(save).toBeDisabled()
    await field.press("Enter")
    await expect(page.locator(".game__entry.is-open")).toHaveCount(1)
    await field.fill("Ola")
    await expect(save).toBeEnabled()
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
    // Saved: the row is a row like the others, and the box is gone with the field.
    await expect(page.locator(".game__initial")).toHaveCount(0)
    await expect(page.locator(".game__name")).toHaveCount(0)
    await expect(page.locator(".game__status-text")).toHaveText("Saved to the board.")
  })

  test("unticked: the name is sent as typed, as before", async ({ page }) => {
    const posted = await toTheCard(page)
    await page.locator(".game__input").fill("Marta")
    await page.locator(".game__name-save").click()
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
    await page.locator(".game__name-save").click()
    await expect(page.locator(".game__entry.is-mine")).toContainText(`M${BULLETS}`)
    // The browser's board is kept per screen size since #445; this test's window is wide.
    const stored = await page.evaluate(() => localStorage.getItem("strm-play-board-wide"))
    expect(JSON.parse(stored ?? "[]").map((e: { name: string }) => e.name)).toEqual([`M${BULLETS}`])
    expect(stored).not.toContain("Marta")
  })
})

// The name in the board's row (#466): the player's row stands where the time would take its
// place, holds the field and its joined button, and after saving is a row like the others, with
// Remove under the list. The board here is answered by the test, so the rows are known.
test.describe("the player's row", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  /** A time faster than any bot's, and one slower. */
  const FAST = 1_000
  const SLOW = 3_000_000
  const at = "2026-12-20 10:00:00"
  const rows = (names: string[], ms: number) => names.map((name) => ({ name, ms, at }))

  interface Answers {
    /** The board's read: its ten, and the place when the board knows it. */
    read?: { entries: { name: string; ms: number; at: string }[]; place?: number }
    /** Held until this resolves. */
    hold?: Promise<void>
    /** The answer to a save; by default the time goes on the board read, at its place. */
    save?: (body: { name: string; ms: number }) => { status: number; json: unknown }
    remove?: () => { status: number; json: unknown }
  }

  /** Plays a bot's game to the card, the board answered as given; keeps what was sent. */
  async function toTheCard(page: Page, answers: Answers = {}) {
    const sent: { method: string; body: string }[] = []
    const read = answers.read ?? { entries: [] }
    // The run too: the local server's rate limit is shared by every worker, and the tests that
    // play against it need their share.
    await page.route("**/api/board/runs", (route) =>
      route.fulfill({ status: 201, json: { run: "r".repeat(32) } })
    )
    await page.route(isBoard, async (route) => {
      const request = route.request()
      if (request.method() === "GET") {
        await answers.hold
        return route.fulfill({ json: { screen: "wide", ...read } })
      }
      sent.push({ method: request.method(), body: request.postData() ?? "" })
      if (request.method() === "DELETE") {
        return route.fulfill(
          answers.remove?.() ?? { status: 200, json: { entries: read.entries, place: read.place } }
        )
      }
      const body = request.postDataJSON() as { name: string; ms: number }
      if (answers.save) return route.fulfill(answers.save(body))
      const entries = [...read.entries, { name: body.name, ms: body.ms, at }].sort(
        (a, b) => a.ms - b.ms
      )
      const rank = entries.findIndex((e) => e.name === body.name)
      return route.fulfill({ status: 201, json: { entries: entries.slice(0, 10), rank } })
    })
    await handOverClock(page)
    await page.goto(`${PATH}?play=bot`)
    await playToTheEnd(page)
    await expect(page.locator(".game__card")).toBeVisible()
    return sent
  }

  /** The list as read: each row's name, or "mine" for the open row; and the open row's index. */
  const listed = (page: Page) =>
    page
      .locator(".game__card .game__entry")
      .evaluateAll((nodes) =>
        nodes.map((n) =>
          n.classList.contains("is-open")
            ? "mine"
            : (n.querySelector(".game__entry-name")?.textContent ?? "")
        )
      )

  test("the other board is a tab away: its own list and note; back, the row keeps its name and focus moves with the tabs; the menu's fastest leads to the card", async ({
    page,
  }) => {
    await toTheCard(page, { read: { entries: rows(["Ada"], FAST) } })
    await expect.poll(() => listed(page)).toEqual(["Ada", "mine"])
    await page.locator(".game__input").fill("Grace")
    const wide = page.getByRole("tab", { name: "Fastest on wide screens" })
    const narrow = page.getByRole("tab", { name: "Fastest on narrow screens" })
    await expect(wide).toHaveAttribute("aria-selected", "true")
    await narrow.click()
    await expect(narrow).toHaveAttribute("aria-selected", "true")
    await expect(page.locator(".game__input")).toBeHidden()
    await expect(page.locator(".game__card .game__note")).toHaveText(
      "Everyone who played on a narrow screen: the ten fastest."
    )
    await expect(page.getByRole("tabpanel")).toContainText("Ada")
    await wide.click()
    await expect(page.locator(".game__input")).toHaveValue("Grace")
    await expect(page.locator(".game__card .game__note")).toHaveText(
      "Everyone who played on a screen like yours: the ten fastest."
    )
    // On the ended game the menu's fastest is this card: no second one, the focus on its tab.
    await page.getByRole("button", { name: "Game menu" }).click()
    await page.getByRole("button", { name: "fastest" }).click()
    await expect(page.locator(".game__card")).toHaveCount(1)
    await expect(wide).toBeFocused()
  })

  test("before the board arrives the row stands alone at place 1, and no 'Nobody yet' line", async ({
    page,
  }) => {
    let release = () => {}
    const hold = new Promise<void>((done) => (release = done))
    await toTheCard(page, { read: { entries: rows(["Ada"], FAST) }, hold })
    expect(await listed(page)).toEqual(["mine"])
    await expect(page.locator(".game__card .game__entry.is-empty")).toHaveCount(0)
    release()
    await expect.poll(() => listed(page)).toEqual(["Ada", "mine"])
  })

  test("with a board of two, the row stands between the faster and the slower", async ({
    page,
  }) => {
    await toTheCard(page, {
      read: { entries: [...rows(["Ada"], FAST), ...rows(["Ola"], SLOW)] },
    })
    await expect.poll(() => listed(page)).toEqual(["Ada", "mine", "Ola"])
  })

  test("with a board of ten, the row takes its place and the tenth is not shown", async ({
    page,
  }) => {
    const fast = ["A1", "A2", "A3", "A4"]
    const slow = ["S5", "S6", "S7", "S8", "S9", "S10"]
    await toTheCard(page, { read: { entries: [...rows(fast, FAST), ...rows(slow, SLOW)] } })
    await expect.poll(() => listed(page)).toEqual([...fast, "mine", "S5", "S6", "S7", "S8", "S9"])
  })

  test("outside the ten, the row stands after it with its real place, and keeps it once saved", async ({
    page,
  }) => {
    const ten = Array.from({ length: 10 }, (_, i) => `F${i + 1}`)
    await toTheCard(page, {
      read: { entries: rows(ten, FAST), place: 127 },
      save: ({ name, ms }) => ({
        status: 201,
        json: { entries: rows(ten, FAST), rank: -1, place: 127, name, ms },
      }),
    })
    await expect.poll(() => listed(page)).toEqual([...ten, "mine"])
    const open = page.locator(".game__entry.is-open")
    await expect(open).toHaveClass(/\bis-out\b/)
    await expect(open).toHaveAttribute("data-place", "127")
    // One column for every row: a three-digit place moves every name, so they still line up.
    const lefts = await page.evaluate(() => {
      const left = (s: string) => document.querySelector(s)?.getBoundingClientRect().left ?? -1
      return [left(".game__entry-name"), left(".game__name")]
    })
    expect(Math.abs((lefts[0] ?? 0) - (lefts[1] ?? 1))).toBeLessThan(1)
    await page.locator(".game__input").fill("Marta")
    await page.locator(".game__name-save").click()
    const mine = page.locator(".game__entry.is-mine")
    await expect(mine).toContainText("Marta")
    await expect(mine).toHaveClass(/\bis-out\b/)
    await expect(mine).toHaveAttribute("data-place", "127")
  })

  test("outside the ten without a known place (this browser's board), the row shows a dash", async ({
    page,
  }) => {
    const ten = Array.from({ length: 10 }, (_, i) => `F${i + 1}`)
    await toTheCard(page, { read: { entries: rows(ten, FAST) } })
    await expect.poll(() => listed(page)).toEqual([...ten, "mine"])
    const open = page.locator(".game__entry.is-open")
    await expect(open).toHaveClass(/\bis-out\b/)
    await expect(open).not.toHaveAttribute("data-place", /.*/)
    expect(await open.evaluate((node) => getComputedStyle(node, "::before").content)).toBe('"–"')
  })

  test("when the board arrives late, the field keeps its focus, its text and its caret", async ({
    page,
  }) => {
    let release = () => {}
    const hold = new Promise<void>((done) => (release = done))
    await toTheCard(page, {
      read: { entries: [...rows(["Ada"], FAST), ...rows(["Ola"], SLOW)] },
      hold,
    })
    const field = page.locator(".game__input")
    await expect(field).toBeFocused()
    await field.fill("Mrta")
    // The caret after the M, and the node marked, to tell it is the same one after.
    await field.evaluate((node) => {
      const input = node as HTMLInputElement & { kept?: boolean }
      input.setSelectionRange(1, 1)
      input.kept = true
    })
    release()
    await expect.poll(() => listed(page)).toEqual(["Ada", "mine", "Ola"])
    await expect(field).toBeFocused()
    await expect(field).toHaveValue("Mrta")
    expect(
      await field.evaluate((node) => {
        const input = node as HTMLInputElement & { kept?: boolean }
        return [input.kept, input.selectionStart, input.selectionEnd]
      })
    ).toEqual([true, 1, 1])
    await page.keyboard.type("a")
    await expect(field).toHaveValue("Marta")
  })

  test("saved: the row is a row like the others, the line says so beside Remove, focus goes to Again", async ({
    page,
  }) => {
    await toTheCard(page, { read: { entries: [...rows(["Ada"], FAST), ...rows(["Ola"], SLOW)] } })
    await expect.poll(() => listed(page)).toEqual(["Ada", "mine", "Ola"])
    await page.locator(".game__input").fill("Marta")
    await page.locator(".game__input").press("Enter")
    await expect.poll(() => listed(page)).toEqual(["Ada", "Marta", "Ola"])
    await expect(page.locator(".game__entry.is-mine")).toContainText("Marta")
    await expect(page.locator(".game__status-text")).toHaveText("Saved to the board.")
    const remove = page.getByRole("button", { name: "Remove" })
    await expect(remove).toBeVisible()
    expect(await remove.evaluate((n) => (n as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(44)
    await expect(page.locator(".game__again")).toBeFocused()
    await expect(page.locator(".game__live")).toHaveText("Saved to the board.")
  })

  test("a refused name: the row stays open, the line under it says so, the name is selected", async ({
    page,
  }) => {
    await toTheCard(page, {
      read: { entries: rows(["Ada"], FAST) },
      save: () => ({ status: 422, json: { error: "name" } }),
    })
    const field = page.locator(".game__input")
    await field.fill("Badname")
    await page.locator(".game__name-save").click()
    await expect(page.locator(".game__name-note")).toHaveText(
      "That name cannot go on the board. Try another."
    )
    await expect(page.locator(".game__entry.is-open")).toHaveCount(1)
    await expect(page.locator(".game__initial")).toBeVisible()
    await expect(field).toBeEnabled()
    await expect(field).toBeFocused()
    expect(
      await field.evaluate((n) => [
        (n as HTMLInputElement).selectionStart,
        (n as HTMLInputElement).selectionEnd,
      ])
    ).toEqual([0, 7])
    await expect(page.locator(".game__card .game__note")).toHaveText(
      "Everyone who played on a screen like yours: the ten fastest."
    )
  })

  test("removed: the card is as before saving, and the time is saved again; the request carries the run alone", async ({
    page,
  }) => {
    const sent = await toTheCard(page, {
      read: { entries: [...rows(["Ada"], FAST), ...rows(["Ola"], SLOW)] },
    })
    const field = page.locator(".game__input")
    const box = page.getByRole("checkbox", { name: "Show only my first letter" })
    await field.fill("Marta")
    await box.check()
    await page.locator(".game__name-save").click()
    await expect(page.locator(".game__entry.is-mine")).toContainText("M•••")
    await page.getByRole("button", { name: "Remove" }).click()
    // As before saving: the same field with the name, the box as it was, the open row in place.
    await expect(field).toBeFocused()
    await expect(field).toHaveValue("Marta")
    await expect(field).toBeEnabled()
    await expect(box).toBeChecked()
    await expect(page.locator(".game__name-note")).toHaveText(
      "Your name and time will be visible to everyone here."
    )
    await expect.poll(() => listed(page)).toEqual(["Ada", "mine", "Ola"])
    await expect(page.locator(".game__live")).toHaveText("Removed from the board.")
    const removal = sent.find((s) => s.method === "DELETE")
    expect(Object.keys(JSON.parse(removal?.body ?? "{}"))).toEqual(["run"])
    expect(JSON.parse(removal?.body ?? "{}").run).toMatch(/^[a-z0-9]{16,40}$/)
    // Saved again, this time under the whole name.
    await box.uncheck()
    await page.locator(".game__name-save").click()
    await expect(page.locator(".game__entry.is-mine")).toContainText("Marta")
    expect(sent.map((s) => s.method)).toEqual(["POST", "DELETE", "POST"])
    expect(JSON.parse(sent[2]?.body ?? "{}").name).toBe("Marta")
  })

  test("a removal that fails says so and keeps Remove to try again", async ({ page }) => {
    await toTheCard(page, {
      read: { entries: rows(["Ada"], FAST) },
      remove: () => ({ status: 503, json: {} }),
    })
    await page.locator(".game__input").fill("Marta")
    await page.locator(".game__name-save").click()
    await page.getByRole("button", { name: "Remove" }).click()
    await expect(page.locator(".game__status-text")).toHaveText("Could not remove it. Try again.")
    await expect(page.getByRole("button", { name: "Remove" })).toBeEnabled()
    await expect(page.locator(".game__entry.is-mine")).toContainText("Marta")
  })

  test("the ways out: Again at the left, Back to the cover at the right edge, one row", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await toTheCard(page)
    const box = async (selector: string) => {
      const b = await page.locator(selector).boundingBox()
      return b ?? { x: 0, y: 0, width: 0, height: 0 }
    }
    // Wait for the card's entrance to land.
    await page.waitForTimeout(400)
    const [actions, again, back] = [
      await box(".game__card .game__actions"),
      await box(".game__card .game__again"),
      await box(".game__card .game__back"),
    ]
    expect(Math.abs(again.x - actions.x)).toBeLessThan(1)
    expect(Math.abs(back.x + back.width - (actions.x + actions.width))).toBeLessThan(1)
    expect(Math.abs(again.y + again.height / 2 - (back.y + back.height / 2))).toBeLessThan(1)
    // Again comes first to the keyboard.
    await page.locator(".game__again").focus()
    await page.keyboard.press("Tab")
    await expect(page.locator(".game__back")).toBeFocused()
  })
})
