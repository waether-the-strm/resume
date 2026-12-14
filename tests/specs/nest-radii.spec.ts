import { expect, test, type Page } from "@playwright/test"

/** A later visit: welcomed and unlocked, so the button is there without the ceremony. */
async function seedUnlocked(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("strm.testing.on", "1")
    localStorage.setItem("strm.testing.welcomed", "1")
    localStorage.setItem("strm.testing.unlocked", "1")
  })
}

async function openSeededPanel(page: Page) {
  await page.goto("/?test")
  await page.locator("[data-testing='bar']").getByRole("button", { name: "Leave feedback" }).click()
}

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
  test("first-visit welcome corner follows the bar, with no drag grip", async ({ page }) => {
    await page.goto("/?test")
    const surface = page.locator(".testing-surface[data-testing='modal'].ui-panel")
    await expect(surface).toBeVisible()
    await expect(surface.locator("[data-testing='move']")).toHaveCount(0)
    const cursor = await surface
      .locator(".testing-titlebar")
      .evaluate((node) => getComputedStyle(node).cursor)
    expect(cursor === "default" || cursor === "auto").toBe(true)
    const metrics = await surface.evaluate((root) => {
      const bar = root.querySelector(".testing-titlebar.ui-panel__bar") as HTMLElement | null
      if (!bar) throw new Error("panel bar missing")
      const probe = document.createElement("div")
      probe.style.position = "absolute"
      probe.style.width = "var(--nest-r-icon)"
      root.append(probe)
      const icon = probe.getBoundingClientRect().width
      probe.remove()
      const rootStyle = getComputedStyle(root)
      const barStyle = getComputedStyle(bar)
      return {
        icon,
        pad: Number.parseFloat(barStyle.paddingLeft),
        border: Number.parseFloat(rootStyle.borderTopWidth),
        corner: Number.parseFloat(rootStyle.borderTopLeftRadius),
      }
    })
    expect(metrics.icon).toBeGreaterThan(0)
    expect(metrics.corner).toBeCloseTo(metrics.icon + metrics.pad + metrics.border, 1)
  })

  test("feedback panel corner follows the fold icon and bar padding", async ({ page }) => {
    await seedUnlocked(page)
    await openSeededPanel(page)
    const panel = page.locator(".testing-surface[data-testing='panel'].ui-panel")
    await expect(panel).toBeVisible()
    const metrics = await panel.evaluate((root) => {
      const bar = root.querySelector(".testing-titlebar.ui-panel__bar") as HTMLElement | null
      const fold = root.querySelector("[data-testing='fold']") as HTMLElement | null
      if (!bar || !fold) throw new Error("panel bar or fold missing")
      const rootStyle = getComputedStyle(root)
      const barStyle = getComputedStyle(bar)
      const foldStyle = getComputedStyle(fold)
      const iconRadius = Number.parseFloat(foldStyle.borderTopLeftRadius)
      const padEnd = Number.parseFloat(barStyle.paddingRight)
      const border = Number.parseFloat(rootStyle.borderTopWidth)
      const corner = Number.parseFloat(rootStyle.borderTopRightRadius)
      const foldBox = fold.getBoundingClientRect()
      const rootBox = root.getBoundingClientRect()
      const insetRight = rootBox.right - foldBox.right
      const insetTop = foldBox.top - rootBox.top
      return {
        iconRadius,
        padEnd,
        border,
        corner,
        insetRight,
        insetTop,
        padStart: Number.parseFloat(barStyle.paddingLeft),
        width: foldBox.width,
        height: foldBox.height,
      }
    })
    expect(metrics.padEnd).toBeCloseTo(metrics.insetRight - metrics.border, 1)
    expect(metrics.corner).toBeCloseTo(metrics.iconRadius + metrics.padEnd + metrics.border, 1)
    expect(metrics.padStart).toBe(12)
    expect(metrics.corner).toBe(21)
    expect(metrics.width).toBeGreaterThanOrEqual(32)
    expect(metrics.height).toBeGreaterThanOrEqual(32)
    expect(Math.abs(metrics.insetTop - metrics.insetRight)).toBeLessThanOrEqual(0.5)
  })

  test("title-bar icons are at least 32px at 1280 and 44px on a phone", async ({ page }) => {
    async function iconBox(selector: string) {
      const box = await page.locator(selector).boundingBox()
      if (!box) throw new Error(`missing ${selector}`)
      return box
    }

    async function sideInset(surface: string, icon: string, side: "left" | "right") {
      const gap = await page.locator(surface).evaluate(
        (root, { icon, side }) => {
          const node = root.querySelector(icon) as HTMLElement | null
          if (!node) return null
          const rootBox = root.getBoundingClientRect()
          const iconBox = node.getBoundingClientRect()
          const top = iconBox.top - rootBox.top
          const edge =
            side === "right" ? rootBox.right - iconBox.right : iconBox.left - rootBox.left
          return { top, edge }
        },
        { icon, side }
      )
      if (!gap) throw new Error(`missing ${icon} in ${surface}`)
      expect(Math.abs(gap.top - gap.edge)).toBeLessThanOrEqual(0.5)
    }

    async function expectTipInside(surface: string, icon: string) {
      const box = await page.locator(surface).evaluate((root, icon) => {
        const node = root.querySelector(icon) as HTMLElement | null
        if (!node) return null
        const tip = getComputedStyle(node, "::after")
        const iconBox = node.getBoundingClientRect()
        const rootBox = root.getBoundingClientRect()
        const width = Number.parseFloat(tip.width)
        const left = iconBox.left + Number.parseFloat(tip.left)
        return {
          anchorLeft: tip.left,
          left,
          right: left + width,
          rootLeft: rootBox.left,
          rootRight: rootBox.right,
          text: tip.content,
        }
      }, icon)
      if (!box) throw new Error(`missing ${icon} in ${surface}`)
      expect(box.anchorLeft).toBe("0px")
      expect(box.text.length).toBeGreaterThan(2)
      expect(box.left).toBeGreaterThanOrEqual(box.rootLeft - 0.5)
      expect(box.right).toBeLessThanOrEqual(box.rootRight + 0.5)
    }

    await page.setViewportSize({ width: 1280, height: 820 })
    await page.goto("/?test")
    await expect(page.locator("[data-testing='modal'] [data-testing='move']")).toHaveCount(0)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.evaluate(() => {
      localStorage.clear()
      sessionStorage.clear()
    })
    await page.goto("/?test")
    const phoneModalIcons = page.locator("[data-testing='modal'] .testing-titlebar .ui-panel__icon")
    expect(await phoneModalIcons.count()).toBe(0)
    const modalTrack = await page.locator("[data-testing='modal'] .testing-segment").boundingBox()
    if (!modalTrack) throw new Error("the modal segment has no box")
    expect(modalTrack.height).toBeLessThanOrEqual(32)

    await seedUnlocked(page)
    await page.setViewportSize({ width: 1280, height: 820 })
    await openSeededPanel(page)
    const fold = await iconBox("[data-testing='panel'] [data-testing='fold']")
    expect(fold.width).toBeGreaterThanOrEqual(32)
    expect(fold.height).toBeGreaterThanOrEqual(32)
    await sideInset("[data-testing='panel']", "[data-testing='fold']", "right")
    await page.getByRole("button", { name: "About this test" }).click()
    const back = await iconBox("[data-testing='panel'] [data-testing='back']")
    expect(back.width).toBeGreaterThanOrEqual(32)
    expect(back.height).toBeGreaterThanOrEqual(32)
    await sideInset("[data-testing='panel']", "[data-testing='back']", "left")
    await expectTipInside("[data-testing='panel']", "[data-testing='back']")

    await page.setViewportSize({ width: 390, height: 844 })
    await openSeededPanel(page)
    const phoneFold = await iconBox("[data-testing='panel'] [data-testing='fold']")
    expect(phoneFold.width).toBeGreaterThanOrEqual(44)
    expect(phoneFold.height).toBeGreaterThanOrEqual(44)
    await sideInset("[data-testing='panel']", "[data-testing='fold']", "right")
    await page.getByRole("button", { name: "About this test" }).click()
    const phoneBack = await iconBox("[data-testing='panel'] [data-testing='back']")
    expect(phoneBack.width).toBeGreaterThanOrEqual(44)
    expect(phoneBack.height).toBeGreaterThanOrEqual(44)
    await sideInset("[data-testing='panel']", "[data-testing='back']", "left")
    await expectTipInside("[data-testing='panel']", "[data-testing='back']")
    const phoneSegment = await page
      .locator("[data-testing='panel'] .testing-segment button[aria-pressed='true']")
      .boundingBox()
    if (!phoneSegment) throw new Error("the segment has no box")
    expect(phoneSegment.height).toBeLessThan(44)
    const hits = await page
      .locator("[data-testing='panel'] .testing-segment button")
      .evaluateAll((buttons) =>
        buttons.map((button) => {
          const box = button.getBoundingClientRect()
          const before = getComputedStyle(button, "::before")
          const width = Number.parseFloat(before.width)
          const height = Number.parseFloat(before.height)
          const top = box.top + box.height / 2 - height / 2
          const right = Number.parseFloat(before.right)
          const insetLeft = Number.parseFloat(before.left)
          const anchoredRight = Number.isFinite(right) && Math.abs(right) < 0.5
          const left = anchoredRight
            ? box.right - width
            : box.left + (Number.isFinite(insetLeft) ? insetLeft : 0)
          return { left, top, right: left + width, bottom: top + height, width, height }
        })
      )
    expect(hits.length).toBe(2)
    for (const hit of hits) {
      expect(hit.width).toBeGreaterThanOrEqual(44)
      expect(hit.height).toBeGreaterThanOrEqual(44)
    }
    const [first, second] = hits
    if (!first || !second) throw new Error("the segment has no hit areas")
    expect(first.right).toBeLessThanOrEqual(second.left + 0.5)
    expect(second.right).toBeLessThanOrEqual(phoneFold.x + 0.5)
  })
})
