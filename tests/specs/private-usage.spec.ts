import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Browser, type Page, type Route } from "@playwright/test"
import { ROOMS } from "../../apps/site/src/lib/private-rooms.ts"
import { renderFrame } from "../../apps/site/src/worker/private-frame.ts"
import {
  renderUsage,
  renderUsageNumbers,
  TABS,
  usagePeriod,
  usageTab,
  usageView,
} from "../../apps/site/src/worker/private-usage.ts"
import { FIXTURE_END, usageFixtureRows } from "../../apps/site/src/worker/usage-fixture.ts"
import {
  TREND_WORDS,
  deviceFilter,
  findUsage,
  usageBrief,
} from "../../apps/site/src/worker/usage-findings.ts"
import { DAY_MS, readUsage, rowsOfDevice } from "../../apps/site/src/worker/usage-reading.ts"
import { STANDARD, rule } from "../../apps/site/src/worker/usage-standard.ts"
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
  const device = deviceFilter(url)
  const compare = 2 * days <= 180
  const findings = findUsage(rows, { days, now: NOW, device, compare })
  // As the Worker does: the device's rows, read for the period and the one before it.
  const mine = rowsOfDevice(rows, device)
  const usage =
    usageView(url) === "numbers"
      ? renderUsageNumbers(readUsage(mine, { days, now: NOW }), {
          days,
          stage: "production",
          device,
          tab: usageTab(url),
          before: compare ? readUsage(mine, { days, now: NOW - days * DAY_MS }) : null,
          findings,
        })
      : (() => {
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

/** The frame's numbers: where the head, the crumbs, the title and the body sit. */
async function frameNumbers(page: Page, phone: boolean): Promise<void> {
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
}

const NUMBERS = TABS.map((t) => ({
  tab: t,
  path: `/_/usage/?view=numbers${t.id === "path" ? "" : `&tab=${t.id}`}`,
}))

for (const viewport of viewports) {
  test.describe(`${viewport.name} ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })
    const phone = viewport.name === "phone"

    for (const theme of themes) {
      for (const path of ["/_/usage/", ...NUMBERS.map((t) => t.path)]) {
        test(`axe and overflow: ${path} ${theme}`, async ({ page }) => {
          await page.addInitScript((value) => localStorage.setItem("strm-theme", value), theme)
          await open(page, path)
          await expect(page.locator("html")).toHaveAttribute("data-theme", theme)
          // The brief and "How this is judged" open too: their text is checked like the rest.
          if (!path.includes("numbers")) await page.locator(".us-brief summary").click()
          else {
            // The frame's numbers first, before an open details scrolls the page.
            await frameNumbers(page, phone)
            await page.locator(".us-how summary").click()
            const tab = NUMBERS.find((t) => t.path === path)!.tab
            const tabs = page.getByRole("navigation", { name: "Sections" })
            await expect(tabs.locator('[aria-current="page"]')).toHaveText(tab.label)
            await expect(tabs.locator('[aria-current="page"]')).toHaveCount(1)
            const device = page.getByRole("navigation", { name: "Device" })
            await expect(device.locator('[aria-current="page"]')).toHaveAccessibleName(
              "All devices"
            )
          }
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
      await frameNumbers(page, phone)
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
        // "before" only when the period before had visits in the base.
        const marks = await card.locator(".us-mark dt").allTextContents()
        expect([["now"], ["before", "now"]]).toContainEqual(marks)
        if (marks.length === 1) await expect(card).not.toContainText("0 of 0")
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

    test("the path's steps: in order; on a phone, one left edge and one width", async ({
      page,
    }) => {
      await open(page)
      const blocks = page.locator(".us-path__block")
      await expect(blocks).toHaveCount(5)
      const boxes = await blocks.evaluateAll((els) =>
        els.map((el) => {
          const b = el.getBoundingClientRect()
          return { x: b.x, y: b.y, w: b.width, h: b.height }
        })
      )
      if (phone) {
        for (const b of boxes) {
          expect(Math.abs(b.x - boxes[0]!.x)).toBeLessThan(1)
          expect(Math.abs(b.w - boxes[0]!.w)).toBeLessThan(1)
          expect(Math.abs(b.h - boxes[0]!.h)).toBeLessThan(1)
        }
        for (let i = 1; i < boxes.length; i++) {
          expect(boxes[i]!.y).toBeGreaterThanOrEqual(boxes[i - 1]!.y + boxes[i - 1]!.h - 1)
        }
        // The loss marker is its own row, between its two steps.
        const loss = await page.locator(".us-path__gap.is-loss").boundingBox()
        const after = boxes.findIndex((b) => b.y > loss!.y)
        expect(after).toBeGreaterThan(0)
        expect(loss!.y).toBeGreaterThanOrEqual(boxes[after - 1]!.y + boxes[after - 1]!.h - 1)
        expect(loss!.y + loss!.height).toBeLessThanOrEqual(boxes[after]!.y + 1)
      } else {
        for (let i = 1; i < boxes.length; i++) {
          expect(Math.abs(boxes[i]!.y - boxes[0]!.y)).toBeLessThan(1)
          expect(boxes[i]!.x).toBeGreaterThan(boxes[i - 1]!.x + boxes[i - 1]!.w - 1)
          expect(Math.abs(boxes[i]!.w - boxes[0]!.w)).toBeLessThan(1)
        }
      }
    })

    if (!phone) {
      test("the sketches of a row of cards start at one height", async ({ page }) => {
        await open(page)
        const tops = await page
          .locator(".us-card svg.us-sk")
          .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top))
        expect(tops.length).toBeGreaterThan(1)
        for (const t of tops) expect(Math.abs(t - tops[0]!)).toBeLessThan(1)
        // Cards in a row keep one height.
        const cards = await page
          .locator(".us-card")
          .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().bottom))
        for (const c of cards) expect(Math.abs(c - cards[0]!)).toBeLessThan(1)
      })
    }

    test("the device line under each sketch is one line", async ({ page }) => {
      await open(page)
      const where = page.locator(".us-card__where")
      await expect(where).toHaveCount(await cards(page).count())
      const lines = await where.evaluateAll((els) =>
        els.map((el) => ({
          h: el.getBoundingClientRect().height,
          line: parseFloat(getComputedStyle(el).lineHeight),
        }))
      )
      for (const { h, line } of lines) expect(Math.abs(h - line)).toBeLessThan(1)
    })

    test("the head's filters: beside the title; words on a desktop, small on a phone", async ({
      page,
    }) => {
      await open(page)
      const title = await page.locator(".pf-title").boundingBox()
      const period = page.getByRole("navigation", { name: "Period" })
      const device = page.getByRole("navigation", { name: "Device" })
      // Both filters stand in the title's row, at either width.
      for (const group of [period, device]) {
        const box = await group.boundingBox()
        expect(box!.y).toBeLessThan(title!.y + title!.height)
      }
      // A device is a mark with its name; a period is named with its unit at either width.
      const marks = await device.getByRole("link").all()
      expect(marks).toHaveLength(3)
      for (const [i, link] of marks.entries()) {
        await expect(link).toHaveAccessibleName(["All devices", "Phone", "Desktop"][i]!)
        await expect(link).toHaveText("")
        expect((await link.boundingBox())!.width).toBeLessThanOrEqual(32)
      }
      // A mark is drawn: its strokes have a colour (segments make an option's content
      // transparent), and the chosen one's differs from the others'. In both themes.
      for (const theme of themes) {
        await page.evaluate((value) => (document.documentElement.dataset.theme = value), theme)
        const strokes = await device
          .locator(".ui-segs__item svg > *:first-child")
          .evaluateAll((els) => els.map((el) => getComputedStyle(el).stroke))
        for (const stroke of strokes) expect(stroke).not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/)
        expect(strokes[0], theme).not.toBe(strokes[1])
        expect(strokes[1], theme).toBe(strokes[2])
      }
      // Every option is a target of 24 px or more, both ways.
      for (const link of [...marks, ...(await period.getByRole("link").all())]) {
        const box = await link.boundingBox()
        expect(box!.width).toBeGreaterThanOrEqual(24)
        expect(box!.height).toBeGreaterThanOrEqual(24)
      }
      // The focus ring is inside the option, where the scrolling track does not cut it.
      await marks[0]!.focus()
      await page.keyboard.press("Tab")
      await expect(marks[1]!).toBeFocused()
      expect(await marks[1]!.evaluate((el) => getComputedStyle(el).outlineOffset)).toBe("-2px")
      await expect(period.getByRole("link", { name: "7 days" })).toHaveAttribute(
        "aria-current",
        "page"
      )
      const option = await period.getByRole("link", { name: "30 days" }).boundingBox()
      const name = page.locator(".us-seg__name")
      if (phone) {
        // Small: 24 px high, the unit not drawn, "Days" before the numbers.
        expect(option!.height).toBe(24)
        expect(option!.width).toBeLessThan(40)
        await expect(name).toBeVisible()
        await expect(name).toHaveText("Days")
        await expect(period.getByRole("link").first()).toHaveText("7", { useInnerText: true })
      } else {
        expect(option!.height).toBe(32)
        expect(option!.width).toBeGreaterThan(60)
        await expect(name).toBeHidden()
        await expect(period.getByRole("link").first()).toHaveText("7 days")
      }
    })

    test("the device switch changes the cards and the counts", async ({ page }) => {
      await open(page)
      const device = page.getByRole("navigation", { name: "Device" })
      await expect(device.locator('[aria-current="page"]')).toHaveAccessibleName("All devices")
      const sentences = () => page.locator(".us-card__say").allTextContents()
      const all = await sentences()
      const allMeta = await page.locator(".pf-head__meta").textContent()

      // With all devices each sketch says where the affected visits were; not with a device.
      const where = page.locator(".us-card__where")
      await expect(where).toHaveCount(await cards(page).count())
      for (const text of await where.allTextContents()) {
        expect(text).toMatch(/^(\d+ (on (a )?\w+|other)(, )?)+$|^(All|On) /)
      }

      await device.getByRole("link", { name: "Phone" }).click()
      await expect(page).toHaveURL(/\?device=phone$/)
      await expect(where).toHaveCount(0)
      await expect(device.locator('[aria-current="page"]')).toHaveAccessibleName("Phone")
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
      await expect(device.locator('[aria-current="page"]')).toHaveAccessibleName("Desktop")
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

    test("all the numbers: tabs, the period and the device keep each other, a way back", async ({
      page,
    }) => {
      await open(page)
      await page.getByRole("link", { name: "Every count" }).click()
      await expect(page).toHaveURL(/\?view=numbers$/)
      const funnel = page.getByRole("list", { name: "The funnel" })
      const first = funnel.locator("li").first().locator(".us-bars__n")
      await expect(first).toHaveText(String(visitsIn(7)))
      const tabs = page.getByRole("navigation", { name: "Sections" })
      await tabs.getByRole("link", { name: "Game" }).click()
      await expect(page).toHaveURL(/\?view=numbers&tab=game$/)
      await expect(page.getByRole("heading", { name: "Where the game catches" })).toBeVisible()
      await expect(page.getByRole("heading", { name: "The funnel" })).toHaveCount(0)

      const periods = page.getByRole("navigation", { name: "Period" })
      await periods.getByRole("link", { name: "30 days" }).click()
      await expect(page).toHaveURL(/\?days=30&view=numbers&tab=game$/)
      await expect(tabs.locator('[aria-current="page"]')).toHaveText("Game")
      const device = page.getByRole("navigation", { name: "Device" })
      await device.getByRole("link", { name: "Phone" }).click()
      await expect(page).toHaveURL(/\?days=30&device=phone&view=numbers&tab=game$/)
      await expect(device.locator('[aria-current="page"]')).toHaveAccessibleName("Phone")
      await expect(page.locator(".pf-head__meta")).toContainText("phone visits")
      await tabs.getByRole("link", { name: "Path" }).click()
      await expect(page).toHaveURL(/\?days=30&device=phone&view=numbers$/)

      await page.getByRole("link", { name: "Back to what to look at" }).click()
      await expect(page).toHaveURL(/\?days=30&device=phone$/)
      await expect(page.locator(".us-path__step")).toHaveCount(5)
    })

    test("a judged row: its mark and words; too few: none; moves only with a period before", async ({
      page,
    }) => {
      await open(page, "/_/usage/?view=numbers&tab=game&days=30")
      const bad = page.locator(".us-judged li.is-bad")
      const good = page.locator(".us-judged li.is-good")
      expect((await bad.count()) + (await good.count())).toBeGreaterThan(0)
      for (const row of await bad.all()) {
        await expect(row.locator(".us-flag.is-bad [aria-hidden]")).toHaveText("!")
        await expect(row.locator(".us-flag.is-bad .ui-visually-hidden")).toHaveText("look at this")
      }
      for (const row of await good.all()) {
        await expect(row.locator(".us-flag.is-good [aria-hidden] svg.us-tick")).toBeAttached()
        await expect(row.locator(".us-flag.is-good .ui-visually-hidden")).toHaveText("good")
      }
      // The colour is on the mark and the bar, never the row.
      const ground = await page
        .locator(".us-judged li.is-bad, .us-judged li.is-good")
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor)
      expect(ground).toBe("rgba(0, 0, 0, 0)")
      // Thirty days before thirty days had no visits: nothing to compare with, no move.
      await expect(page.locator(".us-move [aria-hidden]")).toHaveCount(0)
      // Seven days: the week before had visits, so the counts move.
      await page.goto("/_/usage/?view=numbers")
      await expect(page.locator(".us-move [aria-hidden]").first()).toBeAttached()

      // 180 days: no period before, so no move anywhere.
      await page.goto("/_/usage/?view=numbers&tab=game&days=all")
      await expect(page.locator(".us-judged li").first()).toBeVisible()
      await expect(page.locator(".us-move [aria-hidden]")).toHaveCount(0)

      // The last morning: too few in every base; no mark on those rows.
      await page.unrouteAll()
      await serve(page, await stylesheetOf(page), fewRows)
      await page.goto("/_/usage/?view=numbers&tab=game")
      const few = page.locator(".us-judged li.is-few")
      expect(await few.count()).toBeGreaterThan(0)
      await expect(few.locator(".us-flag.is-bad, .us-flag.is-good")).toHaveCount(0)
    })

    test("how this is judged: drawn from the standard", async ({ page }) => {
      const seen = new Set<string>()
      for (const { path } of NUMBERS) {
        await open(page, path)
        await page.locator(".us-how summary").click()
        const rows = await page
          .locator(".us-how tbody tr")
          .evaluateAll((trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent ?? "")))
        for (const [label, good, bad] of rows) {
          const m = STANDARD.find((x) => x.label === label)
          expect(m, label).toBeTruthy()
          expect([good, bad]).toEqual([rule(m!).good, rule(m!).bad])
          seen.add(m!.id)
        }
        await page.unrouteAll()
      }
      expect([...seen].sort()).toEqual(STANDARD.map((m) => m.id).sort())
    })

    test("audience: visits by campaign, and a tagged link made from the registry", async ({
      page,
      context,
    }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"])
      await open(page, "/_/usage/?view=numbers&tab=audience")
      await expect(page.getByRole("heading", { name: "Visits by campaign" })).toBeVisible()
      await expect(
        page.locator('section[aria-labelledby="us-campaigns"] tbody tr').first()
      ).toBeVisible()
      await page.getByText("Make a tagged link").click()
      const form = page.locator("[data-us-builder]")
      await expect(form).toBeVisible()
      await expect(page.locator("[data-us-examples]")).toBeHidden()
      const link = form.locator('input[name="link"]')
      await expect(link).toHaveValue(
        "https://strm.dev/?utm_source=linkedin&utm_medium=post&utm_campaign=premiere-2027-01"
      )
      await form.locator('select[name="page"]').selectOption("/cv/")
      await form.locator('select[name="source"]').selectOption("mail")
      await form.locator('select[name="medium"]').selectOption("cv")
      await expect(link).toHaveValue(
        "https://strm.dev/cv/?utm_source=mail&utm_medium=cv&utm_campaign=premiere-2027-01"
      )
      await form.locator('select[name="campaign"]').selectOption("")
      await expect(link).toHaveValue("https://strm.dev/cv/?utm_source=mail&utm_medium=cv")
      await form.getByRole("button", { name: "Copy the link" }).click()
      await expect(form.locator("[data-us-link-copied]")).toHaveText("Copied")
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        "https://strm.dev/cv/?utm_source=mail&utm_medium=cv"
      )
      // Open, it passes axe and does not overflow.
      const results = await new AxeBuilder({ page }).analyze()
      expect(results.violations.map((v) => v.id)).toEqual([])
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )
      expect(overflow).toBeLessThanOrEqual(0)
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
      await expect(page.getByRole("link", { name: "Every count" })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )
      expect(overflow).toBeLessThanOrEqual(0)

      // Without script the link builder shows the registry and two links written out.
      await page.goto("/_/usage/?view=numbers&tab=audience")
      await page.getByText("Make a tagged link").click()
      await expect(page.locator("[data-us-builder]")).toBeHidden()
      await expect(page.locator("[data-us-examples]")).toBeVisible()
      await expect(page.locator(".us-registry")).toBeVisible()
      await page.goto("/_/usage/")

      // Every count: the tabs are links; each is drawn whole by the server.
      await page.getByRole("link", { name: "Every count" }).click()
      await expect(page.getByRole("list", { name: "The funnel" })).toBeVisible()
      for (const tab of TABS.slice(1)) {
        await page
          .getByRole("navigation", { name: "Sections" })
          .getByRole("link", { name: tab.label })
          .click()
        await expect(page).toHaveURL(new RegExp(`tab=${tab.id}$`))
        await expect(page.locator(".us-how")).toBeAttached()
      }
      await context.close()
    })
  }
})
