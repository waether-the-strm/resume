import { expect, test, type Page } from "@playwright/test"

// The cover (#291): one viewport, the sky, a title, a line, the date and the days to go, the CV,
// and the blob. The suite runs on a local build, where `/` is the home page and the cover is at
// /cover/. Production's `/` is the cover (seo.spec.ts). Reduced motion is the default here.

const PATH = "/cover/"

const at = (year: number, month: number, day: number, hour = 12) =>
  new Date(year, month - 1, day, hour)

async function open(page: Page, now?: Date) {
  if (now) await page.clock.install({ time: now })
  await page.goto(PATH)
}

test.describe("the cover", () => {
  test("says its title, its line and the date, written out", async ({ page }) => {
    await open(page)
    await expect(page.locator("h1")).toHaveText("How to build a page")
    await expect(page.locator(".cover__line")).toHaveText(
      "Come back in January. I'll tell you my version of the story."
    )
    const time = page.locator('time[datetime="2027-01-11"]')
    await expect(time).toHaveText("Monday 11 January 2027")
    await expect(page.locator(".cover__date")).toContainText("Opens")
  })

  test("is not indexed, and has no canonical", async ({ page }) => {
    await open(page)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex")
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
  })

  test("the CV link goes to the CV", async ({ page }) => {
    await open(page)
    // The pill splits (#305, #317) on every stage; production's markup is checked in seo.spec.ts.
    const link = page.locator(".cover__cv a.ui-split__whole")
    await expect(link).toHaveText("Read the CV")
    await expect(link).toHaveAttribute("href", "/cv/")
  })

  test("the CV button keeps its room below the date", async ({ page }) => {
    // The cover's scoped styles stop at a component's edge: the pill that splits stands in an
    // element of the cover's own, so --space-block still lies between the date and the button.
    await open(page)
    const room = await page.evaluate(() => {
      const probe = document.createElement("div")
      probe.style.height = "var(--space-block)"
      document.body.append(probe)
      const expected = probe.getBoundingClientRect().height
      probe.remove()
      const when = document.querySelector(".cover__when")!.getBoundingClientRect()
      const pill = document.querySelector(".cover__cv .ui-pill")!.getBoundingClientRect()
      return { expected, gap: pill.top - when.bottom }
    })
    expect(room.expected).toBeGreaterThan(0)
    expect(room.gap).toBeGreaterThanOrEqual(room.expected - 0.5)
  })
})

test.describe("the days to go", () => {
  test("with JavaScript: the number for the visitor's date", async ({ page }) => {
    await open(page, at(2026, 12, 16))
    const days = page.locator("[data-days]")
    await expect(days).toBeVisible()
    await expect(days.locator(".cover__days-n")).toHaveText("26")
    await expect(days.locator(".cover__days-unit")).toHaveText("days to go")
  })

  test("the evening before it is one day, singular", async ({ page }) => {
    await open(page, at(2027, 1, 10, 23))
    await expect(page.locator(".cover__days-n")).toHaveText("1")
    await expect(page.locator(".cover__days-unit")).toHaveText("day to go")
  })

  test("on the day it says Today", async ({ page }) => {
    await open(page, at(2027, 1, 11, 9))
    const days = page.locator("[data-days]")
    await expect(days).toBeVisible()
    await expect(days).toHaveText("Today")
  })

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false })

    test("the date is on the page and the countdown stays hidden", async ({ page }) => {
      await page.goto(PATH)
      await expect(page.locator('time[datetime="2027-01-11"]')).toHaveText("Monday 11 January 2027")
      await expect(page.locator("h1")).toHaveText("How to build a page")
      await expect(page.locator("[data-days]")).toBeHidden()
    })
  })
})

test.describe("the blob on the cover", () => {
  test("opens, offers the CV, the theme and the motion, and the theme steps", async ({ page }) => {
    await open(page)
    const title = page.locator(".ui-blob__title")
    await expect(page.locator(".ui-blob__stop.is-current .ui-blob__label")).toHaveText(
      "STRM · Jan Mirecki"
    )
    // One fixed label sits in the middle of the blob.
    const label = await page.locator(".ui-blob__stops").boundingBox()
    const blob = await page.locator(".ui-blob").boundingBox()
    expect(Math.abs(label!.x + label!.width / 2 - (blob!.x + blob!.width / 2))).toBeLessThanOrEqual(
      1
    )
    await expect(title).toHaveAttribute("tabindex", "0")
    await title.focus()
    await page.keyboard.press("Enter")
    await expect(page.locator(".ui-blob__menu")).not.toHaveAttribute("inert", "")
    const cv = page.locator("[data-blob='cv']")
    await expect(cv).toHaveText(/the CV/i)
    await expect(cv).toHaveAttribute("href", "/cv/")
    // Two short settings: no `settings` row to ask for them, they stand in the open menu.
    await expect(page.locator("[data-blob='settings']")).toHaveCount(0)
    await expect(page.locator(".ui-blob__strip").locator("button, a")).toHaveCount(2)
    await expect(page.locator("[data-blob='theme']")).toBeVisible()
    await expect(page.locator("[data-blob='motion']")).toBeVisible()
    await expect(page.locator("[data-blob='sound']")).toHaveCount(0)
    await expect(page.locator("[data-blob='language']")).toHaveCount(0)

    const html = page.locator("html")
    const theme = page.locator("[data-blob='theme']")
    await theme.click()
    await expect(html).toHaveAttribute("data-theme", "light")
    await theme.click()
    await expect(html).toHaveAttribute("data-theme", "dark")
    await theme.click()
    await expect(html).not.toHaveAttribute("data-theme", /.+/)

    // Folded again, the theme is out of reach with the rest of the menu.
    await page.keyboard.press("Escape")
    await expect(page.locator(".ui-blob__menu")).toHaveAttribute("inert", "")
  })
})

test.describe("one viewport, no scroll", () => {
  const sizes = [
    { width: 360, height: 640 },
    { width: 390, height: 664 },
    { width: 1280, height: 820 },
  ]
  for (const size of sizes) {
    test(`${size.width}×${size.height}: nothing scrolls, nothing is clipped or covered`, async ({
      page,
    }) => {
      await page.setViewportSize(size)
      await open(page, at(2026, 12, 16))
      await expect(page.locator("[data-days]")).toBeVisible()
      const scroll = await page.evaluate(() => ({
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
        innerHeight: window.innerHeight,
        innerWidth: window.innerWidth,
      }))
      expect(scroll.scrollHeight).toBeLessThanOrEqual(scroll.innerHeight)
      expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.innerWidth)

      const blob = await page.locator(".ui-blob").boundingBox()
      expect(blob).not.toBeNull()
      for (const selector of [".cover__title", ".cover__line", ".cover__date", ".cover__cv"]) {
        const box = await page.locator(selector).boundingBox()
        expect(box, selector).not.toBeNull()
        if (!box || !blob) continue
        expect(box.x, `${selector} left`).toBeGreaterThanOrEqual(0)
        expect(box.y, `${selector} top`).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width, `${selector} right`).toBeLessThanOrEqual(size.width)
        expect(box.y + box.height, `${selector} bottom`).toBeLessThanOrEqual(size.height)
        const apart =
          box.y + box.height <= blob.y ||
          blob.y + blob.height <= box.y ||
          box.x + box.width <= blob.x ||
          blob.x + blob.width <= box.x
        expect(apart, `${selector} does not meet the blob`).toBe(true)
      }
    })
  }
})

test.describe("the sky", () => {
  const visibleStars = (page: Page) =>
    page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLElement>(".cover__star")].filter(
          (star) => getComputedStyle(star).display !== "none"
        ).length
    )
  const running = (page: Page) =>
    page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLElement>(".cover__star")].filter((star) =>
          star.getAnimations().some((a) => a.playState === "running")
        ).length
    )

  test("64 stars on a wide screen, 34 on a phone, the accents drawn", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 820 })
    await open(page)
    await expect(page.locator(".cover__star")).toHaveCount(64)
    expect(await visibleStars(page)).toBe(64)
    await expect(page.locator(".cover__star.is-accent")).toHaveCount(5)
    await page.setViewportSize({ width: 390, height: 664 })
    expect(await visibleStars(page)).toBe(34)
  })

  test("the sky is on the page without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto(PATH)
    await expect(page.locator(".cover__star")).toHaveCount(64)
    await context.close()
  })

  test("under reduced motion the sky stands still", async ({ page }) => {
    await open(page)
    expect(await running(page)).toBe(0)
  })

  test("unless the page asks for full motion itself", async ({ page }) => {
    await open(page)
    await page.evaluate(() => document.documentElement.setAttribute("data-motion", "full"))
    expect(await running(page)).toBeGreaterThan(0)
  })

  test("under reduced motion the words are simply there", async ({ page }) => {
    await open(page)
    for (const selector of [".cover__title", ".cover__line", ".cover__when", ".cover__cv"]) {
      const state = await page.locator(selector).evaluate((element) => ({
        opacity: getComputedStyle(element).opacity,
        moving: element.getAnimations().some((a) => a.playState === "running"),
      }))
      expect(state, selector).toEqual({ opacity: "1", moving: false })
    }
  })

  test.describe("where motion is allowed", () => {
    test.use({ contextOptions: { reducedMotion: "no-preference" } })

    test("the stars twinkle", async ({ page }) => {
      await open(page)
      expect(await running(page)).toBeGreaterThan(0)
    })

    test("unless the page asks for reduced motion itself", async ({ page }) => {
      await open(page)
      await page.evaluate(() => document.documentElement.setAttribute("data-motion", "reduced"))
      expect(await running(page)).toBe(0)
    })
  })
})
