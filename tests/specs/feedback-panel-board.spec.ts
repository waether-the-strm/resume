import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import type { BoardEntry } from "../../apps/site/src/worker/board.ts"

// The game's shared board in the panel (#317, ADR 0021): every saved time, by stage, and Hide.
// The Worker page is served from the fixture on the preview origin; the DELETE is answered here.

const report = buildReport(fixtureRows(), new Date("2026-12-14T09:00:00Z"), fixtureConfig)
const board: BoardEntry[] = [
  {
    id: 1,
    name: "Ada",
    ms: 24_300,
    at: "2026-12-18 10:00:00",
    stage: "production",
    screen: "wide",
    w: 1440,
    h: 900,
    hidden: false,
  },
  {
    id: 2,
    name: "Rude",
    ms: 25_100,
    at: "2026-12-18 10:05:00",
    stage: "production",
    screen: "narrow",
    w: 390,
    h: 844,
    hidden: false,
  },
  {
    id: 3,
    name: "Gone",
    ms: 26_000,
    at: "2026-12-18 10:06:00",
    stage: "production",
    screen: "wide",
    w: 1440,
    h: 900,
    hidden: true,
  },
  {
    id: 4,
    name: "Preview",
    ms: 30_000,
    at: "2026-12-18 11:00:00",
    stage: "preview",
    // Saved before the split: migration 0006 puts it on the narrow board, size unknown.
    screen: "narrow",
    w: null,
    h: null,
    hidden: false,
  },
]

async function serve(page: Page, entries: BoardEntry[] | null): Promise<string[]> {
  await page.goto("/")
  const stylesheet = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => {
    for (const link of links) {
      const v = link.getAttribute("href")
      if (v?.startsWith("/_astro/") && v.endsWith(".css")) return v
    }
    return null
  })
  await page.route("**/_/game/board/", (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: renderPage(report, {
        room: "board",
        stylesheet,
        config: fixtureConfig,
        board: entries,
      }),
    })
  )
  const deleted: string[] = []
  await page.route("**/_/api/board/*", (route: Route) => {
    deleted.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`)
    return route.fulfill({ status: 200, contentType: "application/json", body: '{"hidden":true}' })
  })
  await page.goto("/_/game/board/")
  return deleted
}

test("the board lists every time, by stage, the hidden ones struck out", async ({ page }) => {
  await serve(page, board)
  const section = page.locator(".fr-board")
  // The room is not a fold: the count is in the head's line under the title.
  await expect(page.locator(".pf-head__meta")).toContainText("3 times shown")
  await expect(page.locator("main details")).toHaveCount(0)
  await expect(section.locator(".fr-board-row")).toHaveCount(4)
  await expect(section.locator(".fr-board-row[data-hidden]")).toHaveCount(1)
  await expect(section.locator("[data-board-hide]")).toHaveCount(3)
  await expect(section.locator('[data-board="4"]')).toContainText("preview")
  await expect(section.locator('[data-board="4"]')).toContainText("narrow size unknown")
  await expect(section.locator('[data-board="2"]')).toContainText("narrow 390×844")
})

test("Hide asks first, then takes the time off the board", async ({ page }) => {
  const deleted = await serve(page, board)
  const row = page.locator('[data-board="2"]')
  await row.hover()
  await row.locator("[data-board-hide]").click()
  await expect(page.locator("#confirm")).toBeVisible()
  await expect(page.locator("#confirm-h")).toHaveText("Hide this time?")
  await page.locator('#confirm button[value="delete"]').click()
  await expect(row).toHaveAttribute("data-hidden", "")
  await expect(row.locator("[data-board-hide]")).toHaveCount(0)
  expect(deleted).toEqual(["DELETE /_/api/board/2"])
})

test("without the table the section says so; with no times it says so", async ({ page }) => {
  await serve(page, null)
  await expect(page.locator(".fr-board")).toContainText("migrations 0004 and 0006")
  await page.unrouteAll()
  await serve(page, [])
  // As a room of its own, an empty board says so.
  await expect(page.locator(".fr-board")).toContainText("No times on the board yet.")
})
