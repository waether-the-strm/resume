import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Browser, type Page, type Route } from "@playwright/test"
import { ROOMS } from "../../apps/site/src/lib/private-rooms.ts"
import { renderFrame } from "../../apps/site/src/worker/private-frame.ts"
import {
  renderUsage,
  renderUsageNumbers,
  usagePeriod,
  usageView,
} from "../../apps/site/src/worker/private-usage.ts"
import { FIXTURE_END, usageFixtureRows } from "../../apps/site/src/worker/usage-fixture.ts"
import {
  TREND_WORDS,
  deviceFilter,
  findUsage,
  usageBrief,
} from "../../apps/site/src/worker/usage-findings.ts"
import { readUsage } from "../../apps/site/src/worker/usage-reading.ts"
import type { StoredUsageRow } from "../../apps/site/src/worker/usage.ts"

// The Usage room of /_/ (#415), drawn from the deterministic fixture by the same renderers the
// Worker calls and served to the document request, as private-shell.spec.ts does. No real rows.
// The default view is what to look at; `?view=numbers` is every count.

const NOW = FIXTURE_END + 3_600_000
const allRows = usageFixtureRows()
// The last morning only: a handful of visits, too few to say what to look at.
const fewRows = allRows.filter((r) => r.receivedAt >= "2026-12-19 06")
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
  for (const r of allRows) {
    const at = Date.parse(`${r.receivedAt.replace(" ", "T")}Z`)
    if (at >= start && at <= NOW) seen.add(r.visit)
  }
  return seen.size
}

async function stylesheetOf(page: Page): Promise<string> {
  const home = await page.goto("/")
  const href = /href="(\/_astro\/[^"]+\.css)"/.exec((await home?.text()) ?? "")?.[1]
  expect(href, "the built strm-ui stylesheet").toBeTruthy()
  return href as string
}

function pageFor(url: URL, stylesheet: string, rows: StoredUsageRow[]): string {
  const days = usagePeriod(url)
  const usage =
    usageView(url) === "numbers"
      ? renderUsageNumbers(readUsage(rows, { days, now: NOW }), { days, stage: "production" })
      : (() => {
          const device = deviceFilter(url)
          const findings = findUsage(rows, { days, now: NOW, device, compare: 2 * days <= 180 })
          return renderUsage(findings, {
            days,
            stage: "production",
            device,
            brief: usageBrief(findings, "production"),
          })
        })()
  return renderFrame({ url, room, title: room.title, ...usage, stylesheet, signOut: true })
}

async function serve(page: Page, stylesheet: string, rows: StoredUsageRow[]): Promise<void> {
  await page.route("**/_/usage/**", (route: Route) => {
    if (route.request().resourceType() !== "document") return route.continue()
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: pageFor(new URL(route.request().url()), stylesheet, rows),
    })
  })
}

async function open(page: Page, path = "/_/usage/", rows = allRows): Promise<void> {
  await serve(page, await stylesheetOf(page), rows)
  await page.goto(path)
  await expect(page.locator("html.js")).toBeAttached()
}

const cards = (page: Page) => page.locator(".us-card")

for (const viewport of viewports) {
  test.describe(`${viewport.name} ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })
    const phone = viewport.name === "phone"

    for (const theme of themes) {
      for (const path of ["/_/usage/", "/_/usage/?view=numbers"]) {
        test(`axe and overflow: ${path} ${theme}`, async ({ page }) => {
          await page.addInitScript((value) => localStorage.setItem("strm-theme", value), theme)
          await open(page, path)
          await expect(page.locator("html")).toHaveAttribute("data-theme", theme)
          // The brief open too: its text is checked like the rest.
          if (!path.includes("numbers")) await page.locator(".us-brief summary").click()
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
    }

    test("the head and the body sit where the frame puts every room", async ({ page }) => {
      await open(page)
      const box = async (selector: string) => {
        const b = await page.locator(selector).first().boundingBox()
        expect(b, selector).not.toBeNull()
        return b as { x: number; y: number; width: number; height: number }
      }
      const head = await box(".pf-head")
      const first = await box(".pf-head + *")
      expect(first.x).toBe(head.x)
      expect((await box(".pf-crumbs")).x).toBe(head.x)
      if (phone) {
        expect((await box(".pf-bar")).height).toBe(69)
        expect(head.x).toBe(16)
      } else {
        expect(head.x).toBe(280)
        expect((await box(".pf-crumbs")).y).toBe(48)
      }
      expect(Math.abs((await box("h1.pf-title")).y - (phone ? 132 : 79))).toBeLessThan(1)
    })

    test("at most three cards, each a sentence, a sketch and a trend word", async ({ page }) => {
      await open(page)
      const count = await cards(page).count()
      expect(count).toBeGreaterThan(0)
      expect(count).toBeLessThanOrEqual(3)
      for (let i = 0; i < count; i++) {
        const card = cards(page).nth(i)
        await expect(card.locator(".us-card__say")).toHaveText(/\d+ of \d+ visits/)
        await expect(card.locator("svg.us-sk")).toBeVisible()
        await expect(card.locator("svg.us-sk")).toHaveAttribute("aria-hidden", "true")
        await expect(card.locator(".us-sk-spot, .us-sk-hit").first()).toBeAttached()
        const word = (await card.locator(".us-trend__word").textContent())?.trim() ?? ""
        expect(TREND_WORDS as readonly string[]).toContain(word)
        await expect(card.locator(".us-mark dt")).toHaveText(["before", "now"])
        await expect(card.locator(".us-dots i").first()).toBeVisible()
      }
      // Side by side when the column is wide, stacked when narrow.
      if (count > 1) {
        const a = await cards(page).nth(0).boundingBox()
        const b = await cards(page).nth(1).boundingBox()
        if (phone) expect(b!.y).toBeGreaterThan(a!.y + a!.height - 1)
        else expect(Math.abs(b!.y - a!.y)).toBeLessThan(1)
      }
      // The path: five blocks, the biggest loss said in words.
      const steps = page.locator(".us-path__step")
      await expect(steps).toHaveCount(5)
      await expect(steps.first()).toContainText(String(visitsIn(7)))
      await expect(page.locator(".us-path__gap.is-loss")).toHaveText("most leave here")
    })

    test("the device switch changes the cards and the counts", async ({ page }) => {
      await open(page)
      const device = page.getByRole("navigation", { name: "Device" })
      await expect(device.locator('[aria-current="page"]')).toHaveText("All")
      const sentences = () => page.locator(".us-card__say").allTextContents()
      const all = await sentences()
      const allMeta = await page.locator(".pf-head__meta").textContent()

      await device.getByRole("link", { name: "Phone" }).click()
      await expect(page).toHaveURL(/\?device=phone$/)
      await expect(device.locator('[aria-current="page"]')).toHaveText("Phone")
      await expect(page.locator(".pf-head__meta")).toContainText("phone visits")
      await expect(page.locator("svg.us-sk--phone").first()).toBeVisible()
      const phoneCards = await sentences()
      expect(phoneCards).not.toEqual(all)

      // The period keeps the device.
      const period = page.getByRole("navigation", { name: "Period" })
      await expect(period.getByRole("link", { name: "30 days" })).toHaveAttribute(
        "href",
        "?days=30&device=phone"
      )

      await device.getByRole("link", { name: "Desktop" }).click()
      await expect(page).toHaveURL(/\?device=desktop$/)
      await expect(device.locator('[aria-current="page"]')).toHaveText("Desktop")
      await expect(page.locator("svg.us-sk--desktop").first()).toBeVisible()
      const desktopCards = await sentences()
      expect(desktopCards).not.toEqual(phoneCards)
      expect(await page.locator(".pf-head__meta").textContent()).not.toEqual(allMeta)
    })

    test("too few: one sentence and the path", async ({ page }) => {
      await open(page, "/_/usage/", fewRows)
      await expect(page.locator(".us .pf-lead")).toHaveText(
        /^Only \d+ visits? did anything in this period: too few to say what to look at\.$/
      )
      await expect(cards(page)).toHaveCount(0)
      await expect(page.locator(".us-path__step")).toHaveCount(5)
    })

    test("the brief is in the page; with script, a button copies it", async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"])
      await open(page)
      const pre = page.locator("#us-brief")
      await expect(pre).toBeAttached()
      await expect(pre).toContainText("PATH")
      expect(await pre.textContent()).not.toMatch(/samplevisit/)
      await page.getByText("What will be copied").click()
      await expect(pre).toBeVisible()
      const button = page.getByRole("button", { name: "Copy for AI" })
      await expect(button).toBeVisible()
      await button.click()
      await expect(page.locator("[data-us-copied]")).toHaveText("Copied")
      const copied = await page.evaluate(() => navigator.clipboard.readText())
      expect(copied).toBe(await pre.textContent())
    })

    test("all the numbers: the old sections, the period, a way back", async ({ page }) => {
      await open(page)
      await page.getByRole("link", { name: "All the numbers" }).click()
      await expect(page).toHaveURL(/\?view=numbers$/)
      const funnel = page.getByRole("list", { name: "The funnel" })
      const first = funnel.locator("li").first().locator(".us-bars__n")
      await expect(first).toHaveText(String(visitsIn(7)))
      for (const h of ["The funnel", "Device and control", "Friction", "Visits by country"]) {
        await expect(page.getByRole("heading", { name: h, level: 2 })).toBeVisible()
      }
      const periods = page.getByRole("navigation", { name: "Period" })
      await expect(periods.locator('[aria-current="page"]')).toHaveText("7 days")
      await periods.getByRole("link", { name: "30 days" }).click()
      await expect(page).toHaveURL(/\?days=30&view=numbers$/)
      await expect(first).toHaveText(String(visitsIn(30)))
      await periods.getByRole("link", { name: /^All/ }).click()
      await expect(first).toHaveText(String(visitsIn(180)))
      await page.getByRole("link", { name: "Back to what to look at" }).click()
      await expect(page).toHaveURL(/\?days=all$/)
      await expect(page.locator(".us-path__step")).toHaveCount(5)
    })
  })
}

test.describe("without JavaScript", () => {
  async function noScript(browser: Browser, width: number, height: number) {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width, height },
    })
    const page = await context.newPage()
    const home = await page.goto("/")
    const stylesheet = /href="(\/_astro\/[^"]+\.css)"/.exec((await home?.text()) ?? "")?.[1]
    expect(stylesheet, "the built strm-ui stylesheet").toBeTruthy()
    await serve(page, stylesheet as string, allRows)
    await page.goto("/_/usage/")
    return { context, page }
  }

  for (const [name, width, height] of [
    ["desktop", 1280, 800],
    ["phone", 390, 844],
  ] as const) {
    test(`the page is complete; the copy button is not drawn (${name})`, async ({ browser }) => {
      const { context, page } = await noScript(browser, width, height)
      await expect(page.locator(".us-card").first()).toBeVisible()
      await expect(page.locator(".us-path__step")).toHaveCount(5)
      await expect(page.getByRole("button", { name: "Copy for AI" })).toBeHidden()
      await page.getByText("What will be copied").click()
      await expect(page.locator("#us-brief")).toBeVisible()
      await expect(page.getByRole("link", { name: "All the numbers" })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )
      expect(overflow).toBeLessThanOrEqual(0)
      await context.close()
    })
  }
})
