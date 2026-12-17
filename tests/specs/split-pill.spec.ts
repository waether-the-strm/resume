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

/** A real pointer press lasts tens of milliseconds. Playwright's default click can be shorter
 *  than the 10 ms threshold that treats a synthesized reader press as the link. */
const press = (page: Page) => whole(page).click({ delay: 50 })

/** VoiceOver and TalkBack dispatch pointerdown, pointerup and click in one task. */
async function synthesizedPress(page: Page) {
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
    await expect(whole(page)).toHaveRole("link")
    await expect(whole(page)).not.toHaveAttribute("role", "button")
    await expect(whole(page)).not.toHaveAttribute("aria-expanded")
    await press(page)
    await expect(split(page)).toHaveAttribute("data-state", "split")
    await expect(fun(page)).toHaveText("Boring, gimme some fun!")
    await expect(fun(page)).toHaveAttribute("href", "/play/")
    await expect(cv(page)).toHaveText("noo, I really want to see your CV!")
    await expect(cv(page)).toHaveAttribute("href", "/cv/")
    await expect(fun(page)).toBeFocused()
    await expect(page.locator(".ui-split__gum")).toBeHidden()
  })

  test("Space opens it, Escape closes it, focus follows", async ({ page }) => {
    await open(page)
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
    await open(page)
    await whole(page).focus()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/cv\/$/)
  })

  test("on a wide screen the pill stays between the two it becomes", async ({ page }) => {
    await open(page)
    await expect(split(page)).not.toHaveClass(/is-hanging/)
  })

  test("the quiet pill goes to the CV", async ({ page }) => {
    await open(page)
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
    test.setTimeout(20_000)
    await open(page)
    await press(page)
    await expect(split(page)).toHaveAttribute("data-state", "splitting")
    // The click focuses the pill. Once the pair can be pressed, that focus is gone, and the
    // idle merge is not held off by :focus-visible.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const root = document.querySelector("[data-split]")
          const active = document.activeElement
          return !root || !active || !root.contains(active)
        })
      )
      .toBe(true)
    await expect(fun(page)).not.toBeFocused()
    await expect(cv(page)).not.toBeFocused()
    await expect(whole(page)).not.toBeFocused()
    // The open lands first: the wait to merge starts at the rest, not before.
    await expect(split(page)).toHaveAttribute("data-state", "split", { timeout: 5_000 })
    await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 8_000 })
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
  // The default: the pair merges by itself 3.5 s after it can be pressed, with no input.
  test("the pair merges by itself, and input starts the count again", async ({ page }) => {
    test.setTimeout(30_000)
    await open(page)
    await press(page)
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
      await press(page)
      await expect(split(page)).toHaveAttribute("data-state", "merging", { timeout: 15_000 })
      await expect(split(page)).toHaveAttribute("data-state", "whole", { timeout: 5_000 })
    })
  })
})

test.describe("a link for screen readers", () => {
  // ADR 0018, #334: while the pill is whole the accessibility tree has one link, "Read the CV".
  // Enter follows it. Space and a pointer press that lasts split. A synthesized reader press
  // and a click with no pointer event follow the link. Wide and 390, as the issue asks.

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

      test("a synthesized reader press follows the link", async ({ page }) => {
        await open(page)
        await synthesizedPress(page)
        await expect(page).toHaveURL(/\/cv\/$/)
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
        await page.keyboard.press("Escape")
        await expect(split(page)).toHaveAttribute("data-state", "whole")
        await whole(page).evaluate((element) => (element as HTMLAnchorElement).click())
        await expect(page).toHaveURL(/\/cv\/$/)
      })
    })
  }
})

test.describe("the lab: stages, filter, only what applies", () => {
  const knobs = (page: Page) => page.locator(".lab__knob:not([hidden])")

  test("a stage filters the settings, and Show all brings them back", async ({ page }) => {
    await page.goto("/lab/split-pill/")
    await expect(page.locator(".lab__stagebtn").first()).toBeVisible()
    const all = await knobs(page).count()
    const pull = page.getByRole("button", { name: /^Pull, \d+ to \d+ ms/ })
    // The strands' ticks have a lane of their own: the middle of the pull is the pull's.
    await pull.click()
    await expect(pull).toHaveAttribute("aria-pressed", "true")
    const some = await knobs(page).count()
    expect(some).toBeGreaterThan(0)
    expect(some).toBeLessThan(all)
    // Every visible setting's tooltip names the stage.
    for (const tip of await knobs(page).locator(".lab__stage-name").allTextContents()) {
      expect(tip).toContain("Pull")
    }
    await expect(page.locator(".lab__filter")).toHaveText("Settings of: Pull · Show all")
    await page.locator(".lab__filter").click()
    await expect(page.locator(".lab__filter")).toBeHidden()
    expect(await knobs(page).count()).toBe(all)
  })

  test("a row hides the column's settings, a column hides the row's", async ({ page }) => {
    await page.goto("/lab/split-pill/")
    await expect(page.locator("#lab-pull")).toBeVisible()
    await expect(page.locator("#lab-columnPull")).toBeHidden()
    await page.goto("/lab/split-pill/?column")
    await expect(page.locator("#lab-columnPull")).toBeVisible()
    await expect(page.locator("#lab-pull")).toBeHidden()
  })

  test("each layout keeps its own record, and Copy JSON hands both over", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await page.goto("/lab/split-pill/")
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
    await page.getByRole("button", { name: "Copy JSON" }).click()
    const copied = JSON.parse(await page.evaluate(() => navigator.clipboard.readText())) as {
      row: { squeeze: number }
      column: { squeeze: number }
    }
    expect(copied.row.squeeze).toBe(Number(rowSqueeze))
    expect(copied.column.squeeze).toBe(Number(next))
  })

  test("a moment on the stage bar sits at the thumb's centre for that time", async ({ page }) => {
    await page.goto("/lab/split-pill/")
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
})
