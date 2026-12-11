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

  test("printed, the page drops the blob and is light", async ({ page }) => {
    await page.goto("/cv/")
    await expect(page.locator(".ui-blob")).toBeVisible()
    await page.emulateMedia({ media: "print", colorScheme: "dark" })
    await expect(page.locator(".ui-blob")).toBeHidden()
    const scheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)
    expect(scheme).toBe("light")
  })

  test("the page sets its type in the document pair", async ({ page }) => {
    const fonts: string[] = []
    page.on("response", (response) => {
      if (response.url().endsWith(".woff2")) fonts.push(response.url())
    })
    await page.goto("/cv/")
    await page.evaluate(() => document.fonts.ready)
    const names = fonts.map((url) => url.split("/").pop() ?? "")
    expect(names.some((name) => name.startsWith("inter."))).toBe(true)
    expect(names.some((name) => name.startsWith("space-grotesk."))).toBe(true)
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

  test.describe("the blob", () => {
    test("holds exactly what lib/blob-contents.ts declares for the CV", async ({ page }) => {
      await page.goto("/cv/")
      const blob = page.locator(".ui-blob")
      const grid = blob.locator(".ui-blob__grid").locator("a, button")
      const kinds = await grid.evaluateAll((items) => items.map((i) => i.getAttribute("data-blob")))
      expect(kinds).toEqual(["home", "pdf", "section", "section", "section", "section", "settings"])
      await expect(blob.locator(".ui-blob__grid a[data-blob='section']")).toHaveText([
        /Experience/,
        /Selected work/,
        /Skills/,
        /Education/,
      ])
      // The strip: theme, and language where the stage launches more than one (the suite's
      // build is local, so both). No sound, no copy variant.
      const strip = await blob
        .locator(".ui-blob__strip")
        .locator("a, button, label")
        .evaluateAll((items) => items.map((i) => i.getAttribute("data-blob")))
      expect(strip).toEqual(["theme", "language"])
      for (const gone of [".ui-blob__id", ".ui-blob__tldr", ".ui-blob__note", ".ui-rail"]) {
        await expect(page.locator(gone), gone).toHaveCount(0)
      }
      await expect(blob.locator("[data-blob='start'], [data-blob='cv']")).toHaveCount(0)
      // Nothing leads to the work.
      await expect(page.locator(".blob a[href*='/work'], .blob a[href*='#work']")).toHaveCount(0)
      await expect(blob.locator("a[data-blob='home']")).toHaveAttribute("href", "/")
      await expect(blob.locator("a[data-blob='pdf']")).toHaveAttribute("download", "")
      await expect(blob.locator("a[data-blob='language']")).toHaveAttribute("href", "/pl/cv/")
    })

    test("the title follows the reader through the sections", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 820 })
      await page.goto("/cv/")
      const current = page.locator(".ui-blob__stop.is-current .ui-blob__label")
      await expect(current).toHaveText("the CV")
      for (const [id, name] of [
        ["cv-experience", "Experience"],
        ["cv-work", "Selected work"],
        ["cv-education", "Education"],
      ] as const) {
        await page.evaluate((target) => {
          const top = document.getElementById(target)?.getBoundingClientRect().top ?? 0
          window.scrollBy(0, top - 120)
        }, id)
        await expect(current).toHaveText(name)
      }
    })

    test("a jump link goes to its section and folds the blob", async ({ page }) => {
      await page.goto("/cv/")
      const title = page.locator(".ui-blob__title")
      await expect(title).toHaveAttribute("tabindex", "0")
      await title.click()
      await expect(page.locator(".ui-blob")).toHaveClass(/is-open/)
      await page.locator("a[data-blob='section']", { hasText: "Skills" }).click()
      await expect(page).toHaveURL(/#cv-skills$/)
      await expect(page.locator(".ui-blob")).not.toHaveClass(/is-open/)
    })

    test("without JavaScript the title is folded and the page keeps its own links", async ({
      browser,
    }) => {
      const context = await browser.newContext({ javaScriptEnabled: false })
      const page = await context.newPage()
      await page.goto("/cv/")
      await expect(page.locator(".ui-blob__stop.is-current .ui-blob__label")).toHaveText("the CV")
      await expect(page.locator(".ui-blob__menu")).toHaveAttribute("inert", "")
      await expect(page.locator(".ui-blob__title")).toHaveAttribute("tabindex", "-1")
      const nav = page.locator(".cv-nav a")
      await expect(nav.first()).toBeVisible()
      await expect(nav).toHaveText([/Back/, /Download PDF/, /Polski/])
      await context.close()
    })

    test("at 390 the blob leaves the last section clear", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 664 })
      await page.goto("/cv/")
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      const gap = await page.evaluate(() => {
        const blob = document.querySelector(".ui-blob")?.getBoundingClientRect()
        const rows = document.querySelectorAll(".schools li")
        const last = rows[rows.length - 1]?.getBoundingClientRect()
        return blob && last ? blob.top - last.bottom : -1
      })
      expect(gap).toBeGreaterThan(0)
    })

    test("home keeps the whole blob", async ({ page }) => {
      await page.goto("/")
      const grid = await page
        .locator(".ui-blob__grid")
        .locator("a, button")
        .evaluateAll((items) => items.map((i) => i.getAttribute("data-blob")))
      expect(grid).toEqual(["start", "cv", "settings"])
      const strip = await page
        .locator(".ui-blob__strip")
        .locator("a, button, label")
        .evaluateAll((items) => items.map((i) => i.getAttribute("data-blob")))
      expect(strip).toEqual(["sound", "theme", "language", "copy"])
      await expect(page.locator(".ui-blob__id")).toHaveCount(1)
      await expect(page.locator(".ui-blob__tldr")).toHaveCount(1)
    })
  })
})
