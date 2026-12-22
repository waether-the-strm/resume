import { expect, test, type Locator } from "@playwright/test"

// Segments (ui-segs, @strm/ui/segs.js) on /ui/controls: one row that scrolls, the frame's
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

test.describe("segments on /ui/controls", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test.beforeEach(async ({ page }) => {
    await page.goto("/ui/controls/#h-segs")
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

test.describe("the set of segments on /ui/controls", () => {
  test("three sizes, a secondary fill, and a label that names its group", async ({ page }) => {
    await page.goto("/ui/controls/#h-segs")
    const set = page.locator(".segs-set")
    await expect(set).toHaveCount(2)
    const height = (selector: string) =>
      set
        .first()
        .locator(`${selector} .ui-segs__item`)
        .first()
        .evaluate((el) => Math.round(el.getBoundingClientRect().height))
    expect(await height(".ui-segs:not(.ui-segs--m, .ui-segs--s)")).toBe(44)
    expect(await height(".ui-segs--m")).toBe(32)
    expect(await height(".ui-segs--s")).toBe(24)
    // The frame's corner stays concentric at every size: option + pad + border.
    for (const size of [".ui-segs--m", ".ui-segs--s"]) {
      const radii = await set
        .first()
        .locator(size)
        .first()
        .evaluate((el) => {
          const item = el.querySelector(".ui-segs__item")!
          const style = getComputedStyle(el)
          return [
            parseFloat(style.borderTopLeftRadius),
            parseFloat(getComputedStyle(item).borderTopLeftRadius) +
              parseFloat(style.paddingTop) +
              parseFloat(style.borderTopWidth),
          ]
        })
      expect(Math.abs(radii[0]! - radii[1]!)).toBeLessThan(0.5)
    }
    const fill = (group: Locator) =>
      group.locator(".ui-segs__thumb").evaluate((el) => getComputedStyle(el).backgroundColor)
    const primary = await fill(set.nth(0).locator(".ui-segs").first())
    const secondary = await fill(set.nth(1).locator(".ui-segs").first())
    expect(secondary).not.toBe(primary)
    // The set works: a press moves the choice.
    const light = set.nth(1).locator(".ui-segs--m").first().getByRole("button", { name: "light" })
    await light.click()
    await expect(light).toHaveAttribute("aria-pressed", "true")
    const named = set.first().locator(".ui-segs-field .ui-segs").first()
    await expect(named).toHaveAccessibleName("Theme")
    await expect(page.getByRole("group", { name: "View" }).first()).toBeVisible()
  })
})

test("between the phone and a wide window, the set folds and the page does not scroll sideways", async ({
  page,
}) => {
  for (const width of [1000, 800]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/ui/controls/#h-segs")
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})

test("a label before the chosen option keeps its quiet colour, read from the pixels", async ({
  page,
}) => {
  // The computed colour is transparent (the text is a clipped gradient), so only the rendered
  // label tells: WebKit painted it in the lit colour, near white on light paper.
  await page.emulateMedia({ colorScheme: "light" })
  await page.goto("/ui/controls/#h-segs")
  const group = page.locator("[data-segs-demo] .ui-segs").first()
  await group.getByRole("button", { name: "One by one" }).click()
  await page.waitForTimeout(600)
  const shot = await group.getByRole("button", { name: "List" }).screenshot()
  const darkest = await page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext("2d")!
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(0, 0, image.width, image.height).data
    let low = 255
    for (let at = 0; at < pixels.length; at += 4)
      low = Math.min(low, (pixels[at]! + pixels[at + 1]! + pixels[at + 2]!) / 3)
    return low
  }, shot.toString("base64"))
  // Quiet ink on light paper is mid grey at its darkest; a lit label stays near white.
  expect(darkest).toBeLessThan(160)
})

test.describe("segments under reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } })

  test("the thumb moves at once", async ({ page }) => {
    await page.goto("/ui/controls/#h-segs")
    const track = page.locator("[data-segs-demo] .ui-segs__track").first()
    await track.locator(".ui-segs__item", { hasText: "One by one" }).click()
    expect(await offset(track)).toBeLessThan(1)
  })
})

test.describe("segments without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("the chosen option fills itself", async ({ page }) => {
    await page.goto("/ui/controls/#h-segs")
    const track = page.locator("[data-segs-demo] .ui-segs__track").first()
    await expect(track.locator(".ui-segs__thumb")).toHaveCount(0)
    const fill = await track
      .locator('[aria-pressed="true"]')
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(fill).not.toBe("rgba(0, 0, 0, 0)")
  })
})
