import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import type { InviteView } from "../../apps/site/src/worker/feedback.ts"

// The status as five tiles (#359): each tile says what its sentence says, drawn as a figure, a
// small chart or a badge. The page is served from the fixture, the samples-sized set and an
// empty database, with and without script.

const now = new Date("2026-12-14T09:00:00Z")
const full = buildReport(fixtureRows(), now, fixtureConfig)
const few = buildReport(fixtureRows().slice(0, 3), now, fixtureConfig)
const empty = buildReport([], now, fixtureConfig)

const invite = (key: string, status: InviteView["status"]): InviteView => ({
  key,
  name: `Name ${key}`,
  variant: "a",
  note: "",
  createdAt: "2026-12-16 09:00:00",
  firstSeenAt: null,
  lastSeenAt: null,
  revokedAt: status === "revoked" ? "2026-12-16 11:00:00" : null,
  status,
  feedbackAt: null,
})
const four = (["created", "opened", "feedback", "revoked"] as const).map((s, i) =>
  invite(`K${i}`, s)
)

type Data = { report: typeof full; invites: InviteView[] | null }

async function serve(page: Page, data: Data): Promise<void> {
  await page.goto("/")
  const href = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => {
    for (const link of links) {
      const value = link.getAttribute("href")
      if (value?.startsWith("/_astro/") && value.endsWith(".css")) return value
    }
    return null
  })
  await page.route("**/_feedback-review**", (route: Route) =>
    route.request().resourceType() !== "document"
      ? route.continue()
      : route.fulfill({
          status: 200,
          contentType: "text/html; charset=utf-8",
          body: renderPage(data.report, {
            stylesheet: href,
            config: fixtureConfig,
            persona: null,
            invites: data.invites,
          }),
        })
  )
  await page.goto("/_feedback-review")
}

const tile = (page: Page, id: string) => page.locator(`#fr-status-${id}`)
const body = (page: Page, id: string) => tile(page, id).locator(".fr-tile-body")

test.describe("the status tiles", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("the fixture: five tiles in a row, each with its figure", async ({ page }) => {
    await serve(page, { report: full, invites: four })
    const tiles = page.locator(".fr-status-list > .fr-tile")
    await expect(tiles).toHaveCount(5)
    const tops = await tiles.evaluateAll((n) =>
      n.map((e) => Math.round(e.getBoundingClientRect().top))
    )
    expect(new Set(tops).size).toBe(1)
    await expect(page.locator(".fr-tile .fr-status-link, .fr-tile .fr-status-label")).toHaveText([
      "New",
      "Variants",
      "Flags",
      "Devices",
      "Invitations",
    ])
    // Variants: the leader's letter, its votes, one bar per variant, the rated count.
    await expect(body(page, "variants").locator(".fr-fig")).toContainText("B")
    await expect(body(page, "variants").locator(".fr-fig")).toContainText("5 of 20 votes")
    await expect(body(page, "variants").locator(".fr-vbars > span")).toHaveCount(5)
    await expect(body(page, "variants").locator(".fr-vbars .is-lead")).toHaveCount(1)
    await expect(body(page, "variants")).toContainText("1 of 5 with five ratings")
    // Flags: counted from the notes.
    await expect(body(page, "people").locator(".fr-fig")).toContainText("10")
    await expect(body(page, "people").locator(".fr-badge")).toHaveText(["UnC", "FJ", "QS"])
    await expect(body(page, "people").locator(".fr-num")).toHaveText(["5", "4", "3"])
    // Devices.
    await expect(body(page, "devices").locator(".fr-fig")).toContainText("5")
    await expect(body(page, "devices").locator(".fr-envs > span")).toHaveCount(2)
    await expect(body(page, "devices").locator(".fr-envs .fr-ico")).toHaveCount(2)
    await expect(body(page, "devices")).toContainText("sessions recorded none")
    // Invitations: the count, a stacked bar, four states.
    await expect(body(page, "invitations").locator(".fr-fig")).toContainText("4")
    await expect(body(page, "invitations").locator(".fr-stack > i")).toHaveCount(4)
    await expect(body(page, "invitations").locator(".fr-stack > .is-void")).toHaveCount(1)
    await expect(body(page, "invitations").locator(".fr-keys > span")).toHaveCount(4)
    await expect(body(page, "invitations").locator(".fr-keys .is-void")).toHaveCount(1)
    // The labels link to their sections.
    await expect(tile(page, "invitations").locator("a")).toHaveAttribute("href", "#fr-invites")
    await expect(tile(page, "devices").locator("a")).toHaveCount(0)
  })

  test("the New tile counts the notes after the stored time", async ({ page }) => {
    const byTime = [...full.notes].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
    const since = new Date(new Date(byTime[2]?.receivedAt ?? "").getTime() + 1000).toISOString()
    const newer = full.notes.filter((n) => n.receivedAt > since).length
    await page.goto("/")
    await page.evaluate((v) => {
      localStorage.clear()
      sessionStorage.clear()
      localStorage.setItem("fr-seen", v)
    }, since)
    await serve(page, { report: full, invites: four })
    await expect(body(page, "new").locator(".fr-fig b")).toHaveText(String(newer))
    await expect(body(page, "new").locator(".fr-fig small")).toContainText("since")
  })

  test("the New tile says first visit here", async ({ page }) => {
    await page.goto("/")
    await page.evaluate(() => {
      localStorage.clear()
      sessionStorage.clear()
    })
    await serve(page, { report: full, invites: four })
    await expect(body(page, "new").locator(".fr-fig small")).toHaveText("first visit here")
  })

  test("the Invitations tile follows a revoke", async ({ page }) => {
    await serve(page, { report: full, invites: four })
    await page.locator("#fr-invites > details > summary").click()
    await page.route("**/api/invites/*", (r) =>
      r.fulfill({ status: 200, contentType: "application/json", body: "{}" })
    )
    await page.locator('.fr-inv-row[data-key="K0"] [data-revoke]').click()
    await page.getByRole("button", { name: "Revoke link" }).click()
    await expect(page.locator('#fr-status-invitations [data-inv-n="revoked"]')).toHaveText("2")
    await expect(page.locator('#fr-status-invitations [data-inv-n="created"]')).toHaveText("0")
  })

  test("a small set draws too", async ({ page }) => {
    await serve(page, { report: few, invites: [] })
    await expect(page.locator(".fr-status-list > .fr-tile")).toHaveCount(5)
    await expect(body(page, "invitations")).toContainText("No invitations yet")
  })

  test("an empty database says so in each tile, and the invitations when unreadable", async ({
    page,
  }) => {
    await serve(page, { report: empty, invites: null })
    await expect(page.locator(".fr-status-list > .fr-tile")).toHaveCount(5)
    await expect(body(page, "variants")).toContainText("Nobody rated a variant yet")
    await expect(body(page, "people")).toContainText("No notes yet")
    await expect(body(page, "devices")).toContainText("No sessions yet")
    await expect(body(page, "invitations")).toContainText("could not be read")
  })

  test("without JavaScript the tiles keep every fact, and New is calm", async ({
    page,
    browser,
  }) => {
    await serve(page, { report: full, invites: four })
    const origin = new URL(page.url()).origin
    const html = renderPage(full, { config: fixtureConfig, invites: four })
    const bare = await browser.newContext({ javaScriptEnabled: false, baseURL: origin })
    const plain = await bare.newPage()
    await plain.route("**/_feedback-review", (r) =>
      r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
    )
    await plain.goto("/_feedback-review")
    await expect(plain.locator("#fr-status-people .fr-status-text")).toHaveText(
      "10 of 20 notes carry a flag: Understands but not convinced 5, Feels junior 4, Quick scan 3"
    )
    await expect(plain.locator("#fr-status-variants .fr-fig")).toContainText("5 of 20 votes")
    await expect(plain.locator("#fr-status-new .fr-tile-cap")).toContainText("needs JavaScript")
    await expect(plain.locator("#fr-status-invitations .fr-keys > span")).toHaveCount(4)
    await bare.close()
  })
})

test.describe("the status tiles on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("two in a row, and the persona filter begins on the first screen", async ({ page }) => {
    await serve(page, { report: full, invites: four })
    const box = (sel: string) =>
      page
        .locator(sel)
        .first()
        .evaluate((n) => n.getBoundingClientRect().top + scrollY)
    const filters = await box(".fr-filters")
    const variants = await box("#variants")
    const card = await box(".fr-card")
    const lefts = await page
      .locator(".fr-status-list > .fr-tile")
      .evaluateAll((n) => n.slice(0, 2).map((e) => Math.round(e.getBoundingClientRect().top)))
    expect(lefts[0]).toBe(lefts[1])
    expect(filters, "the persona filter").toBeLessThan(844)
    // The variants row follows the filter and is open by design (ADR 0020), so it is the next
    // thing to reach, not the notes. Where the first note lands is recorded, not asserted.
    expect(variants, "the variants row").toBeLessThan(1.25 * 844)
    test.info().annotations.push({ type: "first note at", description: `${card}px` })
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(wide).toBeLessThanOrEqual(0)
  })
})
