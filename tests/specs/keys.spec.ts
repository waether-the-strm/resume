import { expect, test, type Page } from "@playwright/test"

// The arrow keys in the corner, the rail's axis and the tldr double arrow (#235). The tour is
// what shows them, so motion is allowed here.
test.use({ contextOptions: { reducedMotion: "no-preference" } })

async function tourOn(page: Page, path = "/") {
  await page.goto(path)
  await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
  await expect(page.locator(".ui-keys")).toBeVisible()
}

// A key stays lit for a fifth of a second, shorter than the polling of an assertion. So a
// watcher records every time the class goes on, and the test asks it afterwards.
async function watchLit(page: Page) {
  await page.evaluate(() => {
    const seen: Record<string, number> = { up: 0, down: 0 }
    ;(window as unknown as { lit: typeof seen }).lit = seen
    for (const name of ["up", "down"]) {
      const key = document.querySelector(`.ui-keys__key--${name}`)!
      new MutationObserver(() => {
        if (key.classList.contains("is-pressed")) seen[name]!++
      }).observe(key, { attributes: true, attributeFilter: ["class"] })
    }
  })
}
const lit = (page: Page, name: "up" | "down") =>
  page.evaluate((n) => (window as unknown as { lit: Record<string, number> }).lit[n]!, name)

const scrollY = (page: Page) => page.evaluate(() => window.scrollY)

test.describe("the arrow keys at 1280", () => {
  test.use({ viewport: { width: 1280, height: 820 } })

  test("stand in the bottom right corner, level with the blob, bright and a fixed size", async ({
    page,
  }) => {
    await tourOn(page)
    const keys = page.locator(".ui-keys")
    const at = async () =>
      page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        const keys = box(".ui-keys")
        const blob = box(".ui-blob")
        return {
          keysBottom: keys.bottom,
          blobBottom: blob.bottom,
          keysRight: keys.right,
          keysWidth: keys.width,
          keysHeight: keys.height,
          width: innerWidth,
          opacity: getComputedStyle(document.querySelector(".ui-keys")!).opacity,
          blobRight: blob.right,
        }
      })
    const before = await at()
    expect(Math.abs(before.keysBottom - before.blobBottom)).toBeLessThan(0.5)
    expect(before.width - before.keysRight).toBe(40)
    expect(before.blobRight).toBeLessThan(before.keysRight - before.keysWidth)
    expect(before.opacity).toBe("1")
    // The blob opens to its menu and grows; the keys do not take their size from it.
    await page.locator(".ui-blob__title").click()
    await expect(page.locator(".ui-blob")).toHaveClass(/is-open/)
    const open = await at()
    expect(open.keysWidth).toBe(before.keysWidth)
    expect(open.keysHeight).toBe(before.keysHeight)
    expect(open.opacity).toBe("1")
    await expect(keys.locator("button")).toHaveCount(2)
  })

  test("a click steps the tour, and lights the key", async ({ page }) => {
    await tourOn(page)
    expect(await scrollY(page)).toBe(0)
    await watchLit(page)
    const down = page.locator(".ui-keys__key--down")
    await down.click()
    expect(await lit(page, "down")).toBeGreaterThan(0)
    await expect.poll(() => scrollY(page)).toBeGreaterThan(50)
    const first = await scrollY(page)
    await expect(page.locator(".ui-keys__key--up")).toBeEnabled()
    await page.locator(".ui-keys__key--up").click()
    await expect.poll(() => scrollY(page)).toBeLessThan(first)
  })

  test("pressing a key on the keyboard lights the matching key, and a wheel turn does too", async ({
    page,
  }) => {
    await tourOn(page)
    await watchLit(page)
    await page.keyboard.press("ArrowDown")
    expect(await lit(page, "down")).toBe(1)
    expect(await lit(page, "up")).toBe(0)
    // Lit means the accent: the fill differs from a key at rest.
    const pressed = page.locator(".ui-keys__key--down")
    await page.keyboard.down("ArrowDown")
    await expect(pressed).toHaveCSS("background-color", /.+/)
    await page.keyboard.up("ArrowDown")
    await expect.poll(() => scrollY(page)).toBeGreaterThan(50)
    await page.keyboard.press("ArrowUp")
    expect(await lit(page, "up")).toBeGreaterThan(0)
    await page.mouse.move(640, 400)
    const before = await lit(page, "down")
    await page.waitForTimeout(400)
    await page.mouse.wheel(0, 120)
    await expect.poll(() => lit(page, "down")).toBeGreaterThan(before)
  })

  test("a lit key is in the accent, and goes back to rest", async ({ page }) => {
    await tourOn(page)
    const down = page.locator(".ui-keys__key--down")
    const rest = await down.evaluate((el) => getComputedStyle(el).backgroundColor)
    await down.evaluate((el) => el.classList.add("is-pressed"))
    await expect
      .poll(() => down.evaluate((el) => getComputedStyle(el).backgroundColor))
      .not.toBe(rest)
    await down.evaluate((el) => el.classList.remove("is-pressed"))
    await expect.poll(() => down.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(rest)
  })

  test("fade out while the blob is folded to one row, and return when it unfolds", async ({
    page,
  }) => {
    await tourOn(page)
    const keys = page.locator(".ui-keys")
    const blob = page.locator(".ui-blob")
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(blob).toHaveClass(/is-slim/)
    await expect(keys).toBeHidden()
    await expect(keys).toHaveClass(/is-away/)
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(blob).not.toHaveClass(/is-slim/)
    await expect(keys).toBeVisible()
    await expect(keys).not.toHaveClass(/is-away/)
    await expect.poll(() => keys.evaluate((el) => getComputedStyle(el).opacity)).toBe("1")
  })

  test("the blob keeps its corners: 22px closed, the panel radius open", async ({ page }) => {
    await tourOn(page)
    const radius = () =>
      page.locator(".ui-blob").evaluate((el) => {
        const style = getComputedStyle(el)
        return [
          style.borderTopLeftRadius,
          style.borderTopRightRadius,
          style.borderBottomLeftRadius,
          style.borderBottomRightRadius,
        ]
      })
    expect(await radius()).toEqual(["22px", "22px", "22px", "22px"])
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(page.locator(".ui-blob")).toHaveClass(/is-slim/)
    expect(await radius()).toEqual(["22px", "22px", "22px", "22px"])
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.locator(".ui-blob__title").click()
    await expect(page.locator(".ui-blob")).toHaveClass(/is-open/)
    const panel = await page.evaluate(() => {
      const probe = document.createElement("i")
      probe.style.borderTopLeftRadius = "var(--radius-panel)"
      document.body.append(probe)
      const value = getComputedStyle(probe).borderTopLeftRadius
      probe.remove()
      return value
    })
    await expect.poll(async () => (await radius())[0]).toBe(panel)
  })

  test("the page has no mouse hint", async ({ page }) => {
    await tourOn(page)
    await expect(page.locator(".ui-hint")).toHaveCount(0)
  })
})

test.describe("the rail's axis and the tldr double arrow", () => {
  test.use({ viewport: { width: 1280, height: 820 } })

  test("the arrows' points and the dots are on one axis within 0.5px", async ({ page }) => {
    await tourOn(page)
    await expect(page.locator(".ui-rail")).toBeVisible()
    const axes = await page.evaluate(() => {
      const centre = (el: Element) => {
        const r = el.getBoundingClientRect()
        return r.left + r.width / 2
      }
      // The arrow is a box inside the button, ending `padding-right` from its edge. The skip
      // link draws its two chevrons as pseudo-elements, `right` from its edge.
      const arrow = (button: Element) => {
        const box = button.getBoundingClientRect()
        const pad = Number.parseFloat(getComputedStyle(button).paddingRight)
        const size = Number.parseFloat(getComputedStyle(button, "::before").width)
        return box.right - pad - size / 2
      }
      const skip = document.querySelector(".ui-rail__skip")!
      const skipBox = skip.getBoundingClientRect()
      const skipStyle = getComputedStyle(skip, "::before")
      return {
        dots: [...document.querySelectorAll(".ui-rail__dot")].map(centre),
        arrows: [...document.querySelectorAll("button.ui-rail__arrow")].map(arrow),
        skip: [
          skipBox.right -
            Number.parseFloat(skipStyle.right) -
            Number.parseFloat(skipStyle.width) / 2,
        ],
      }
    })
    expect(axes.dots.length).toBe(8)
    expect(axes.arrows.length).toBe(2)
    for (const x of [...axes.arrows, ...axes.skip]) {
      expect(Math.abs(x - axes.dots[0]!)).toBeLessThanOrEqual(0.5)
    }
    for (const x of axes.dots) expect(Math.abs(x - axes.dots[0]!)).toBeLessThanOrEqual(0.5)
  })

  test("tldr sits under the rail, goes to the card, and says so on hover and focus", async ({
    page,
  }) => {
    await tourOn(page)
    const skip = page.locator(".ui-rail__skip")
    const next = page.locator('.ui-rail__arrow[data-dir="1"]')
    await expect(skip).toBeVisible()
    await expect(skip).toHaveAttribute("href", "#jan")
    expect(await skip.getAttribute("aria-label")).toContain("tldr")
    const [skipBox, nextBox] = await Promise.all([skip.boundingBox(), next.boundingBox()])
    expect(skipBox!.y).toBeGreaterThanOrEqual(nextBox!.y + nextBox!.height - 1)
    const label = skip.locator(".ui-rail__label")
    await expect(label).toHaveText("tldr · about me & contact")
    await expect(label).toHaveCSS("opacity", "0")
    await skip.hover()
    await expect(label).toHaveCSS("opacity", "1")
    await page.mouse.move(10, 10)
    await expect(label).toHaveCSS("opacity", "0")
    await skip.focus()
    await page.keyboard.press("Tab")
    await page.keyboard.press("Shift+Tab")
    await expect(label).toHaveCSS("opacity", "1")
    await skip.click()
    await expect(page.locator("#jan")).toBeInViewport()
  })

  test("the Polish page says it in Polish", async ({ page }) => {
    await tourOn(page, "/pl/")
    await expect(page.locator(".ui-rail__skip .ui-rail__label")).toHaveText(
      "tldr · o mnie i kontakt"
    )
  })
})

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true })

  test("the keys stand right of the blob, which moved left; tldr is not there", async ({
    page,
  }) => {
    await tourOn(page)
    const placed = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
      const keys = box(".ui-keys")
      const blob = box(".ui-blob")
      return {
        keysLeft: keys.left,
        keysRight: keys.right,
        keysBottom: keys.bottom,
        blobRight: blob.right,
        blobLeft: blob.left,
        blobBottom: blob.bottom,
        width: innerWidth,
      }
    })
    expect(placed.blobRight).toBeLessThan(placed.keysLeft)
    expect(placed.keysRight).toBeLessThanOrEqual(placed.width)
    expect(Math.abs(placed.keysBottom - placed.blobBottom)).toBeLessThan(0.5)
    expect(placed.blobLeft).toBeGreaterThanOrEqual(0)
    await expect(page.locator(".ui-rail__skip")).toBeHidden()
  })

  test("a tap steps the tour", async ({ page }) => {
    await tourOn(page)
    expect(await scrollY(page)).toBe(0)
    await page.locator(".ui-keys__key--down").tap()
    await expect.poll(() => scrollY(page)).toBeGreaterThan(50)
  })

  test("the keys fade out while the blob is folded, and come back", async ({ page }) => {
    await tourOn(page)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(page.locator(".ui-blob")).toHaveClass(/is-slim/)
    await expect(page.locator(".ui-keys")).toBeHidden()
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(page.locator(".ui-keys")).toBeVisible()
  })
})

test.describe("without the tour", () => {
  test("the keys are not on the finished page, and the blob does not move", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" })
    const page = await context.newPage()
    await page.goto("/")
    await expect(page.locator(".ui-keys")).toBeHidden()
    await expect(page.locator("html")).not.toHaveAttribute("data-keys", /.*/)
    await context.close()
  })
})
