import { expect, test, type Page } from "@playwright/test"

// The pill that splits (ADR 0016, #305), on the cover of a local build, where `splitsPill` is on.
// Production keeps the plain link (seo.spec.ts). The suite asks for reduced motion by default;
// the motion's own tests opt back in.

const PATH = "/cover/"

const split = (page: Page) => page.locator("[data-split]")
const whole = (page: Page) => page.locator(".ui-split__whole")
const parts = (page: Page) => page.locator(".ui-split__parts")
const fun = (page: Page) => page.locator(".ui-split__parts .ui-pill:not(.is-quiet)")
const cv = (page: Page) => page.locator(".ui-split__parts .ui-pill.is-quiet")

async function open(page: Page) {
  await page.goto(PATH)
  await expect(split(page)).toHaveAttribute("data-state", "whole")
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("it is the one link to the CV, and the pair is not there", async ({ page }) => {
    await page.goto(PATH)
    await expect(whole(page)).toHaveAttribute("href", "/cv/")
    await expect(whole(page)).toHaveText("Read the CV")
    await expect(parts(page)).toBeHidden()
  })
})

test.describe("with reduced motion", () => {
  test("a press shows the pair at once, focus on its first button", async ({ page }) => {
    await open(page)
    await expect(whole(page)).toHaveAttribute("role", "button")
    await expect(whole(page)).toHaveAttribute("aria-expanded", "false")
    await whole(page).click()
    await expect(split(page)).toHaveAttribute("data-state", "split")
    await expect(whole(page)).toHaveAttribute("aria-expanded", "true")
    await expect(fun(page)).toHaveText("Boring, gimme some fun!")
    await expect(fun(page)).toHaveAttribute("href", "/play/")
    await expect(cv(page)).toHaveText("noo, I really want to see your CV!")
    await expect(cv(page)).toHaveAttribute("href", "/cv/")
    await expect(fun(page)).toBeFocused()
    await expect(page.locator(".ui-split__gum")).toBeHidden()
  })

  test("the keyboard opens it, Escape closes it, focus follows", async ({ page }) => {
    await open(page)
    await whole(page).focus()
    await page.keyboard.press("Enter")
    await expect(split(page)).toHaveAttribute("data-state", "split")
    await expect(fun(page)).toBeFocused()
    await page.keyboard.press("Tab")
    await expect(cv(page)).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await expect(whole(page)).toBeFocused()
  })

  test("the quiet pill goes to the CV", async ({ page }) => {
    await open(page)
    await whole(page).click()
    await cv(page).click()
    await expect(page).toHaveURL(/\/cv\/$/)
  })
})

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test("the pair takes presses once it stands, before the motion has ended", async ({ page }) => {
    await open(page)
    await whole(page).click()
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
    await whole(page).click()
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 5_000 })
    await expect(page.locator(".ui-split__gum")).toBeHidden()
    await expect(fun(page)).toBeVisible()
    await expect(cv(page)).toBeVisible()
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
    await whole(page).click()
    // Without a column's geometry there would be no gum: the pair would take the pill's place.
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
    await expect(page.locator(".ui-split__gum")).toBeVisible()
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 5_000 })
    // Off the pills: a hovered pill is nudged sideways.
    await page.mouse.move(5, 5)
    const boxes = async () => [await fun(page).boundingBox(), await cv(page).boundingBox()]
    // The nudge goes back with a transition.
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
  })

  test("hanging from the top, the pill rests where the upper pill will", async ({ page }) => {
    // The lab, with the setting the cover does not use yet (#324).
    await page.goto("/lab/split-pill/?set=columnHang:1")
    await expect(split(page)).toHaveAttribute("data-state", "whole")
    await expect(split(page)).toHaveClass(/is-hanging/)
    await page.mouse.move(5, 5)
    const [pill, upper] = [await whole(page).boundingBox(), await fun(page).boundingBox()]
    if (!pill || !upper) throw new Error("the pill or the pair has no box")
    expect(Math.abs(pill.y - upper.y)).toBeLessThan(1)
    await whole(page).click()
    await expect(page.locator(".ui-split__gum")).toBeVisible()
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 5_000 })
  })
})

test.describe("the idle merge", () => {
  // The default: the pair merges by itself 3.5 s after it can be pressed, with no input.
  test("the pair merges by itself, and input starts the count again", async ({ page }) => {
    test.setTimeout(30_000)
    await open(page)
    await whole(page).click()
    await expect(split(page)).toHaveAttribute("data-state", "split")
    // Keep it alive with input for longer than the delay.
    for (let step = 0; step < 6; step++) {
      await page.waitForTimeout(1_000)
      await page.mouse.move(10 + step * 20, 300)
    }
    await expect(split(page)).toHaveAttribute("data-state", "split")
    // Then leave it alone.
    await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 8_000 })
  })

  test.describe("with motion", () => {
    test.use({ contextOptions: { reducedMotion: "no-preference" } })

    test("it merges by itself after the motion, through the merge", async ({ page }) => {
      test.setTimeout(30_000)
      await open(page)
      await whole(page).click()
      await expect(split(page)).toHaveAttribute("data-state", "merging", { timeout: 15_000 })
      await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 5_000 })
    })
  })
})
