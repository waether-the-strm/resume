import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"

// Quotes as bubbles, the key as a popover and one person's ratings lit (#361). The Worker page is
// served from the fixture; for "many quotes" the test adds notes to the report, the fixture stays.

const base = buildReport(fixtureRows(), new Date("2026-12-14T09:00:00Z"), fixtureConfig)

function withMany(variant: string, extra: number) {
  const source = base.notes.find((n) => n.variantRated === variant && n.friction.trim() !== "")
  if (!source) throw new Error("no quote to copy")
  const more = Array.from({ length: extra }, (_, i) => ({
    ...source,
    submissionId: `extra-${variant}-${i}`,
    testerName: `Extra ${i + 1}`,
    friction:
      i === 0
        ? "A very long remark that goes on and on. ".repeat(20)
        : `Extra remark number ${i + 1}.`,
    flags: i === extra - 1 ? [...source.flags, "quick-scan" as const] : [],
    scores: { clarity: 1 + (i % 5), level: 1 + ((i + 1) % 5), conviction: 1 + ((i + 2) % 5) },
  }))
  return { ...base, notes: [...base.notes, ...more] }
}

async function serve(page: Page, report = base): Promise<void> {
  await page.goto("/")
  const href = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => {
    for (const link of links) {
      const value = link.getAttribute("href")
      if (value?.startsWith("/_astro/") && value.endsWith(".css")) return value
    }
    return null
  })
  expect(href, "the built strm-ui stylesheet").toBeTruthy()
  await page.route("**/_feedback-review**", async (route: Route) => {
    if (route.request().resourceType() !== "document") return route.continue()
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: renderPage(report, {
        stylesheet: href,
        config: fixtureConfig,
        persona: null,
        invites: [],
      }),
    })
  })
  await page.goto("/_feedback-review")
}

const rem = (page: Page) =>
  page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))

test.describe("quotes and the key", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("three bubbles show, the rest sit in a box of 22rem that scrolls", async ({ page }) => {
    await serve(page, withMany("a", 12))
    const card = page.locator('.fr-vcard[data-variant="a"]')
    await card.locator(".fr-vquotes > summary").click()
    const list = card.locator(".fr-quotes")
    await expect(list.locator(".fr-quote:visible")).toHaveCount(3)
    // Flagged quotes come first.
    const flagged = await list
      .locator(".fr-quote")
      .evaluateAll((n) => n.map((li) => li.querySelectorAll(".fr-badge").length > 0))
    expect(flagged.indexOf(false)).toBeGreaterThanOrEqual(flagged.lastIndexOf(true))
    const more = card.locator(".fr-more")
    await expect(more).toHaveText(/^\+\d+ more$/)
    await more.click()
    await expect(more).toHaveText("Show 3")
    const box = await list.evaluate((n) => ({ h: n.clientHeight, sh: n.scrollHeight }))
    expect(box.h).toBeLessThanOrEqual(22 * (await rem(page)) + 1)
    expect(box.sh).toBeGreaterThan(box.h)
    // The long quote is clamped at five lines, with no clipped line.
    const clamp = await list
      .locator(".fr-quote", { has: page.getByRole("link", { name: "Extra 1", exact: true }) })
      .first()
      .locator(".fr-clamp")
      .evaluate((n) => {
        const style = getComputedStyle(n)
        return {
          lines: n.clientHeight / parseFloat(style.lineHeight),
          over: n.scrollHeight > n.clientHeight,
        }
      })
    expect(clamp.lines).toBeCloseTo(5, 0)
    expect(clamp.over).toBe(true)
    await more.click()
    await expect(list.locator(".fr-quote:visible")).toHaveCount(3)
    await expect(more).toHaveText(/^\+\d+ more$/)
  })

  test("hovering a quote lights exactly three bars in its card and none elsewhere", async ({
    page,
  }) => {
    await serve(page)
    const card = page.locator('.fr-vcard[data-variant="a"]')
    await card.locator(".fr-vquotes > summary").click()
    const lit = (scope: ReturnType<Page["locator"]>) => scope.locator(".fr-dist > b.is-hit")
    await expect(lit(page.locator("body"))).toHaveCount(0)
    const first = card.locator(".fr-quote").first()
    await first.locator(".fr-quote-text").hover()
    await expect(lit(card)).toHaveCount(3)
    await expect(lit(page.locator("body"))).toHaveCount(3)
    await expect(first).toHaveClass(/is-on/)
    const colours = await lit(card).evaluateAll((bars) => {
      const who = getComputedStyle(document.documentElement).getPropertyValue("--fr-who")
      const probe = document.createElement("i")
      probe.style.color = who
      document.body.append(probe)
      const want = getComputedStyle(probe).color
      probe.remove()
      return bars.map((b) => [
        getComputedStyle(b.querySelector("i") as Element).backgroundColor,
        want,
      ])
    })
    await page.waitForTimeout(200)
    const settled = await lit(card).evaluateAll((bars) =>
      bars.map((b) => getComputedStyle(b.querySelector("i") as Element).backgroundColor)
    )
    expect(settled).toHaveLength(colours.length)
    expect(new Set(settled).size).toBe(1)
    expect(settled[0]).toBe(colours[0]?.[1])
    await page.mouse.move(5, 5)
    await expect(lit(page.locator("body"))).toHaveCount(0)
    // Focus lights them too.
    await first.locator("a").focus()
    await expect(lit(card)).toHaveCount(3)
    await card.locator(".fr-vquotes > summary").focus()
    await expect(lit(page.locator("body"))).toHaveCount(0)
  })

  test("the key opens and closes from the keyboard", async ({ page }) => {
    await serve(page)
    const key = page.locator(".fr-info")
    const pop = page.locator("#fr-key")
    await expect(pop).toBeHidden()
    await key.focus()
    await page.keyboard.press("Enter")
    await expect(pop).toBeVisible()
    await expect(pop.locator(".fr-badge")).toHaveCount(3)
    const box = await pop.boundingBox()
    expect(box && box.x >= 0 && box.x + box.width <= 1440).toBe(true)
    await page.keyboard.press("Escape")
    await expect(pop).toBeHidden()
    await key.click()
    await expect(pop).toBeVisible()
    await page.mouse.click(1400, 20)
    await expect(pop).toBeHidden()
  })

  test("the sentence of the matrix stays reachable", async ({ page }) => {
    await serve(page)
    await expect(page.locator(".fr-matrix-note")).toContainText("Each tester rated one variant")
  })
})

test.describe("the key on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("fits the screen", async ({ page }) => {
    await serve(page)
    await page.locator(".fr-info").click()
    const box = await page.locator("#fr-key").boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(390)
    expect(box!.y + box!.height).toBeLessThanOrEqual(844)
  })
})

test.describe("quotes without JavaScript", () => {
  test.use({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false })

  test("every quote is visible, with no box and no control", async ({ page }) => {
    const report = withMany("a", 12)
    await page.route("**/_feedback-review", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: renderPage(report, { config: fixtureConfig }),
      })
    )
    await page.goto("/_feedback-review")
    const card = page.locator('.fr-vcard[data-variant="a"]')
    await card.locator(".fr-vquotes > summary").click()
    const total = report.notes.filter((n) => n.variantRated === "a" && n.friction.trim()).length
    await expect(card.locator(".fr-quote:visible")).toHaveCount(total)
    await expect(card.locator(".fr-more")).toBeHidden()
    const box = await card.locator(".fr-quotes").evaluate((n) => getComputedStyle(n).maxBlockSize)
    expect(box).toBe("none")
  })
})
