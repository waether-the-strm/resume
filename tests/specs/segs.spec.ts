import { expect, test, type Locator } from "@playwright/test"

// Segments (ui-segs, @strm/ui/segs.js) on /ui/primitives: one row that scrolls, the frame's
// corner computed from the option's, the chosen fill one thumb that follows the mark.

const narrow = (page: import("@playwright/test").Page) =>
  page.locator("[data-segs-demo] .segs-demo__narrow .ui-segs__track")

/** The thumb's box against the chosen option's, in px. */
async function offset(track: Locator) {
  return track.evaluate((el) => {
    const thumb = el.querySelector(".ui-segs__thumb")!.getBoundingClientRect()
    const item = el
      .querySelector('[aria-pressed="true"],[aria-current="true"]')!
      .getBoundingClientRect()
    return Math.max(
      Math.abs(thumb.left - item.left),
      Math.abs(thumb.width - item.width),
      Math.abs(thumb.top - item.top),
      Math.abs(thumb.height - item.height)
    )
  })
}

test.describe("segments on /ui/primitives", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test.beforeEach(async ({ page }) => {
    await page.goto("/ui/primitives/#h-segs")
    await expect(page.locator("#h-segs")).toBeVisible()
  })

  test("one row that scrolls; the far edge fades; the frame's corner is computed", async ({
    page,
  }) => {
    const track = narrow(page)
    const box = await track.evaluate((el) => {
      const items = [...el.querySelectorAll(".ui-segs__item")].map((i) => i.getBoundingClientRect())
      const frame = getComputedStyle(el.parentElement!)
      const item = getComputedStyle(el.querySelector(".ui-segs__item")!)
      return {
        rows: new Set(items.map((i) => Math.round(i.top))).size,
        overflows: el.scrollWidth > el.clientWidth,
        frame: parseFloat(frame.borderTopLeftRadius),
        item: parseFloat(item.borderTopLeftRadius),
        pad: parseFloat(frame.paddingTop),
        border: parseFloat(frame.borderTopWidth),
      }
    })
    expect(box.rows).toBe(1)
    expect(box.overflows).toBe(true)
    expect(box.frame).toBe(box.item + box.pad + box.border)
    await expect(track).toHaveAttribute("data-more", "end")
    await track.evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: "instant" }))
    await expect(track).toHaveAttribute("data-more", "start")
  })

  test("the thumb follows the mark, scrolls the choice into view, and lands on the last tap", async ({
    page,
  }) => {
    const track = narrow(page)
    expect(await offset(track)).toBeLessThan(1)
    await track.locator(".ui-segs__item", { hasText: "opened" }).first().click()
    await track.locator(".ui-segs__item", { hasText: "not opened" }).click()
    await expect.poll(() => offset(track)).toBeLessThan(1)
    const visible = await track.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const item = el.querySelector('[aria-current="true"]')!.getBoundingClientRect()
      return item.left >= box.left - 1 && item.right <= box.right + 1
    })
    expect(visible).toBe(true)
  })

  test("the label is lit only where the thumb covers it", async ({ page }) => {
    const track = page.locator("[data-segs-demo] .ui-segs__track").first()
    const colours = await track.evaluate((el) => {
      const [list, one] = [...el.querySelectorAll<HTMLElement>(".ui-segs__item")]
      return { list: getComputedStyle(list!).color, one: getComputedStyle(one!).color }
    })
    // The text is drawn by the background clipped to it.
    expect(colours.list).toBe("rgba(0, 0, 0, 0)")
    expect(colours.one).toBe("rgba(0, 0, 0, 0)")
  })
})

test.describe("segments under reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } })

  test("the thumb moves at once", async ({ page }) => {
    await page.goto("/ui/primitives/#h-segs")
    const track = page.locator("[data-segs-demo] .ui-segs__track").first()
    await track.locator(".ui-segs__item", { hasText: "One by one" }).click()
    expect(await offset(track)).toBeLessThan(1)
  })
})

test.describe("segments without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("the chosen option fills itself", async ({ page }) => {
    await page.goto("/ui/primitives/#h-segs")
    const track = page.locator("[data-segs-demo] .ui-segs__track").first()
    await expect(track.locator(".ui-segs__thumb")).toHaveCount(0)
    const fill = await track
      .locator('[aria-pressed="true"]')
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(fill).not.toBe("rgba(0, 0, 0, 0)")
  })
})
