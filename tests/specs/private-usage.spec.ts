import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page, type Route } from "@playwright/test"
import { ROOMS } from "../../apps/site/src/lib/private-rooms.ts"
import { renderFrame } from "../../apps/site/src/worker/private-frame.ts"
import { renderUsage, usagePeriod } from "../../apps/site/src/worker/private-usage.ts"
import { FIXTURE_END, usageFixtureRows } from "../../apps/site/src/worker/usage-fixture.ts"
import { readUsage } from "../../apps/site/src/worker/usage-reading.ts"

// The Usage room of /_/ (#415), drawn from the deterministic fixture by the same renderers the
// Worker calls and served to the document request, as private-shell.spec.ts does. No real rows.

const NOW = FIXTURE_END + 3_600_000
const rows = usageFixtureRows()
const room = ROOMS.find((r) => r.id === "usage")!
const viewports = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844 },
] as const
const themes = ["light", "dark"] as const

/** The number of fixture visits received in the last `days` days before NOW. */
function visitsIn(days: number): number {
  const start = NOW - days * 86_400_000
  const seen = new Set<string>()
  for (const r of rows) {
    const at = Date.parse(`${r.receivedAt.replace(" ", "T")}Z`)
    if (at >= start && at <= NOW) seen.add(r.visit)
  }
  return seen.size
}

async function stylesheetOf(page: Page): Promise<string> {
  await page.goto("/")
  const href = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => {
    for (const link of links) {
      const v = link.getAttribute("href")
      if (v?.startsWith("/_astro/") && v.endsWith(".css")) return v
    }
    return null
  })
  expect(href, "the built strm-ui stylesheet").toBeTruthy()
  return href as string
}

async function open(page: Page, path = "/_/usage/"): Promise<void> {
  const stylesheet = await stylesheetOf(page)
  await page.route("**/_/usage/**", (route: Route) => {
    if (route.request().resourceType() !== "document") return route.continue()
    const url = new URL(route.request().url())
    const days = usagePeriod(url)
    const usage = renderUsage(readUsage(rows, { days, now: NOW }), { days, stage: "production" })
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: renderFrame({ url, room, title: room.title, ...usage, stylesheet, signOut: true }),
    })
  })
  await page.goto(path)
  await expect(page.locator("html.js")).toBeAttached()
}

for (const viewport of viewports) {
  test.describe(`${viewport.name} ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    for (const theme of themes) {
      test(`axe and overflow: ${theme}`, async ({ page }) => {
        await page.addInitScript((value) => localStorage.setItem("fr-theme", value), theme)
        await open(page)
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme)
        const results = await new AxeBuilder({ page }).analyze()
        expect(results.passes.length, "axe ran").toBeGreaterThan(0)
        expect(
          results.violations,
          results.violations
            .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)
            .join("\n")
        ).toEqual([])
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        )
        expect(overflow, "no horizontal overflow").toBeLessThanOrEqual(0)
      })
    }
  })
}

test("the funnel's first row is the period's visits; the period links work", async ({ page }) => {
  await open(page)
  const funnel = page.getByRole("list", { name: "The funnel" })
  const first = funnel.locator("li").first().locator(".us-bars__n")
  await expect(first).toHaveText(String(visitsIn(30)))
  const periods = page.getByRole("navigation", { name: "Period" })
  await expect(periods.locator('[aria-current="page"]')).toHaveText("30 days")

  await periods.getByRole("link", { name: "7 days" }).click()
  await expect(page).toHaveURL(/\?days=7$/)
  await expect(periods.locator('[aria-current="page"]')).toHaveText("7 days")
  await expect(first).toHaveText(String(visitsIn(7)))
  expect(visitsIn(7)).toBeLessThan(visitsIn(30))

  await periods.getByRole("link", { name: /^All/ }).click()
  await expect(page).toHaveURL(/\?days=all$/)
  await expect(first).toHaveText(String(visitsIn(180)))
})
