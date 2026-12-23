import { expect, test, type Page } from "@playwright/test"

// The pill that splits (ADR 0016, #305), on the cover of a local build; production ships the same
// pill (seo.spec.ts checks its markup). The suite asks for reduced motion by default;
// the motion's own tests opt back in.

const PATH = "/cover/"
/** The pill alone. With reduced motion the cover shows two plain buttons in its place
 *  (cover-game.spec.ts), so what the pill itself does without motion is checked here. */
const LAB = "/lab/split-pill/"

const split = (page: Page) => page.locator("[data-split]")
const whole = (page: Page) => page.locator(".ui-split__whole")
const parts = (page: Page) => page.locator(".ui-split__parts")
const fun = (page: Page) => page.locator(".ui-split__parts .ui-pill:not(.is-quiet)")
const cv = (page: Page) => page.locator(".ui-split__parts .ui-pill.is-quiet")

/** A press that lasts, as a finger's or a mouse's does. A press of no length splits too (ADR
 *  0018, amended): `shortPress` below is that one. */
const press = (page: Page) => whole(page).click({ delay: 50 })

/** A press of no length: pointerdown, pointerup and click in one task. A tap on a touchpad can be
 *  this short, and VoiceOver and TalkBack dispatch their activation this way. */
async function shortPress(page: Page) {
  await whole(page).evaluate((element) => {
    const target = element as HTMLElement
    const pointer = {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 1,
      pointerType: "touch",
      isPrimary: true,
      button: 0,
    }
    target.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, buttons: 1 }))
    target.dispatchEvent(new PointerEvent("pointerup", { ...pointer, buttons: 0 }))
    // Untrusted click events do not activate a link. `click()` does, after those pointer events.
    target.click()
  })
}

async function open(page: Page, path = PATH) {
  await page.goto(path)
  await expect(split(page)).toHaveAttribute("data-state", "whole")
}

/** The cover with the page's clock in the test's hands, stopped at 1 s: it moves as the test runs it. */
async function openOnItsClock(page: Page) {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  await open(page)
}

/**
 * Runs the page's clock in steps until the pill is in `state`, for at most `within` ms of the
 * page's time. The idle merge is the page's own timer, so the test runs it instead of waiting.
 */
async function runUntilState(page: Page, state: string, within: number, step = 250) {
  for (let spent = 0; spent < within; spent += step) {
    if ((await split(page).getAttribute("data-state")) === state) return
    await page.clock.runFor(step)
  }
  await expect(split(page)).toHaveAttribute("data-state", state, { timeout: 1_000 })
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("it is the one link to the CV, and the pair is not there", async ({ page }) => {
    await page.goto(PATH)
    await expect(whole(page)).toHaveAttribute("href", "/cv/")
    await expect(whole(page)).toHaveText("Read the CV")
    await expect(parts(page)).toBeHidden()
    // A plain link: its words can be selected, and a long press on a phone is the system's.
    await expect(whole(page)).not.toHaveCSS("user-select", "none")
  })
})

test.describe("with reduced motion", () => {
  test("a press shows the pair at once, focus on its first button", async ({ page }) => {
    await open(page, LAB)
    await expect(whole(page)).toHaveRole("link")
    await expect(whole(page)).not.toHaveAttribute("role", "button")
    await expect(whole(page)).not.toHaveAttribute("aria-expanded")
    await press(page)
    await expect(split(page)).toHaveAttribute("data-state", "split")
    await expect(fun(page)).toHaveText("Boring, gimme some fun!")
    await expect(fun(page)).toHaveAttribute("href", "#fun")
    await expect(cv(page)).toHaveText("noo, I really want to see your CV!")
    await expect(cv(page)).toHaveAttribute("href", "/cv/")
    await expect(fun(page)).toBeFocused()
    await expect(page.locator(".ui-split__gum")).toBeHidden()
  })

  test("Space opens it, Escape closes it, focus follows", async ({ page }) => {
    await open(page, LAB)
    await whole(page).focus()
    await page.keyboard.press("Space")
    await expect(split(page)).toHaveAttribute("data-state", "split")
    await expect(fun(page)).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(cv(page)).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await expect(whole(page)).toBeFocused()
  })

  test("Enter follows the link to the CV", async ({ page }) => {
    await open(page, LAB)
    await whole(page).focus()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/cv\/$/)
  })

  test("on a wide screen the pill stays between the two it becomes", async ({ page }) => {
    await open(page, LAB)
    await expect(split(page)).not.toHaveClass(/is-hanging/)
  })

  test("the quiet pill goes to the CV", async ({ page }) => {
    await open(page, LAB)
    await press(page)
    await cv(page).click()
    await expect(page).toHaveURL(/\/cv\/$/)
  })
})

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test("the pair takes presses once it stands, before the motion has ended", async ({ page }) => {
    await open(page)
    await press(page)
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
    await expect(page.locator(".ui-split__gum")).toBeVisible()
    // Not yet: the gum is still one shape, and the pair cannot be pressed or focused.
    expect(await parts(page).evaluate((element) => (element as HTMLElement).inert)).toBe(true)
    // At Jan's settings the pair stands at about 840 ms and the motion ends at about 2550 ms.
    await expect
      .poll(() => parts(page).evaluate((element) => (element as HTMLElement).inert))
      .toBe(false)
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
    await expect(fun(page)).toBeFocused()
    await cv(page).click()
    await expect(page).toHaveURL(/\/cv\/$/)
  })

  test("it lands as two real buttons and the gum goes", async ({ page }) => {
    await open(page)
    await press(page)
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 5_000 })
    await expect(page.locator(".ui-split__gum")).toBeHidden()
    await expect(fun(page)).toBeVisible()
    await expect(cv(page)).toBeVisible()
  })
})

test.describe("the strain: a held mouse", () => {
  // #382: holding the mouse on the pill strains it, as if it would tear and does not. Letting go
  // on the pill tears it from where the gum had got to; letting go anywhere else eases it back.
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  /** Records the state and the moment shown (`data-moment`) at every change, in the page. */
  async function record(page: Page) {
    await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>("[data-split]")
      if (!root) throw new Error("no split")
      const seen: { state: string; moment: number }[] = []
      const note = () =>
        seen.push({ state: root.dataset.state ?? "", moment: Number(root.dataset.moment) })
      new MutationObserver(note).observe(root, {
        attributes: true,
        attributeFilter: ["data-state", "data-moment"],
      })
      ;(window as unknown as { seen: typeof seen }).seen = seen
    })
    return () =>
      page.evaluate(() => (window as unknown as { seen: { state: string; moment: number }[] }).seen)
  }

  async function hold(page: Page, ms: number) {
    const box = await whole(page).boundingBox()
    if (!box) throw new Error("the pill has no box")
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(ms)
  }

  test("held, the pill strains and the pair is not open; letting go on it tears it on", async ({
    page,
  }) => {
    await open(page)
    const seen = await record(page)
    await hold(page, 900)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    await expect(page.locator(".ui-split__gum")).toBeVisible()
    expect(await parts(page).evaluate((element) => (element as HTMLElement).inert)).toBe(true)
    await expect(fun(page)).not.toBeFocused()
    await page.mouse.up()
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
    // Still on the page, still the cover: the click did not follow the link.
    await expect(page).toHaveURL(/\/cover\/$/)
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })

    const states = await seen()
    const straining = states.filter((sample) => sample.state === "straining")
    expect(straining.length).toBeGreaterThan(10)
    const first = states.findIndex((sample) => sample.state === "splitting")
    expect(first).toBeGreaterThan(0)
    // The gum strained to a good way along the split's clock, and never went back to 0.
    const reached = straining.findIndex((sample) => sample.moment >= 250)
    expect(reached).toBeGreaterThan(-1)
    const afterwards = states.slice(states.indexOf(straining[reached] as never))
    expect(Math.min(...afterwards.map((sample) => sample.moment))).toBeGreaterThan(100)
    // No jump on letting go: the first frame of the tear is the frame before it, moved on.
    const before = states[first - 1]
    const after = states[first]
    expect(before?.state).toBe("straining")
    expect(after?.moment).toBeGreaterThan(250)
    expect(Math.abs((after?.moment ?? 0) - (before?.moment ?? 0))).toBeLessThan(60)
  })

  test("a quick click splits as before, and never strains", async ({ page }) => {
    await open(page)
    const seen = await record(page)
    await press(page)
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
    expect((await seen()).some((sample) => sample.state === "straining")).toBe(false)
  })

  test("the pointer leaving while held eases back: no split, no link", async ({ page }) => {
    await open(page)
    await hold(page, 600)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    await page.mouse.move(5, 5)
    await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 3_000 })
    await expect(page.locator(".ui-split__gum")).toBeHidden()
    await page.mouse.up()
    await page.waitForTimeout(300)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await expect(page).toHaveURL(/\/cover\/$/)
  })

  test("coming back to the pill after leaving it does not split it either", async ({ page }) => {
    await open(page)
    await hold(page, 600)
    const box = await whole(page).boundingBox()
    if (!box) throw new Error("no box")
    await page.mouse.move(5, 5)
    await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 3_000 })
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.up()
    await page.waitForTimeout(300)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await expect(page).toHaveURL(/\/cover\/$/)
  })

  test("Escape while held eases back, and the click after it is swallowed", async ({ page }) => {
    await open(page)
    await hold(page, 600)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    await page.keyboard.press("Escape")
    await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 3_000 })
    await page.mouse.up()
    await page.waitForTimeout(300)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await expect(page).toHaveURL(/\/cover\/$/)
    // The swallowed click is gone: the keyboard still follows the link.
    await whole(page).focus()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/cv\/$/)
  })

  test("the window losing focus while held lets go: back to whole, no split, no link", async ({
    page,
  }) => {
    await open(page)
    await hold(page, 600)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    await page.evaluate(() => window.dispatchEvent(new Event("blur")))
    await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 3_000 })
    await page.mouse.up()
    await page.waitForTimeout(300)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await expect(page).toHaveURL(/\/cover\/$/)
  })

  test("the page being hidden while held lets go too", async ({ page }) => {
    await open(page)
    await hold(page, 600)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true })
      document.dispatchEvent(new Event("visibilitychange"))
    })
    await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 3_000 })
    await page.mouse.up()
    await page.waitForTimeout(300)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await expect(page).toHaveURL(/\/cover\/$/)
  })

  test("a finger that stays strains it, and letting go on the pill tears it", async ({ page }) => {
    await open(page)
    const finger = {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 7,
      pointerType: "touch",
      isPrimary: true,
      button: 0,
    }
    await whole(page).evaluate((element, pointer) => {
      const box = element.getBoundingClientRect()
      const at = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }
      element.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, ...at, buttons: 1 }))
    }, finger)
    await page.waitForTimeout(500)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    // The system's menu on a link belongs to a long press: it stays away, here and nowhere else.
    const menu = await whole(page).evaluate((element, pointer) => {
      const asked = new PointerEvent("contextmenu", { ...pointer, buttons: 1 })
      element.dispatchEvent(asked)
      return asked.defaultPrevented
    }, finger)
    expect(menu).toBe(true)
    await whole(page).evaluate((element, pointer) => {
      const box = element.getBoundingClientRect()
      const at = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }
      element.dispatchEvent(new PointerEvent("pointerup", { ...pointer, ...at, buttons: 0 }))
    }, finger)
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 3_000 })
    await expect(page).toHaveURL(/\/cover\/$/)
  })

  test("a finger that leaves the pill lets go, and a cancelled press does too", async ({
    page,
  }) => {
    await open(page)
    for (const end of ["pointermove", "pointercancel"]) {
      await whole(page).evaluate(
        (element, { end }) => {
          const box = element.getBoundingClientRect()
          const finger = {
            bubbles: true,
            cancelable: true,
            composed: true,
            pointerId: 7,
            pointerType: "touch",
            isPrimary: true,
            button: 0,
          }
          const at = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }
          element.dispatchEvent(new PointerEvent("pointerdown", { ...finger, ...at, buttons: 1 }))
          setTimeout(() => {
            // A scroll that starts under the finger cancels the press; a slide takes it away.
            const away =
              end === "pointermove" ? { clientX: at.clientX, clientY: box.bottom + 40 } : at
            element.dispatchEvent(new PointerEvent(end, { ...finger, ...away, buttons: 1 }))
          }, 500)
        },
        { end }
      )
      await expect(split(page)).toHaveAttribute("data-state", "straining")
      await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 3_000 })
      await expect(page).toHaveURL(/\/cover\/$/)
    }
  })

  test("a mouse's right click and the menu key keep the menu of a link", async ({ page }) => {
    await open(page)
    const prevented = await whole(page).evaluate((element) =>
      ["mouse", ""].map((pointerType) => {
        const asked = new PointerEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          pointerType,
          button: pointerType ? 2 : 0,
        })
        element.dispatchEvent(asked)
        return asked.defaultPrevented
      })
    )
    expect(prevented).toEqual([false, false])
  })

  test("the pill the script has taken over is not selected by a press that stays", async ({
    page,
  }) => {
    await open(page)
    await expect(whole(page)).toHaveCSS("user-select", "none")
  })

  test("a press of no length by a mouse splits, and never strains", async ({ page }) => {
    await open(page)
    await whole(page).evaluate((element) => {
      const target = element as HTMLElement
      const pointer = {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
        button: 0,
      }
      target.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, buttons: 1 }))
      target.dispatchEvent(new PointerEvent("pointerup", { ...pointer, buttons: 0 }))
      target.click()
    })
    await expect(split(page)).not.toHaveAttribute("data-state", "straining")
    await expect(split(page)).toHaveAttribute("data-state", "split")
    await expect(page).toHaveURL(new RegExp(`${PATH}$`))
  })

  test("a press that is not the main button, or has a modifier, does not strain", async ({
    page,
  }) => {
    await open(page)
    const box = await whole(page).boundingBox()
    if (!box) throw new Error("no box")
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.keyboard.down("Shift")
    await page.mouse.down()
    await page.waitForTimeout(500)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await page.mouse.up()
    await page.keyboard.up("Shift")
  })

  test("on a phone-wide screen it strains in a column too", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    await hold(page, 700)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    await page.mouse.up()
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
  })
})

test.describe("the strain with reduced motion", () => {
  test("holding the mouse does not strain: the press still opens the pair at once", async ({
    page,
  }) => {
    await open(page, LAB)
    const box = await whole(page).boundingBox()
    if (!box) throw new Error("no box")
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(500)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await page.mouse.up()
    await expect(split(page)).toHaveAttribute("data-state", "split")
  })
})

test.describe("on a phone", () => {
  // Below 760 px the pair is a column on purpose, and the pill splits up and down (#315).
  test.use({
    viewport: { width: 390, height: 844 },
    contextOptions: { reducedMotion: "no-preference" },
  })

  test("the pair stands in a column, and the pill tears into it with gum", async ({ page }) => {
    await open(page)
    // Off the pills: a hovered pill is nudged sideways. Read the column where it stands.
    await page.mouse.move(5, 5)
    const boxes = async () => [await fun(page).boundingBox(), await cv(page).boundingBox()]
    await expect
      .poll(async () => {
        const [upper, lower] = await boxes()
        return upper && lower ? Math.abs(upper.x - lower.x) : Infinity
      })
      .toBeLessThan(1)
    const [upper, lower] = await boxes()
    if (!upper || !lower) throw new Error("the pair has no boxes")
    expect(upper.y + upper.height).toBeLessThanOrEqual(lower.y)
    expect(Math.abs(upper.width - lower.width)).toBeLessThan(1)
    await press(page)
    // Without a column's geometry there would be no gum: the pair would take the pill's place.
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
    await expect(page.locator(".ui-split__gum")).toBeVisible()
  })

  test("the cover hangs from the top, where the upper pill will rest", async ({ page }) => {
    await open(page)
    await expect(split(page)).toHaveClass(/is-hanging/)
    await page.mouse.move(5, 5)
    const [pill, upper] = [await whole(page).boundingBox(), await fun(page).boundingBox()]
    if (!pill || !upper) throw new Error("the pill or the pair has no box")
    expect(Math.abs(pill.y - upper.y)).toBeLessThan(1)
  })

  test("a tap does not keep focus, so the pair merges by itself", async ({ page }) => {
    await openOnItsClock(page)
    await press(page)
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
    // The click focuses the pill. Once the pair can be pressed, that focus is gone, and the
    // idle merge is not held off by :focus-visible.
    await expect
      .poll(async () => {
        await page.clock.runFor(500)
        return page.evaluate(() => {
          const root = document.querySelector("[data-split]")
          const active = document.activeElement
          return !root || !active || !root.contains(active)
        })
      })
      .toBe(true)
    await expect(fun(page)).not.toBeFocused()
    await expect(cv(page)).not.toBeFocused()
    await expect(whole(page)).not.toBeFocused()
    // A mouse left resting on the pair would hold it too: this test is about the focus.
    await page.mouse.move(5, 5)
    // The open lands first: the wait to merge starts at the rest, not before.
    await runUntilState(page, "split", 5_000)
    await runUntilState(page, "whole", 16_000)
  })

  test("the pair can be pressed while it opens, and the lower button goes to the CV", async ({
    page,
  }) => {
    await open(page)
    await press(page)
    await expect
      .poll(() => parts(page).evaluate((element) => (element as HTMLElement).inert))
      .toBe(false)
    await cv(page).click()
    await expect(page).toHaveURL(/\/cv\/$/)
  })

  test("hanging from the top, the pill rests where the upper pill will", async ({ page }) => {
    // The lab, with the column's hang set on purpose.
    await page.goto("/lab/split-pill/?set=columnHang:1")
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await expect(split(page)).toHaveClass(/is-hanging/)
    await page.mouse.move(5, 5)
    const [pill, upper] = [await whole(page).boundingBox(), await fun(page).boundingBox()]
    if (!pill || !upper) throw new Error("the pill or the pair has no box")
    expect(Math.abs(pill.y - upper.y)).toBeLessThan(1)
    await press(page)
    await expect(page.locator(".ui-split__gum")).toBeVisible()
  })
})

test.describe("the idle merge", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  // The default: the pair merges by itself 12 s after it can be pressed, with no input (since
  // 22 Dec; it was 3.5 s). A mouse resting on the pair and a hidden page hold it off.
  test("the pair merges by itself, and input starts the count again", async ({ page }) => {
    // The page's clock is the test's: the delay is the page's own timer, and it is run, not waited.
    await openOnItsClock(page)
    await press(page)
    await page.mouse.move(5, 5)
    await runUntilState(page, "split", 5_000)
    // Keep it alive with input for longer than the delay.
    for (let step = 0; step < 16; step++) {
      await page.clock.runFor(1_000)
      await page.mouse.move(10 + step * 5, 5)
    }
    await expect(split(page)).toHaveAttribute("data-state", "split")
    // Then leave it alone: not before the 12 s, by then after them.
    await page.clock.runFor(10_000)
    await expect(split(page)).toHaveAttribute("data-state", "split")
    await runUntilState(page, "whole", 8_000)
  })

  test("it merges by itself after the motion, through the merge", async ({ page }) => {
    await openOnItsClock(page)
    await press(page)
    await page.mouse.move(5, 5)
    await runUntilState(page, "merging", 20_000)
    await runUntilState(page, "whole", 5_000)
  })

  test("a mouse resting on the pair holds it open; leaving starts the count", async ({ page }) => {
    await openOnItsClock(page)
    await press(page)
    await runUntilState(page, "split", 5_000)
    const box = await fun(page).boundingBox()
    if (!box) throw new Error("the pair has no box")
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.clock.runFor(30_000)
    await expect(split(page)).toHaveAttribute("data-state", "split")
    await page.mouse.move(5, 5)
    await runUntilState(page, "whole", 16_000)
  })

  test("a hidden page holds it open; coming back starts the count", async ({ page }) => {
    await openOnItsClock(page)
    await press(page)
    await page.mouse.move(5, 5)
    await runUntilState(page, "split", 5_000)
    const shown = (state: "hidden" | "visible") =>
      page.evaluate((value) => {
        Object.defineProperty(document, "visibilityState", { value, configurable: true })
        document.dispatchEvent(new Event("visibilitychange"))
      }, state)
    await shown("hidden")
    await page.clock.runFor(30_000)
    await expect(split(page)).toHaveAttribute("data-state", "split")
    await shown("visible")
    await page.clock.runFor(10_000)
    await expect(split(page)).toHaveAttribute("data-state", "split")
    await runUntilState(page, "whole", 8_000)
  })
})

test.describe("the hint: the pill plays a round by itself", () => {
  // #394, #399: while the pill is whole it wobbles like rubber (wider, then
  // narrower), then says "pssst…", then "pssst… hold me!", then its own words come back, round and
  // round; the pill stretches or shrinks to fit each set of words. The
  // page's clock is the test's (`page.clock`): a round is seconds long, and the specs read it
  // without waiting for it. At the defaults: the first twitch at 3.6 s, the second at 5.4 s,
  // "pssst…" at about 7.6 s, "hold me!" 1.2 s on, the words back at about 13.6 s.
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  const hint = (page: Page) => split(page).getAttribute("data-hint")
  const label = (page: Page) => page.locator(".ui-split__label")
  const words = (page: Page) => page.locator(".ui-split__hint-words > span")
  const state = (page: Page) => split(page).getAttribute("data-state")

  /** The cover with the page's clock stopped at 1 s: it runs only as the test runs it. */
  async function still(page: Page, path = PATH) {
    await page.clock.install({ time: 0 })
    await page.clock.pauseAt(1000)
    await page.goto(path)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    // The cover's own entrance runs on the real clock: let it end, so the pill is where it rests.
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((each) => (each as CSSAnimation).animationName === "cover-rise")
          .map((each) => each.finished)
      )
    )
  }

  /** Runs the clock in small steps until the round says `moment`; null is no moment. */
  async function until(page: Page, moment: string | null, limit = 40_000) {
    for (let spent = 0; spent < limit; spent += 100) {
      if ((await hint(page)) === moment) return
      await page.clock.runFor(100)
    }
    throw new Error(`the round never said ${moment}, it said ${await hint(page)}`)
  }

  /** Where each set of words is in, as a reader of the page would see it: opacity, 0 to 1. */
  const shown = (page: Page) =>
    page.evaluate(() => ({
      own: Number(getComputedStyle(document.querySelector(".ui-split__label")!).opacity),
      words: [...document.querySelectorAll(".ui-split__hint-words > span")].map((each) =>
        Number(getComputedStyle(each).opacity)
      ),
      overlay: getComputedStyle(document.querySelector(".ui-split__hint")!).visibility,
    }))

  const boxes = (page: Page) =>
    page.evaluate(() => {
      const box = (selector: string) => {
        const rect = document.querySelector(selector)!.getBoundingClientRect()
        return [rect.x, rect.y, rect.width, rect.height].map((n) => Math.round(n * 100) / 100)
      }
      return { pill: box(".ui-split__whole"), root: box("[data-split]") }
    })

  test("the pill twitches twice, says pssst…, adds hold me!, and has its words back", async ({
    page,
  }) => {
    await still(page)
    // The cover's own entrance is over by now; the pill's box at rest is what the round must keep.
    await page.clock.runFor(2_000)
    const rest = await boxes(page)
    expect(await hint(page)).toBeNull()
    await page.clock.runFor(900)
    expect(await hint(page)).toBeNull()
    // The twitch: the gum is out, and the state is still the pill's own.
    await until(page, "twitch")
    expect(await state(page)).toBe("whole")
    await expect(page.locator(".ui-split__gum")).toBeVisible()
    await until(page, null)
    await expect(page.locator(".ui-split__gum")).toBeHidden()
    await until(page, "twitch")
    await until(page, null)
    // "pssst…" takes the pill's words by the rise, and "hold me!" is added to it.
    await until(page, "pssst")
    await page.clock.runFor(1_000)
    expect(await shown(page)).toEqual({ own: 0, words: [1, 0], overlay: "visible" })
    await expect(words(page).first()).toHaveText("pssst…")
    await until(page, "hold")
    await page.clock.runFor(1_000)
    expect(await shown(page)).toEqual({ own: 0, words: [1, 1], overlay: "visible" })
    await expect(words(page).nth(1)).toHaveText("hold me!")
    // The box does not move or resize at any moment of it.
    expect(await boxes(page)).toEqual(rest)
    // The words stay their time, and the pill's own come back by the rise.
    await until(page, "back")
    await until(page, null)
    expect(await shown(page)).toEqual({ own: 1, words: [1, 1], overlay: "hidden" })
    expect(await state(page)).toBe("whole")
    expect(await boxes(page)).toEqual(rest)
    // Round and round: not before the rest, then again.
    await page.clock.runFor(3_000)
    expect(await hint(page)).toBeNull()
    await until(page, "twitch")
  })

  /** The pill as the hint draws it: the gum's body, in pixels, and the words' boxes. */
  const drawn = (page: Page) =>
    page.evaluate(() => {
      const body = document.querySelector<SVGPathElement>(".ui-split__gum .ui-split__fill")!
      const rect = body.getBoundingClientRect()
      const words = [...document.querySelectorAll(".ui-split__hint-words > span")].map((each) => {
        const box = each.getBoundingClientRect()
        return { left: box.left, right: box.right, opacity: Number(getComputedStyle(each).opacity) }
      })
      const own = document.querySelector(".ui-split__label")!.getBoundingClientRect()
      return {
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height,
        shown: getComputedStyle(body.ownerSVGElement!).display !== "none",
        words,
        own: { left: own.left, right: own.right },
      }
    })

  test("the pill is drawn narrower for pssst… and wider for hold me!, with room at its ends", async ({
    page,
  }) => {
    await still(page)
    await page.clock.runFor(2_000)
    const rest = (await boxes(page)).pill
    const restWidth = rest[2]!
    // The wobble: the drawn pill goes wider than rest, and under it, and is always a pill.
    await until(page, "twitch")
    let wider = 0
    let narrower = Infinity
    while ((await hint(page)) === "twitch") {
      const now = await drawn(page)
      wider = Math.max(wider, now.width)
      narrower = Math.min(narrower, now.width)
      expect(now.height).toBeLessThan(now.width)
      await page.clock.runFor(10)
    }
    expect(wider).toBeGreaterThan(restWidth * 1.05)
    expect(narrower).toBeLessThan(restWidth - 1)
    // "pssst…": the pill has shrunk to its words; the words stand inside it with room at both ends.
    await until(page, "pssst")
    await page.clock.runFor(1_000)
    const pssst = await drawn(page)
    expect(pssst.width).toBeLessThan(restWidth - 20)
    // Settled, the pill has its own height at any width.
    expect(Math.abs(pssst.height - rest[3]!)).toBeLessThan(0.6)
    expect(pssst.words[0]!.left - pssst.left).toBeGreaterThan(10)
    expect(pssst.right - pssst.words[0]!.right).toBeGreaterThan(10)
    // "hold me!": wider than at rest, and both words inside it with the same room.
    await until(page, "hold")
    await page.clock.runFor(1_500)
    const hold = await drawn(page)
    expect(hold.width).toBeGreaterThan(restWidth + 10)
    expect(Math.abs(hold.height - rest[3]!)).toBeLessThan(0.6)
    expect(hold.width).toBeGreaterThan(pssst.width)
    expect(hold.words[0]!.left - hold.left).toBeGreaterThan(10)
    expect(hold.right - hold.words[1]!.right).toBeGreaterThan(10)
    // Both ends stay round: the body's box is as tall as the pill's, and the layout has not moved.
    expect(hold.height).toBeLessThan(rest[3]! + 2)
    expect((await boxes(page)).pill).toEqual(rest)
    // Whenever the hint shows, the words are clipped to the pill as it is drawn: the clip is that
    // pill, so a word that slides in from beside it is never seen outside it.
    for (let spent = 0; spent < 3_000; spent += 20) {
      const now = await drawn(page)
      const clip = await page
        .locator(".ui-split__hint")
        .evaluate((el) => (el as HTMLElement).style.clipPath)
      const numbers = /M ([\d.-]+) [\d.-]+ H ([\d.-]+) A ([\d.-]+)/.exec(clip)
      if (!numbers) throw new Error(`no clip while the hint shows: "${clip}"`)
      const clipped = Number(numbers[2]) - Number(numbers[1]) + 2 * Number(numbers[3])
      expect(Math.abs(clipped - now.width)).toBeLessThan(0.6)
      await page.clock.runFor(20)
    }
  })

  test("a round leaves the pill as it found it: the same pixels before and after", async ({
    page,
  }) => {
    await still(page)
    await page.clock.runFor(2_000)
    const box = await whole(page).boundingBox()
    if (!box) throw new Error("the pill has no box")
    // Just the pill and a few pixels around it: the page's own specks drift across the rest.
    const clip = { x: box.x - 2, y: box.y - 2, width: box.width + 4, height: box.height + 4 }
    // The pointer is away, so nothing hovers.
    await page.mouse.move(2, 2)
    await page.clock.runFor(100)
    const before = await page.screenshot({ clip })
    await until(page, "twitch")
    await until(page, "back")
    await until(page, null)
    // The pill's own words are back and the gum is gone.
    await expect(page.locator(".ui-split__gum")).toBeHidden()
    const after = await page.screenshot({ clip })
    expect(after.equals(before)).toBe(true)
  })

  test("the link keeps one name all through the round, and the hint's words are hidden", async ({
    page,
  }) => {
    await still(page)
    const link = page.getByRole("link", { name: "Read the CV" })
    for (const moment of ["twitch", "pssst", "hold", "back"]) {
      await until(page, moment)
      await expect(link).toHaveCount(1)
      await expect(link).toHaveAttribute("href", "/cv/")
      const tree = await split(page).ariaSnapshot()
      expect(tree).toContain('link "Read the CV"')
      expect(tree).not.toMatch(/pssst|hold me/)
      await expect(page.getByText(/pssst|hold me/)).toHaveCount(2)
      await expect(page.locator(".ui-split__hint")).toHaveAttribute("aria-hidden", "true")
      // On the cover itself: the closed notice about reduced motion has a status of its own (#520).
      await expect(
        page.locator(".cover").locator("[aria-live], [role='status'], [role='alert']")
      ).toHaveCount(0)
      await expect(whole(page)).not.toHaveAttribute("aria-label")
      // The link's text is its own too: the hint's words are beside it, not in it.
      await expect(whole(page)).toHaveText("Read the CV")
      await expect(whole(page)).toHaveRole("link")
      await page.clock.runFor(100)
    }
  })

  for (const moment of ["twitch", "pssst", "hold", "back"]) {
    test(`a press during ${moment} is a press at rest: the words are back at once, and it splits`, async ({
      page,
    }) => {
      await still(page)
      await until(page, moment)
      await page.clock.runFor(moment === "twitch" ? 100 : 300)
      expect(await hint(page)).toBe(moment)
      const box = await whole(page).boundingBox()
      if (!box) throw new Error("the pill has no box")
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      // The press itself ends it, before anything is measured: no animation, nothing left.
      await page.mouse.down()
      expect(await hint(page)).toBeNull()
      expect(await shown(page)).toEqual({ own: 1, words: [1, 1], overlay: "hidden" })
      expect(await label(page).evaluate((el) => el.getAttribute("style") ?? "")).toBe("")
      expect(await whole(page).evaluate((el) => el.getAttribute("style") ?? "")).toBe("")
      await expect(page.locator(".ui-split__gum")).toBeHidden()
      expect(
        await page.locator(".ui-split__hint").evaluate((el) => (el as HTMLElement).style.clipPath)
      ).toBe("")
      await page.mouse.up()
      // And it splits, as a click at rest does.
      await expect(split(page)).toHaveAttribute("data-state", "splitting")
      expect(await hint(page)).toBeNull()
    })
  }

  test("a held mouse strains during the words, Space splits, Enter follows the link", async ({
    page,
  }) => {
    await still(page)
    await until(page, "pssst")
    await page.clock.runFor(300)
    const box = await whole(page).boundingBox()
    if (!box) throw new Error("the pill has no box")
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.clock.runFor(400)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    expect(await hint(page)).toBeNull()
    await page.mouse.up()
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
    await page.keyboard.press("Escape")
    for (let step = 0; step < 100 && (await state(page)) !== "whole"; step++) {
      await page.clock.runFor(100)
    }
    // Space, during "hold me!".
    await until(page, "hold")
    await whole(page).focus()
    await page.keyboard.down("Space")
    expect(await hint(page)).toBeNull()
    await page.keyboard.up("Space")
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
    await page.keyboard.press("Escape")
    for (let step = 0; step < 100 && (await state(page)) !== "whole"; step++) {
      await page.clock.runFor(100)
    }
    // Enter, during a twitch.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await until(page, "twitch")
    await page.keyboard.press("Tab")
    await page.keyboard.press("Shift+Tab")
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/cv\/$/)
  })

  test("a press of no length during the words splits too", async ({ page }) => {
    await still(page)
    await until(page, "hold")
    await shortPress(page)
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
    expect(await hint(page)).toBeNull()
  })

  test("it does not wait for the visitor: input elsewhere moves neither the count nor the round", async ({
    page,
  }) => {
    await still(page)
    /** Everything a visitor does that is not a press on the pill. */
    const busy = async () => {
      await page.mouse.move(5 + Math.random() * 200, 5 + Math.random() * 200)
      await page.mouse.wheel(0, 40)
      await page.keyboard.press("ArrowDown")
      await page.mouse.click(8, 8)
    }
    // Busy through the whole wait, in steps far shorter than it: the first twitch still comes on
    // time, 3.6 s from the page (the clock was stopped at 1 s when it was rendered).
    let spent = 0
    while ((await hint(page)) !== "twitch") {
      await busy()
      await page.clock.runFor(100)
      spent += 100
      expect(spent).toBeLessThanOrEqual(3_700)
    }
    expect(spent).toBeGreaterThanOrEqual(3_500)
    // And busy through the round: every step of it comes, in order.
    const seen: (string | null)[] = []
    for (let more = 0; more < 12_000; more += 100) {
      await busy()
      await page.clock.runFor(100)
      const now = await hint(page)
      if (seen[seen.length - 1] !== now) seen.push(now)
    }
    expect(seen.filter((each) => each !== null)).toEqual([
      "twitch",
      "twitch",
      "pssst",
      "hold",
      "back",
    ])
    expect(await state(page)).toBe("whole")
  })

  test("not while the pair is open or moving, and again once it is a pill", async ({ page }) => {
    test.setTimeout(30_000)
    await still(page)
    await press(page)
    // A mouse resting on the pair holds it open: move it off, so it merges by itself.
    await page.mouse.move(5, 5)
    let twitched = false
    for (let spent = 0; spent < 40_000; spent += 100) {
      await page.clock.runFor(100)
      const [moment, now] = [await hint(page), await state(page)]
      if (moment !== null) {
        expect(now).toBe("whole")
        twitched = true
        break
      }
    }
    // The pair merged by itself, the pill is whole, and the hint came back.
    expect(twitched).toBe(true)
  })

  test("not while the document is hidden", async ({ page }) => {
    await still(page)
    const visibility = (value: "hidden" | "visible") =>
      page.evaluate((next) => {
        Object.defineProperty(document, "visibilityState", { value: next, configurable: true })
        document.dispatchEvent(new Event("visibilitychange"))
      }, value)
    await until(page, "pssst")
    await visibility("hidden")
    expect(await hint(page)).toBeNull()
    expect(await shown(page)).toEqual({ own: 1, words: [1, 1], overlay: "hidden" })
    for (let spent = 0; spent < 20_000; spent += 500) {
      await page.clock.runFor(500)
      expect(await hint(page)).toBeNull()
    }
    await visibility("visible")
    await until(page, "twitch")
  })

  test("not while the game runs", async ({ page }) => {
    await still(page, PATH + "?play=bot")
    for (let spent = 0; spent < 25_000; spent += 500) {
      await page.clock.runFor(500)
      expect(await hint(page)).toBeNull()
    }
  })

  test("on a phone the round says hold me! too: a finger strains the pill as a mouse does", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: "no-preference",
    })
    const page = await context.newPage()
    await still(page)
    const seen = new Set<string | null>()
    for (let spent = 0; spent < 30_000; spent += 100) {
      await page.clock.runFor(100)
      seen.add(await hint(page))
    }
    expect([...seen].sort()).toEqual(["back", "hold", "pssst", "twitch", null].sort())
    await context.close()
  })
})

test.describe("the hint with reduced motion", () => {
  test("it never starts: not a twitch, not a word", async ({ page }) => {
    await page.clock.install({ time: 0 })
    await page.goto(LAB)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await page.clock.pauseAt(1000)
    for (let spent = 0; spent < 40_000; spent += 1000) {
      await page.clock.runFor(1000)
      expect(await split(page).getAttribute("data-hint")).toBeNull()
    }
    await expect(page.locator(".ui-split__hint")).toHaveCSS("visibility", "hidden")
  })
})

test.describe("the hint without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("the pill is the one link, with only its own words", async ({ page }) => {
    await page.goto(PATH)
    await expect(whole(page)).toHaveText("Read the CV")
    await expect(page.locator(".ui-split__hint")).toHaveCount(0)
    await expect(page.getByText(/pssst|hold me/)).toHaveCount(0)
  })
})

test.describe("the hint's sound", () => {
  // A browser starts no sound before a gesture, so the hint makes none of its own: it creaks only
  // through a context that is already running, which a press on the pill leaves behind.
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  /** Counts the contexts made, and the creak's sawtooth oscillators started. */
  async function listen(page: Page) {
    await page.addInitScript(() => {
      const w = window as unknown as { __contexts: number; __creaks: number }
      w.__contexts = 0
      w.__creaks = 0
      const Real = window.AudioContext
      class Counted extends Real {
        constructor(...given: ConstructorParameters<typeof Real>) {
          super(...given)
          w.__contexts++
        }
        override createOscillator() {
          const oscillator = super.createOscillator()
          const start = oscillator.start.bind(oscillator)
          oscillator.start = (...given: Parameters<typeof start>) => {
            if (oscillator.type === "sawtooth") w.__creaks++
            return start(...given)
          }
          return oscillator
        }
      }
      window.AudioContext = Counted as typeof AudioContext
    })
  }
  const heard = (page: Page) =>
    page.evaluate(() => {
      const w = window as unknown as { __contexts: number; __creaks: number }
      return { contexts: w.__contexts, creaks: w.__creaks }
    })

  async function roundOf(page: Page) {
    await page.clock.runFor(1_000)
    for (let spent = 0; spent < 30_000; spent += 500) await page.clock.runFor(500)
  }

  test("a fresh load makes no context and no creak: it has had no gesture", async ({ page }) => {
    await listen(page)
    await page.clock.install({ time: 0 })
    await page.goto(PATH)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await page.clock.pauseAt(1000)
    await roundOf(page)
    expect(await heard(page)).toEqual({ contexts: 0, creaks: 0 })
  })

  test("after a press has started a context, the twitch creaks through it; with sound off, not", async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await listen(page)
    await page.clock.install({ time: 0 })
    await page.goto(PATH)
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await page.clock.pauseAt(1000)
    await press(page)
    const first = await heard(page)
    expect(first.contexts).toBe(1)
    await page.keyboard.press("Escape")
    for (
      let step = 0;
      step < 100 && (await split(page).getAttribute("data-state")) !== "whole";
      step++
    ) {
      await page.clock.runFor(100)
    }
    await roundOf(page)
    const after = await heard(page)
    expect(after.contexts).toBe(1)
    expect(after.creaks).toBeGreaterThanOrEqual(2)
    // Sound off: the same round is silent.
    await page.evaluate(() => localStorage.setItem("strm-sound", "0"))
    const quiet = after.creaks
    await roundOf(page)
    expect((await heard(page)).creaks).toBe(quiet)
  })
})

test.describe("a link for screen readers", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  // ADR 0018, #334: while the pill is whole the accessibility tree has one link, "Read the CV".
  // Enter follows it, and so does a click with no pointer event. Space and every pointer press
  // split, however short (amended 19 Dec 2026: a touchpad's tap is as short as a reader's
  // synthesized press, and visitors lost the split to the old 10 ms rule). Wide and 390.

  const pairNames = ["Boring, gimme some fun!", "noo, I really want to see your CV!"] as const

  async function assertWholeTree(page: Page) {
    await expect(page.getByRole("link", { name: "Read the CV" })).toHaveCount(1)
    await expect(page.getByRole("link", { name: "Read the CV" })).toHaveAttribute("href", "/cv/")
    await expect(page.getByRole("button", { name: "Read the CV" })).toHaveCount(0)
    for (const name of pairNames) {
      await expect(page.getByRole("link", { name })).toHaveCount(0)
    }
    const tree = await split(page).ariaSnapshot()
    expect(tree).toContain('link "Read the CV"')
    expect(tree).not.toContain("Boring, gimme some fun!")
    expect(tree).not.toContain("noo, I really want to see your CV!")
  }

  async function assertOpenTree(page: Page) {
    await expect(page.getByRole("link", { name: "Read the CV" })).toHaveCount(0)
    await expect(page.getByRole("link", { name: pairNames[0] })).toBeVisible()
    await expect(page.getByRole("link", { name: pairNames[1] })).toBeVisible()
    const tree = await split(page).ariaSnapshot()
    expect(tree).toContain(pairNames[0])
    expect(tree).toContain(pairNames[1])
  }

  for (const viewport of [
    { width: 1280, height: 820 },
    { width: 390, height: 844 },
  ] as const) {
    test.describe(`${viewport.width} wide`, () => {
      test.use({ viewport: { width: viewport.width, height: viewport.height } })

      test("the tree is one link while the pill is whole", async ({ page }) => {
        await open(page)
        await assertWholeTree(page)
      })

      test("Enter goes to the CV", async ({ page }) => {
        await open(page)
        await whole(page).focus()
        await page.keyboard.press("Enter")
        await expect(page).toHaveURL(/\/cv\/$/)
      })

      test("Space splits, and the pair is then in the tree", async ({ page }) => {
        await open(page)
        await whole(page).focus()
        await page.keyboard.press("Space")
        await expect(split(page)).toHaveAttribute("data-state", "split")
        await assertOpenTree(page)
      })

      test("a click splits, and the pair is then in the tree", async ({ page }) => {
        await open(page)
        await press(page)
        await expect(split(page)).toHaveAttribute("data-state", "split")
        await assertOpenTree(page)
      })

      test("a press of no length splits: a touchpad's tap is not lost", async ({ page }) => {
        await open(page)
        await shortPress(page)
        await expect(split(page)).toHaveAttribute("data-state", "split")
        await expect(page).toHaveURL(new RegExp(`${PATH}$`))
        await assertOpenTree(page)
      })

      test("a click with no preceding pointer event follows the link", async ({ page }) => {
        await open(page)
        await whole(page).evaluate((element) => (element as HTMLAnchorElement).click())
        await expect(page).toHaveURL(/\/cv\/$/)
      })

      test("after a press, a click with no pointer event still follows the link", async ({
        page,
      }) => {
        await open(page)
        await press(page)
        await expect(split(page)).toHaveAttribute("data-state", "split")
        // A press on a phone-wide screen drops the focus, and Escape works where the focus is: put
        // it on the pair. (Until 22 Dec the 3.5 s idle merge closed the pair inside this wait.)
        await fun(page).focus()
        await page.keyboard.press("Escape")
        await expect(split(page)).toHaveAttribute("data-state", "whole")
        await whole(page).evaluate((element) => (element as HTMLAnchorElement).click())
        await expect(page).toHaveURL(/\/cv\/$/)
      })
    })
  }
})

test.describe("the lab: stages, filter, only what applies", () => {
  const LAB = "/lab/split-pill/"
  test.use({ viewport: { width: 1440, height: 900 } })

  /** The settings on show: those of a group that is on show, and not hidden themselves. */
  const knobs = (page: Page) => page.locator(".lab__group:not([hidden]) .lab__knob:not([hidden])")
  const groupNames = (page: Page) =>
    page.locator(".lab__group:not([hidden]) > summary .lab__group-name").allTextContents()
  /** Opens every group, as a reader would one by one, to reach a setting in it. */
  const openAll = (page: Page) =>
    page.evaluate(() =>
      document
        .querySelectorAll<HTMLDetailsElement>(".lab__group")
        .forEach((group) => (group.open = true))
    )
  const motionSwitch = (page: Page) => page.locator(".lab__seg[aria-label='Motion']")
  const fresh = async (page: Page, query = "") => {
    await page.goto(LAB)
    await page.evaluate(() => localStorage.clear())
    await page.goto(LAB + query)
    await expect(page.locator(".lab__stagebtn").first()).toBeVisible()
  }

  test("it opens on Split with every group folded, and the panel fits the screen", async ({
    page,
  }) => {
    await fresh(page)
    await expect(motionSwitch(page).locator("input:checked")).toHaveValue("0")
    expect(
      await page.locator(".lab__group[open], .lab__more[open], .lab__drawer[open]").count()
    ).toBe(0)
    const height = () => page.locator("[data-lab-panel]").evaluate((el) => el.scrollHeight)
    expect(await height()).toBeLessThanOrEqual(900)
    expect(await groupNames(page)).toContain("Wind-up")
    expect(await groupNames(page)).not.toContain("Creak")
    // Each group says how many settings it shows now.
    await expect(
      page.locator(".lab__group", { hasText: "Pull" }).first().locator(".lab__count")
    ).toHaveText(/^\d+$/)
    await motionSwitch(page).getByText("Strain").click()
    expect(await height()).toBeLessThanOrEqual(900)
  })

  test("Strain shows its own line and only its own settings, and the address says so", async ({
    page,
  }) => {
    await fresh(page)
    await motionSwitch(page).getByText("Strain").click()
    await expect(page).toHaveURL(/[?&]motion=strain/)
    expect(await groupNames(page)).toEqual(["Pull in", "Hold", "Letting go", "Creak"])
    // The strain's stages: the wait, the wind-up, the pull in, the hold, the letting go.
    for (const name of [/^Wait, /, /^Wind-up, /, /^Pull in, /, /^Hold, /, /^Letting go, /]) {
      await expect(page.getByRole("button", { name }).first()).toBeVisible()
    }
    await expect(page.getByRole("button", { name: /^Snap, / })).toHaveCount(0)
    expect(await page.locator(".lab__stagebtn.is-moment").count()).toBeGreaterThan(2)
    await expect(page.locator(".lab__readout")).toContainText("the whole pill")
    await expect(page.locator(".lab__note.is-strain-only")).toBeVisible()
    await expect(page.getByRole("button", { name: "Replay" })).toBeHidden()
    // And back: the split's again, and the address is clear.
    await motionSwitch(page).getByText("Split").click()
    await expect(page).not.toHaveURL(/motion=/)
    expect(await groupNames(page)).toContain("Wind-up")
    await expect(page.locator(".lab__readout")).toContainText("snap")
  })

  test("?strain=<ms> and ?motion=strain open on Strain", async ({ page }) => {
    await page.goto(LAB + "?motion=strain")
    await expect(motionSwitch(page).locator("input:checked")).toHaveValue("1")
    await page.goto(LAB + "?strain=600")
    await expect(motionSwitch(page).locator("input:checked")).toHaveValue("1")
    await expect(split(page)).toHaveAttribute("data-state", "straining")
  })

  test("a stage opens its group, and a second tap folds it", async ({ page }) => {
    await fresh(page)
    const all = await knobs(page).count()
    const pull = page.getByRole("button", { name: /^Pull, \d+ to \d+ ms/ })
    // The strands' ticks have a lane of their own: the middle of the pull is the pull's.
    await pull.click()
    await expect(pull).toHaveAttribute("aria-pressed", "true")
    const some = await knobs(page).count()
    expect(some).toBeGreaterThan(0)
    expect(some).toBeLessThan(all)
    expect(await page.locator(".lab__group:not([hidden])[open]").count()).toBeGreaterThan(0)
    // Every visible setting's tooltip names the stage.
    for (const tip of await knobs(page).locator(".lab__stage-name").allTextContents()) {
      expect(tip).toContain("Pull")
    }
    await expect(page.locator(".lab__filter")).toHaveText("Settings of: Pull · Show all")
    await pull.click()
    await expect(page.locator(".lab__filter")).toBeHidden()
    expect(await page.locator(".lab__group[open]").count()).toBe(0)
    expect(await knobs(page).count()).toBe(all)
    // Show all clears it as well.
    await pull.click()
    await page.locator(".lab__filter").click()
    await expect(page.locator(".lab__filter")).toBeHidden()
    expect(await page.locator(".lab__group[open]").count()).toBe(0)
  })

  test("a row hides the column's settings, a column hides the row's", async ({ page }) => {
    await fresh(page)
    await openAll(page)
    await expect(page.locator("#lab-pull")).toBeVisible()
    await expect(page.locator("#lab-columnPull")).toBeHidden()
    await page.goto(LAB + "?column")
    await openAll(page)
    await expect(page.locator("#lab-columnPull")).toBeVisible()
    await expect(page.locator("#lab-pull")).toBeHidden()
  })

  test("each layout keeps its own record, and Copy JSON hands both over from the folded drawer", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await fresh(page)
    await openAll(page)
    const squeeze = page.locator("#lab-squeeze")
    const layout = page.locator(".lab__seg[aria-label='Layout']")
    await expect(squeeze).toBeVisible()
    const rowSqueeze = await squeeze.inputValue()
    await layout.getByText("Column").click()
    await expect(page.locator("#lab-columnPull")).toBeVisible()
    await expect(page.locator("#lab-pull")).toBeHidden()
    const columnSqueeze = await squeeze.inputValue()
    expect(columnSqueeze).not.toBe(rowSqueeze)
    const next = String(Number(columnSqueeze) === 10 ? 11 : 10)
    await squeeze.fill(next)
    await squeeze.dispatchEvent("input")
    await expect(squeeze).toHaveValue(next)
    await layout.getByText("Row").click()
    await expect(page.locator("#lab-pull")).toBeVisible()
    await expect(squeeze).toHaveValue(rowSqueeze)
    await layout.getByText("Column").click()
    await expect(squeeze).toHaveValue(next)
    const json = JSON.parse(await page.locator(".lab__json").inputValue()) as {
      row: { squeeze: number }
      column: { squeeze: number }
    }
    expect(json.row.squeeze).toBe(Number(rowSqueeze))
    expect(json.column.squeeze).toBe(Number(next))
    // The drawer is folded, and one press copies both records without opening it.
    await expect(page.locator(".lab__drawer")).not.toHaveAttribute("open", "")
    await page.getByRole("button", { name: "Copy JSON" }).click()
    await expect(page.locator(".lab__drawer")).not.toHaveAttribute("open", "")
    const copied = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as {
      row: { squeeze: number }
      column: { squeeze: number }
    }
    expect(copied.row.squeeze).toBe(Number(rowSqueeze))
    expect(copied.column.squeeze).toBe(Number(next))
    // Reset and the text are in the drawer.
    await expect(page.getByRole("button", { name: "Reset" })).toBeHidden()
    await page.locator(".lab__drawer > summary .lab__group-name").click()
    await expect(page.getByRole("button", { name: "Reset" })).toBeVisible()
    await expect(page.locator(".lab__json")).toBeVisible()
  })

  test("a moment on the stage bar sits at the thumb's centre for that time", async ({ page }) => {
    await page.goto(LAB)
    const tick = page.getByRole("button", { name: /^Snap, at \d+ ms/ })
    await expect(tick).toBeVisible()
    const at = Number(
      /(\d+) ms/.exec((await tick.locator(".lab__stage-tip").textContent()) ?? "")?.[1]
    )
    const scrub = page.locator(".lab__scrub")
    await scrub.evaluate((input, value) => {
      const range = input as HTMLInputElement
      range.value = String(value)
      range.dispatchEvent(new Event("input", { bubbles: true }))
    }, at)
    const [box, tickBox] = [await scrub.boundingBox(), await tick.boundingBox()]
    if (!box || !tickBox) throw new Error("no boxes")
    const thumb = await page
      .locator(".lab__scrubber")
      .evaluate((bar) => parseFloat(getComputedStyle(bar).getPropertyValue("--thumb")))
    const max = Number(await scrub.getAttribute("max"))
    const centre = box.x + thumb / 2 + (at / max) * (box.width - thumb)
    expect(Math.abs(tickBox.x + tickBox.width / 2 - centre)).toBeLessThan(2)
  })

  test("the strain's stages filter to their settings, and a reach of 0 hides the rest", async ({
    page,
  }) => {
    await fresh(page, "?motion=strain")
    const all = await knobs(page).count()
    const hold = page.getByRole("button", { name: /^Hold, \d+ to \d+ ms/ })
    await hold.click()
    // The hold's own: slip, jerks, tremble, and the creak's three.
    expect(await knobs(page).count()).toBe(6)
    for (const tip of await knobs(page).locator(".lab__stage-name").allTextContents()) {
      expect(tip).toContain("Hold")
    }
    await page.locator(".lab__filter").click()
    expect(await knobs(page).count()).toBe(all)
    await openAll(page)
    const reach = page.locator("#lab-strainReach")
    await expect(page.locator("#lab-strainSlip")).toBeVisible()
    await reach.fill("0")
    await reach.dispatchEvent("input")
    await expect(page.locator("#lab-strainSlip")).toBeHidden()
    await expect(page.locator("#lab-creakVolume")).toBeHidden()
    await reach.fill("0.85")
    await reach.dispatchEvent("input")
    await expect(page.locator("#lab-strainSlip")).toBeVisible()
    // No creak, no pitch and no roughness.
    const volume = page.locator("#lab-creakVolume")
    await volume.fill("0")
    await volume.dispatchEvent("input")
    await expect(page.locator("#lab-creakPitch")).toBeHidden()
    await expect(page.locator("#lab-creakRough")).toBeHidden()
  })

  test("scrubbing the strain's line holds the strain at that moment", async ({ page }) => {
    await fresh(page, "?motion=strain")
    const scrub = page.locator(".lab__scrub")
    const scrubTo = (value: number) =>
      scrub.evaluate((input, at) => {
        const range = input as HTMLInputElement
        range.value = String(at)
        range.dispatchEvent(new Event("input", { bubbles: true }))
      }, value)
    // In the wait, the whole pill: held for no time at all.
    await scrubTo(60)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    expect(Number(await split(page).getAttribute("data-moment"))).toBe(0)
    await scrubTo(1500)
    await expect(split(page)).toHaveAttribute("data-state", "straining")
    const late = Number(await split(page).getAttribute("data-moment"))
    expect(late).toBeGreaterThan(250)
    await expect(page.locator(".lab__readout")).toContainText("1500 /")
    // Frozen: it does not move; and a setting moved at that point of the line redraws it.
    await page.waitForTimeout(300)
    expect(Number(await split(page).getAttribute("data-moment"))).toBe(late)
    await scrubTo(400)
    const early = Number(await split(page).getAttribute("data-moment"))
    expect(early).toBeLessThan(late)
    // Tear lets go on the pill: the split plays on from the playhead, to the pair.
    await page.getByRole("button", { name: "Tear" }).click()
    await expect(split(page)).toHaveAttribute("data-state", /splitting|split/)
    expect(Number(await split(page).getAttribute("data-moment"))).toBeGreaterThanOrEqual(early)
  })

  test("show mode: the panel is put away, a bar keeps the controls, Panel brings it back", async ({
    page,
  }) => {
    await fresh(page, "?show")
    await expect(page.locator("[data-lab-panel]")).toBeHidden()
    const bar = page.locator("[data-lab-bar]")
    await expect(bar).toBeVisible()
    await expect(bar.locator(".lab__scrub")).toBeVisible()
    await expect(bar.locator(".lab__seg[aria-label='Motion']")).toBeVisible()
    await expect(bar.getByRole("button", { name: "Replay" })).toBeVisible()
    // The pill has the page: the bar is under it, and does not cover it.
    const [pill, strip] = [await split(page).boundingBox(), await bar.boundingBox()]
    expect(pill && strip && pill.y + pill.height < strip.y).toBe(true)
    // A stage names itself and does not filter: there is no panel.
    await bar.getByRole("button", { name: /^Pull, \d+ to \d+ ms$/ }).click()
    await expect(page.locator(".lab__filter")).toBeHidden()
    // The motion switch is in the bar too, and the address keeps both.
    await bar.locator(".lab__seg[aria-label='Motion']").getByText("Strain").click()
    await expect(page).toHaveURL(/show/)
    await expect(page).toHaveURL(/motion=strain/)
    await expect(bar.getByRole("button", { name: "Tear" })).toBeVisible()
    await bar.getByRole("button", { name: "Panel", exact: true }).click()
    await expect(page.locator("[data-lab-panel]")).toBeVisible()
    await expect(bar).toBeHidden()
    await expect(page).not.toHaveURL(/show/)
    await expect(page).toHaveURL(/motion=strain/)
    // The Show button is back in the panel.
    await page.getByRole("button", { name: "Show", exact: true }).click()
    await expect(page).toHaveURL(/show/)
    await expect(page.locator("[data-lab-panel]")).toBeHidden()
  })

  test.describe("with motion", () => {
    test.use({ contextOptions: { reducedMotion: "no-preference" } })

    test("Hold keeps the strain on and the thumb follows; a slider applies at once; Off lets go", async ({
      page,
    }) => {
      await fresh(page, "?motion=strain")
      await expect(split(page)).toHaveAttribute("data-state", "whole")
      const toggle = page.locator(".lab__seg[aria-label='Hold the strain']")
      const thumb = async () => Number(await page.locator(".lab__scrub").inputValue())
      expect(await thumb()).toBe(0)
      await toggle.getByText("Hold").click()
      await expect(split(page)).toHaveAttribute("data-state", "straining")
      await expect(page.locator(".lab__readout")).toContainText("holding")
      // It runs on: the thumb moves along the line with the time held.
      await page.waitForTimeout(600)
      expect(await thumb()).toBeGreaterThan(300)
      await openAll(page)
      const reach = page.locator("#lab-strainReach")
      await reach.fill("0.3")
      await reach.dispatchEvent("input")
      await page.waitForTimeout(900)
      await expect(split(page)).toHaveAttribute("data-state", "straining")
      const low = Number(await split(page).getAttribute("data-moment"))
      expect(low).toBeLessThan(400)
      await reach.fill("0.95")
      await reach.dispatchEvent("input")
      await expect
        .poll(async () => Number(await split(page).getAttribute("data-moment")))
        .toBeGreaterThan(low + 30)
      await toggle.getByText("Off").click()
      await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 3_000 })
    })

    test("Tear ends in the pair open", async ({ page }) => {
      await fresh(page, "?motion=strain")
      await page.locator(".lab__seg[aria-label='Hold the strain']").getByText("Hold").click()
      await expect(split(page)).toHaveAttribute("data-state", "straining")
      await page.waitForTimeout(500)
      await page.getByRole("button", { name: "Tear" }).click()
      await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
      await expect(fun(page)).toBeVisible()
    })

    test("?strain=<ms> holds that moment of the strain, and &after= the tear that follows", async ({
      page,
    }) => {
      await page.goto(LAB + "?strain=600")
      await expect(split(page)).toHaveAttribute("data-state", "straining")
      const moment = Number(await split(page).getAttribute("data-moment"))
      expect(moment).toBeGreaterThan(250)
      // Frozen: it does not move.
      await page.waitForTimeout(300)
      expect(Number(await split(page).getAttribute("data-moment"))).toBe(moment)
      await page.goto(LAB + "?strain=600&after=40")
      await expect(split(page)).toHaveAttribute("data-state", "splitting")
      expect(Number(await split(page).getAttribute("data-moment"))).toBe(moment + 40)
    })

    test.describe("the stage's switches for the split and the strain", () => {
      const pressPill = async (page: Page, ms: number) => {
        const box = await split(page).locator(".ui-split__whole").boundingBox()
        if (!box) throw new Error("the pill has no box")
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.mouse.down()
        await page.waitForTimeout(ms)
      }
      const toggleOf = (page: Page, name: "split" | "strain") =>
        page.locator(`.lab__seg[aria-label='The ${name} on a press']`)

      test("both are on at first, and ?off=split opens with that one off", async ({ page }) => {
        await page.goto(LAB)
        await expect(toggleOf(page, "split").locator("input:checked")).toHaveValue("0")
        await expect(toggleOf(page, "strain").locator("input:checked")).toHaveValue("0")
        await page.goto(LAB + "?off=split")
        await expect(toggleOf(page, "split").locator("input:checked")).toHaveValue("1")
        await expect(toggleOf(page, "strain").locator("input:checked")).toHaveValue("0")
        await toggleOf(page, "strain").getByText("Off").click()
        await expect(page).toHaveURL(/off=split,strain/)
        // It stays through the other switches.
        await page.getByRole("button", { name: "Show", exact: true }).click()
        await expect(page).toHaveURL(/off=split,strain/)
      })

      test("strain off: a held mouse does not strain, and the click still tears", async ({
        page,
      }) => {
        await page.goto(LAB + "?off=strain")
        await pressPill(page, 700)
        await expect(split(page)).toHaveAttribute("data-state", "whole")
        await page.mouse.up()
        await expect(split(page)).toHaveAttribute("data-state", /splitting|split/)
        await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
      })

      test("split off: a held mouse strains, and letting go on the pill eases back, no pair", async ({
        page,
      }) => {
        await page.goto(LAB + "?off=split")
        await pressPill(page, 700)
        await expect(split(page)).toHaveAttribute("data-state", "straining")
        await page.mouse.up()
        await expect(split(page)).not.toHaveAttribute("data-state", "split")
        await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 4_000 })
        await expect(page).toHaveURL(/\/lab\/split-pill\//)
        expect(await parts(page).evaluate((element) => (element as HTMLElement).inert)).toBe(true)
        // A quick click does nothing either, and does not leave the lab.
        await whole(page).click()
        await page.waitForTimeout(500)
        await expect(split(page)).toHaveAttribute("data-state", "whole")
        await expect(page).toHaveURL(/\/lab\/split-pill\//)
      })

      test("both off: a plain pill that does nothing on a press", async ({ page }) => {
        await page.goto(LAB + "?off=split,strain")
        await pressPill(page, 700)
        await expect(split(page)).toHaveAttribute("data-state", "whole")
        await page.mouse.up()
        await page.waitForTimeout(400)
        await expect(split(page)).toHaveAttribute("data-state", "whole")
        await whole(page).click()
        await page.waitForTimeout(400)
        await expect(split(page)).toHaveAttribute("data-state", "whole")
        await expect(page).toHaveURL(/\/lab\/split-pill\//)
        // The panel's own controls still play a motion on purpose.
        await page.getByRole("button", { name: "Replay" }).click()
        await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 6_000 })
      })
    })

    test.describe("the hint", () => {
      const toggleOf = (page: Page) =>
        page.locator(".lab__seg[aria-label='The hint while the pill is whole']")

      test("it is the third motion: its own line, its own settings, and the address says so", async ({
        page,
      }) => {
        await fresh(page)
        await motionSwitch(page).getByText("Hint").click()
        await expect(page).toHaveURL(/[?&]motion=hint/)
        expect(await groupNames(page)).toEqual(["Wait", "Twitch", "Words", "Back", "Creak"])
        for (const name of [/^Wait, /, /^Twitch, /, /^pssst…, /, /^hold me!, /, /^Back, /]) {
          await expect(page.getByRole("button", { name }).first()).toBeVisible()
        }
        await expect(page.getByRole("button", { name: /^Twitch, / })).toHaveCount(2)
        await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible()
        await expect(page.getByRole("button", { name: "Replay" })).toBeHidden()
        expect(
          await page.locator("[data-lab-panel]").evaluate((el) => el.scrollHeight)
        ).toBeLessThanOrEqual(900)
        // Each setting is on a stage, and a stage shows its own.
        await page
          .getByRole("button", { name: /^Twitch, / })
          .first()
          .click()
        await expect(page.locator(".lab__filter")).toContainText("Twitch")
        expect(await knobs(page).count()).toBe(3)
        await page.locator(".lab__filter").click()
        await motionSwitch(page).getByText("Split").click()
        await expect(page).not.toHaveURL(/motion=/)
        await page.goto(LAB + "?motion=hint")
        await expect(motionSwitch(page).locator("input:checked")).toHaveValue("2")
      })

      test("?hint=<ms> holds that moment, and the scrubber holds any other", async ({ page }) => {
        await fresh(page, "?hint=10500")
        await expect(split(page)).toHaveAttribute("data-hint", "hold")
        await expect(split(page)).toHaveAttribute("data-state", "whole")
        await expect(page.locator(".lab__readout")).toHaveText(/^10500 \/ \d+ ms · hold me!$/)
        const scrub = page.locator(".lab__scrub")
        const to = async (ms: number) => {
          await scrub.evaluate((el, value) => {
            ;(el as HTMLInputElement).value = String(value)
            el.dispatchEvent(new Event("input", { bubbles: true }))
          }, ms)
        }
        await to(3900)
        await expect(split(page)).toHaveAttribute("data-hint", "twitch")
        await expect(page.locator(".ui-split__gum")).toBeVisible()
        await to(100)
        expect(await split(page).getAttribute("data-hint")).toBeNull()
        // A slider keeps the moment.
        await to(10500)
        await expect(split(page)).toHaveAttribute("data-hint", "hold")
        await page.evaluate(() => {
          const group = document.querySelector<HTMLDetailsElement>(".lab__group:not([hidden])")
          if (group) group.open = true
        })
        await expect(page.getByLabel("hold me! after")).toBeHidden()
      })

      test("Play runs one round now, without its wait", async ({ page }) => {
        test.setTimeout(30_000)
        await fresh(page, "?motion=hint&off=hint")
        await page.getByRole("button", { name: "Play", exact: true }).click()
        await expect(split(page)).toHaveAttribute("data-hint", "twitch", { timeout: 2_000 })
        await expect(split(page)).toHaveAttribute("data-state", "whole")
        await expect(page.locator(".lab__readout")).toContainText("Twitch")
      })

      test("the stage's third switch: ?off=hint opens it off, and nothing starts by itself", async ({
        page,
      }) => {
        await page.clock.install({ time: 0 })
        await fresh(page, "?set=hintWait:1000&off=hint")
        await expect(toggleOf(page).locator("input:checked")).toHaveValue("1")
        await page.clock.pauseAt(1000)
        await page.clock.runFor(8_000)
        expect(await split(page).getAttribute("data-hint")).toBeNull()
        await toggleOf(page).getByText("On").click()
        await expect(page).not.toHaveURL(/off=/)
        for (let spent = 0; spent < 8_000; spent += 100) {
          if ((await split(page).getAttribute("data-hint")) === "twitch") return
          await page.clock.runFor(100)
        }
        throw new Error("the pill did not twitch with the hint on")
      })

      test("a set from before the hint loads, and the hint's settings are in the JSON", async ({
        page,
      }) => {
        await page.goto(LAB)
        await page.evaluate(() =>
          localStorage.setItem("strm-lab-split-pill", JSON.stringify({ row: { squeeze: 10 } }))
        )
        await page.goto(LAB)
        const json = await page.locator(".lab__json").inputValue()
        const set = JSON.parse(json) as {
          row: Record<string, number>
          column: Record<string, number>
        }
        expect(set.row.squeeze).toBe(10)
        for (const layout of [set.row, set.column]) {
          expect(layout.hintWait).toBe(3600)
          expect(layout.hintTwitches).toBe(2)
          expect(layout.hintStay).toBe(4000)
        }
      })
    })
  })
})
