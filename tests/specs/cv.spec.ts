import { expect, test } from "@playwright/test"

// The layout of /cv (#183): sections with their label in a left column, stacked on a phone,
// complete without JavaScript, and printable.

const headings = ["Profile", "My process", "Experience", "Selected work", "Skills", "Education"]

test.describe("the CV page", () => {
  test("every section is in the page, in order, without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto("/cv/")
    await expect(page.locator("main h2")).toHaveText(headings)
    await expect(page.locator(".process li")).toHaveCount(3)
    await expect(page.locator(".job")).toHaveCount(4)
    await expect(page.locator(".schools li")).toHaveCount(2)
    await context.close()
  })

  test("on a wide screen the label sits left of its content", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 820 })
    await page.goto("/cv/")
    const label = await page.locator("#cv-profile").boundingBox()
    const body = await page.locator("#cv-profile + .body").boundingBox()
    expect(label && body && body.x > label.x + label.width).toBe(true)
    const dates = await page.locator(".job .dates").first().boundingBox()
    const job = await page.locator(".job .body").first().boundingBox()
    expect(dates && job && job.x > dates.x + dates.width).toBe(true)
  })

  test("on a phone the label stacks above its content, with no sideways scroll", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto("/cv/")
    const label = await page.locator("#cv-profile").boundingBox()
    const body = await page.locator("#cv-profile + .body").boundingBox()
    expect(label && body && body.y >= label.y + label.height).toBe(true)
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    )
    expect(wide).toBe(false)
  })

  test("decorative icons are hidden from assistive technology", async ({ page }) => {
    await page.goto("/cv/")
    const exposed = await page
      .locator("main svg")
      .evaluateAll((svgs) => svgs.filter((svg) => !svg.closest("[aria-hidden='true']")).length)
    expect(await page.locator("main svg").count()).toBeGreaterThan(0)
    expect(exposed).toBe(0)
  })

  test("printed, the page drops its own navigation and is light", async ({ page }) => {
    await page.goto("/cv/")
    await page.emulateMedia({ media: "print", colorScheme: "dark" })
    await expect(page.locator(".cv-nav")).toBeHidden()
    const scheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)
    expect(scheme).toBe("light")
  })

  test("the page sets its type in the document pair and does not fetch Recursive", async ({
    page,
  }) => {
    const fonts: string[] = []
    page.on("response", (response) => {
      if (response.url().endsWith(".woff2")) fonts.push(response.url())
    })
    await page.goto("/cv/")
    await page.evaluate(() => document.fonts.ready)
    const names = fonts.map((url) => url.split("/").pop() ?? "")
    expect(names.some((name) => name.startsWith("inter."))).toBe(true)
    expect(names.some((name) => name.startsWith("space-grotesk."))).toBe(true)
    expect(names.some((name) => name.startsWith("recursive"))).toBe(false)
    const families = await page.evaluate(() => ({
      text: getComputedStyle(document.querySelector(".prose p") as Element).fontFamily,
      heading: getComputedStyle(document.querySelector("h1") as Element).fontFamily,
    }))
    expect(families.text).toContain("Inter Document")
    expect(families.heading).toContain("Space Grotesk Document")
  })

  test("printed, the CV fits two A4 pages", async ({ page }) => {
    await page.goto("/cv/")
    await page.emulateMedia({ media: "print" })
    const pdf = await page.pdf({ format: "A4", preferCSSPageSize: true, printBackground: true })
    const pages = pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g)
    expect(pages?.length).toBe(2)
  })
})
