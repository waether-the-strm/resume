import { expect, test } from "@playwright/test"

const bw = 1
const icon = 34
const round = icon / 2
const mid = 7
const iconSquare = 8

function outer(rChild: number, pad: number) {
  return rChild + pad + bw
}

async function setNestPad(page: import("@playwright/test").Page, px: number) {
  await page.evaluate((pad) => {
    const value = `${pad}px`
    for (const node of document.querySelectorAll<HTMLElement>("[data-nest-demo]")) {
      node.style.setProperty("--nest-pad", value)
    }
    document
      .querySelector<HTMLElement>("[data-nest-panel]")
      ?.style.setProperty("--panel-bar-pad", value)
  }, px)
}

test.describe("concentric radii on /ui/primitives", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/ui/primitives/#h-nest")
    await expect(page.locator("#h-nest")).toBeVisible()
  })

  test("round ends follow padding and stay round", async ({ page }) => {
    const bar = page.locator("[data-nest-demo].ui-nest--round-start.ui-nest--round-end").first()
    await expect(bar).toBeVisible()

    for (const pad of [2, 5, 14]) {
      await setNestPad(page, pad)
      const start = await bar.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)
      const end = await bar.evaluate((el) => getComputedStyle(el).borderTopRightRadius)
      const want = `${outer(round, pad)}px`
      expect(start).toBe(want)
      expect(end).toBe(want)
    }
  })

  test("soft start bar keeps a soft corner and a round end", async ({ page }) => {
    const bar = page.locator("[data-nest-demo].ui-nest--round-end:not(.ui-nest--round-start)")
    await expect(bar).toHaveCount(1)

    await setNestPad(page, 5)
    const start = await bar.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)
    const end = await bar.evaluate((el) => getComputedStyle(el).borderTopRightRadius)
    expect(start).toBe(`${outer(mid, 5)}px`)
    expect(end).toBe(`${outer(round, 5)}px`)

    const close = bar.locator(".ui-nest__icon--round")
    const barBox = await bar.boundingBox()
    const closeBox = await close.boundingBox()
    const inset = await bar.evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        pad: Number.parseFloat(style.paddingRight),
        border: Number.parseFloat(style.borderRightWidth),
      }
    })
    expect(barBox).not.toBeNull()
    expect(closeBox).not.toBeNull()
    if (barBox && closeBox) {
      const innerRight = barBox.x + barBox.width - inset.border - inset.pad
      expect(closeBox.x + closeBox.width).toBeCloseTo(innerRight, 1)
    }
  })

  test("panel title bar corner follows bar padding", async ({ page }) => {
    const panel = page.locator("[data-nest-panel]")
    await expect(panel).toBeVisible()

    await setNestPad(page, 5)
    const radius = await panel.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)
    expect(radius).toBe(`${outer(iconSquare, 5)}px`)
  })
})

test.describe("testing layer panel bar", () => {
  async function barCornerMatchesGrip(page: import("@playwright/test").Page, selector: string) {
    const surface = page.locator(selector)
    await expect(surface).toBeVisible()
    const metrics = await surface.evaluate((root) => {
      const bar = root.querySelector(".testing-titlebar.ui-panel__bar") as HTMLElement | null
      const grip = root.querySelector(".testing-grip.ui-panel__icon") as HTMLElement | null
      if (!bar || !grip) throw new Error("panel bar or grip missing")
      const rootStyle = getComputedStyle(root)
      const barStyle = getComputedStyle(bar)
      const gripStyle = getComputedStyle(grip)
      const gripRadius = Number.parseFloat(gripStyle.borderTopLeftRadius)
      const padStart = Number.parseFloat(barStyle.paddingLeft)
      const border = Number.parseFloat(rootStyle.borderTopWidth)
      const corner = Number.parseFloat(rootStyle.borderTopLeftRadius)
      const gripBox = grip.getBoundingClientRect()
      const rootBox = root.getBoundingClientRect()
      const insetLeft = gripBox.left - rootBox.left
      return { gripRadius, padStart, border, corner, insetLeft }
    })
    expect(metrics.padStart).toBeCloseTo(metrics.insetLeft - metrics.border, 1)
    expect(metrics.corner).toBeCloseTo(metrics.gripRadius + metrics.padStart + metrics.border, 1)
  }

  test("first-visit modal corner follows grip and bar padding", async ({ page }) => {
    await page.goto("/?test")
    await barCornerMatchesGrip(page, ".testing-surface[data-testing='modal'].ui-panel")
  })

  test("feedback panel corner follows grip and bar padding", async ({ page }) => {
    await page.goto("/?test")
    await page.keyboard.press("Escape")
    await page
      .locator("[data-testing='bar']")
      .getByRole("button", { name: "Leave feedback" })
      .click()
    await barCornerMatchesGrip(page, ".testing-surface[data-testing='panel'].ui-panel")
    const panel = page.locator(".testing-surface[data-testing='panel'].ui-panel")
    const fixed = await panel.evaluate((root) => {
      const bar = root.querySelector(".testing-titlebar.ui-panel__bar") as HTMLElement
      return {
        padStart: Number.parseFloat(getComputedStyle(bar).paddingLeft),
        corner: Number.parseFloat(getComputedStyle(root).borderTopLeftRadius),
      }
    })
    expect(fixed.padStart).toBe(12)
    expect(fixed.corner).toBe(21)
  })
})
