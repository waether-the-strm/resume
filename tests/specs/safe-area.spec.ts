import { expect, test, type Page } from "@playwright/test"
import { withoutIntro } from "../intro.ts"

// Full screen on an iPhone (#253): the bottom controls clear the home indicator and the
// display's corner curves, through one shared bottom and one shared side. No inset, and
// they stay where they were.
test.use({ contextOptions: { reducedMotion: "no-preference" } })

/** Corner radii of the phones the page is held on: iPhone 14 class, and the Pro. */
const CORNERS = [47, 55]

type Box = { left: number; right: number; top: number; bottom: number }
type Place = {
  width: number
  height: number
  keys: Box
  blob: Box
  hit: Box | null
  restBottom: number
  restSide: number
  snug: number
  loose: number
  viewport: string | null
}

/** The phone stack: the two key arrows, and the rail's lower arrow above them. */
async function arrowStack(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
    const up = box(".ui-keys__key--up")
    const down = box(".ui-keys__key--down")
    const keys = box(".ui-keys")
    const arrow = box('.ui-rail__arrow[data-dir="1"]')
    const snug = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--space-snug")
    )
    return {
      keyGap: down.top - up.bottom,
      railAboveKeys: keys.top - arrow.bottom,
      arrowBottom: arrow.bottom,
      keysTop: keys.top,
      railBottom: innerHeight - arrow.bottom,
      snug,
    }
  })
}

async function show(page: Page, path: string) {
  await page.goto(withoutIntro(path))
  await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
  await expect(page.locator("html")).toHaveAttribute("data-keys", "")
  await expect(page.locator(".ui-keys")).toBeVisible()
  await expect(page.locator(".ui-blob")).toBeVisible()
}

async function insets(
  page: Page,
  next: { top?: number; left?: number; bottom?: number; right?: number }
) {
  const client = await page.context().newCDPSession(page)
  await client.send("Emulation.setSafeAreaInsetsOverride", {
    insets: {
      top: next.top ?? 0,
      left: next.left ?? 0,
      bottom: next.bottom ?? 0,
      right: next.right ?? 0,
    },
  })
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)))
      })
  )
}

async function place(page: Page): Promise<Place> {
  return page.evaluate(() => {
    const box = (selector: string): Box => {
      const rect = document.querySelector(selector)!.getBoundingClientRect()
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
    }
    const root = getComputedStyle(document.documentElement)
    const px = (name: string) => Number.parseFloat(root.getPropertyValue(name))
    const down = document.querySelector(".ui-keys__key--down")!
    const drawn = down.getBoundingClientRect()
    const after = getComputedStyle(down, "::after")
    let hit: Box | null = null
    if (after.content !== "none") {
      const top = Number.parseFloat(after.top)
      const right = Number.parseFloat(after.right)
      const bottom = Number.parseFloat(after.bottom)
      const left = Number.parseFloat(after.left)
      hit = {
        left: drawn.left + left,
        right: drawn.right - right,
        top: drawn.top + top,
        bottom: drawn.bottom - bottom,
      }
    }
    return {
      width: innerWidth,
      height: innerHeight,
      keys: box(".ui-keys"),
      blob: box(".ui-blob"),
      hit,
      restBottom: px("--blob-bottom-rest"),
      restSide: px("--edge-side-rest"),
      snug: px("--space-snug"),
      loose: px("--space-loose"),
      viewport: document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? null,
    }
  })
}

/** The shared token: max(rest, each reported inset plus the gap). */
function edge(rest: number, gap: number, ...insets: number[]) {
  return Math.max(rest, ...insets.map((inset) => inset + gap))
}

function bottomEdge(placed: Place, bottomInset: number) {
  return edge(placed.restBottom, placed.snug, bottomInset)
}

function sideEdge(placed: Place, side: { left: number; right: number; bottom: number }) {
  return Math.max(
    edge(placed.restSide, placed.snug, side.left, side.right),
    Math.min(side.bottom, placed.loose)
  )
}

/** A point on the display, not in the quarter-circle the corner cuts away. */
function onScreen(x: number, y: number, width: number, height: number, radius: number) {
  if (x < -0.5 || y < -0.5 || x > width + 0.5 || y > height + 0.5) return false
  const bite = (dx: number, dy: number) => dx > 0 && dy > 0 && dx * dx + dy * dy > radius * radius
  return (
    !bite(radius - x, y - (height - radius)) && !bite(x - (width - radius), y - (height - radius))
  )
}

function boxOnScreen(box: Box, placed: Place, radius: number) {
  const points = [
    [box.left, box.bottom],
    [box.right, box.bottom],
    [box.left, box.top],
    [box.right, box.top],
  ]
  return points.every(([x, y]) => onScreen(x!, y!, placed.width, placed.height, radius))
}

function expectClear(placed: Place, bottomInset: number) {
  const boxes = [placed.keys, placed.blob, placed.hit].filter((box): box is Box => box !== null)
  for (const radius of CORNERS) {
    for (const box of boxes) expect(boxOnScreen(box, placed, radius)).toBe(true)
  }
  for (const box of boxes) {
    expect(placed.height - box.bottom).toBeGreaterThanOrEqual(bottomInset - 0.5)
  }
}

test.describe("the viewport", () => {
  for (const path of ["/", "/pl/"]) {
    test(`${path} covers the display`, async ({ page }) => {
      await page.goto(path)
      const content = await page.locator('meta[name="viewport"]').getAttribute("content")
      expect(content).toContain("viewport-fit=cover")
    })
  }
})

test.describe("no safe area", () => {
  test("at 1280 the keys stay 40px in and level with the blob", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 820 })
    await show(page, "/")
    const placed = await place(page)
    expect(placed.width - placed.keys.right).toBeCloseTo(40, 0)
    expect(placed.height - placed.keys.bottom).toBeCloseTo(placed.restBottom, 0)
    expect(Math.abs(placed.keys.bottom - placed.blob.bottom)).toBeLessThan(0.5)
    expect(placed.restBottom).toBe(22)
    expect(placed.restSide).toBe(40)
  })

  test("at 390 the keys stay 14px in and level with the blob", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await show(page, "/")
    const placed = await place(page)
    expect(placed.width - placed.keys.right).toBeCloseTo(14, 0)
    expect(placed.height - placed.keys.bottom).toBeCloseTo(12, 0)
    expect(placed.restBottom).toBe(12)
    expect(placed.restSide).toBe(14)
    expect(placed.blob.right).toBeLessThan(placed.keys.left)
    expect(Math.abs(placed.keys.bottom - placed.blob.bottom)).toBeLessThan(0.5)
    const stack = await arrowStack(page)
    expect(stack.keyGap).toBeCloseTo(5, 0)
    expect(stack.railBottom).toBeCloseTo(placed.height * 0.14, 0)
  })

  test("an explicit zero inset does not move them", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await show(page, "/")
    await insets(page, { top: 0, left: 0, bottom: 0, right: 0 })
    const placed = await place(page)
    expect(placed.width - placed.keys.right).toBeCloseTo(
      sideEdge(placed, { left: 0, right: 0, bottom: 0 }),
      0
    )
    expect(placed.height - placed.keys.bottom).toBeCloseTo(bottomEdge(placed, 0), 0)
  })
})

test.describe("a full-screen phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  for (const path of ["/", "/pl/"]) {
    test(`${path} lifts the controls and pulls the keys in from the corner`, async ({ page }) => {
      await show(page, path)
      await insets(page, { top: 59, left: 0, bottom: 34, right: 0 })
      const placed = await place(page)
      const bottom = bottomEdge(placed, 34)
      const side = sideEdge(placed, { left: 0, right: 0, bottom: 34 })
      expect(bottom).toBeGreaterThan(placed.restBottom)
      expect(side).toBeGreaterThan(placed.restSide)
      expect(placed.height - placed.keys.bottom).toBeCloseTo(bottom, 0)
      expect(placed.height - placed.blob.bottom).toBeCloseTo(bottom, 0)
      expect(placed.width - placed.keys.right).toBeCloseTo(side, 0)
      expect(placed.blob.right).toBeLessThan(placed.keys.left)
      expect(placed.blob.left).toBeGreaterThanOrEqual(-0.5)
      expectClear(placed, 34)
      expect(placed.hit).not.toBeNull()
      expect(placed.hit!.right - placed.hit!.left).toBeGreaterThanOrEqual(44)
      expect(placed.hit!.right).toBeLessThanOrEqual(placed.width + 0.5)
      expect(placed.hit!.bottom).toBeLessThanOrEqual(placed.height + 0.5)
    })
  }

  test("the rail stays above the keys, and the two arrows have a gap", async ({ page }) => {
    await show(page, "/")
    await insets(page, { top: 59, left: 0, bottom: 34, right: 0 })
    const stack = await arrowStack(page)
    expect(stack.keyGap).toBeCloseTo(stack.snug, 0)
    expect(stack.railAboveKeys).toBeGreaterThanOrEqual(stack.snug)
    expect(stack.arrowBottom).toBeLessThan(stack.keysTop)
  })

  test("a side inset pulls the keys in by that inset plus the gap", async ({ page }) => {
    await show(page, "/")
    await insets(page, { top: 0, left: 0, bottom: 21, right: 47 })
    const placed = await place(page)
    const side = sideEdge(placed, { left: 0, right: 47, bottom: 21 })
    expect(side).toBeCloseTo(47 + placed.snug, 0)
    expect(placed.width - placed.keys.right).toBeCloseTo(side, 0)
    expect(placed.height - placed.keys.bottom).toBeCloseTo(bottomEdge(placed, 21), 0)
    expectClear(placed, 21)
  })
})
