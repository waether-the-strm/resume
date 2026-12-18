import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"

// The notes of the feedback panel as one-line rows (#362): the row's height and its hover facts,
// an open note that says each thing once, the one-by-one head, the two quiet lists, and the
// page without JavaScript.

const report = buildReport(fixtureRows(), new Date("2026-12-14T09:00:00Z"), fixtureConfig)

async function serve(page: Page): Promise<void> {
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
      body: renderPage(report, { stylesheet: href, config: fixtureConfig }),
    })
  })
  await page.goto("/_feedback-review")
}

const card = (page: Page, session: string) => page.locator(`.fr-card[data-session="${session}"]`)
const height = (locator: ReturnType<Page["locator"]>) =>
  locator.evaluate((node) => node.getBoundingClientRect().height)

test.describe("at 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false })

  test("a row is 44px, a list of 20 is under 1000px", async ({ page }) => {
    await serve(page)
    const rows = page.locator(".fr-notes > .fr-card > .fr-row")
    await expect(rows).toHaveCount(20)
    for (const h of await rows.evaluateAll((nodes) =>
      nodes.map((n) => n.getBoundingClientRect().height)
    )) {
      expect(h).toBe(44)
    }
    const list = await height(page.locator("#notes"))
    expect(list).toBeLessThan(1000)
  })

  test("a row holds the letter, the bars, the friction, the badges and the device", async ({
    page,
  }) => {
    await serve(page)
    const row = card(page, "fixture-noa").locator(".fr-row")
    await expect(row.locator(".fr-letter")).toHaveAttribute("title", /^Variant /)
    await expect(row.locator(".fr-mini b")).toHaveCount(3)
    await expect(row.locator(".fr-mini")).toHaveAttribute("aria-label", /^Clarity \d, level \d/)
    await expect(row.locator(".fr-snippet")).toContainText("Clear and not convincing")
    await expect(row.locator(".fr-badge")).toHaveCount(2)
    await expect(row.locator(".fr-ico title")).toHaveCount(1)
  })

  test("hover brings the numbers, the persona and the date without changing the row", async ({
    page,
  }) => {
    await serve(page)
    const row = card(page, "fixture-noa").locator(".fr-row")
    const meta = row.locator(".fr-note-meta")
    const before = await row.evaluate((node) => ({
      h: node.getBoundingClientRect().height,
      name: node.querySelector(".fr-name")?.getBoundingClientRect().left,
      letter: node.querySelector(".fr-letter")?.getBoundingClientRect().left,
    }))
    await expect(meta).toHaveCSS("opacity", "0")
    await row.hover()
    await expect(meta).toHaveCSS("opacity", "1")
    await expect(meta.locator(".fr-note-nums")).toBeVisible()
    await expect(meta.locator(".fr-note-persona")).toBeVisible()
    await expect(meta.locator(".fr-note-date")).toBeVisible()
    const after = await row.evaluate((node) => ({
      h: node.getBoundingClientRect().height,
      name: node.querySelector(".fr-name")?.getBoundingClientRect().left,
      letter: node.querySelector(".fr-letter")?.getBoundingClientRect().left,
    }))
    expect(after).toEqual(before)
  })

  test("an open note says each thing once", async ({ page }) => {
    await serve(page)
    const noa = card(page, "fixture-noa")
    await noa.locator(".fr-row").click()
    const row = noa.locator(".fr-row")
    await expect(row).toHaveAttribute("aria-expanded", "true")
    // The head: the letter, the name, the date. No bars, no badges, no numbers, no persona.
    await expect(row.locator(".fr-mini")).toBeHidden()
    await expect(row.locator(".fr-note-flags")).toBeHidden()
    await expect(row.locator(".fr-note-nums")).toBeHidden()
    await expect(row.locator(".fr-note-persona")).toBeHidden()
    await expect(row.locator(".fr-note-date")).toBeVisible()
    const body = noa.locator(".fr-body")
    // One date: the body's head is for the one-by-one reader only.
    await expect(body.locator(".fr-card-head")).toBeHidden()
    await expect(body.locator(".fr-flag")).toHaveCount(2)
    await expect(body.locator(".fr-flag .fr-badge")).toHaveCount(2)
    await expect(body.locator(".fr-flag").first()).toContainText("Understands but not convinced")
    await expect(body.locator(".fr-facts")).toContainText("Persona")
    await expect(body.locator(".fr-facts")).toContainText("Favourite")
    await expect(body.locator(".fr-score")).toHaveCount(3)
    await expect(body.locator(".fr-score .fr-mark.fr-tone").first()).toBeVisible()
    await expect(body).not.toContainText("/5")
    await expect(body.locator(".fr-facts")).not.toContainText("Rated")
    await expect(body.locator(".fr-danger-quiet")).toHaveText("Delete session")
    // Same disclosure: a second click closes it and the id is the address.
    await expect(noa).toHaveAttribute("id", /^note-/)
    await row.click()
    await expect(row).toHaveAttribute("aria-expanded", "false")
  })

  test("one by one: the letter, quiet, then the name large, the date at the right", async ({
    page,
  }) => {
    await serve(page)
    await page.getByRole("button", { name: "One by one" }).click()
    const head = page.locator(".fr-card.is-current .fr-card-head")
    await expect(head).toBeVisible()
    await expect(head.locator(".fr-name-big .fr-note-var")).toBeVisible()
    const box = await head.evaluate((node) => {
      const name = node.querySelector(".fr-name-big")?.getBoundingClientRect()
      const time = node.querySelector("time")?.getBoundingClientRect()
      return { nameRight: name?.right ?? 0, timeLeft: time?.left ?? 0 }
    })
    expect(box.timeLeft).toBeGreaterThanOrEqual(box.nameRight)
    await page.getByRole("button", { name: "Next" }).click()
    await expect(page.locator("#pos")).toHaveText("2 / 20")
  })

  test("the two quiet lists are rows of the grid, with a Delete that shows on hover", async ({
    page,
  }) => {
    await serve(page)
    for (const [id, selector] of [
      ["#silent-h", ".fr-silent-row"],
      ["#legacy-h", ".fr-legacy-row"],
    ] as const) {
      await page.locator(id).click()
      const rows = page.locator(selector)
      await expect(rows.first()).toBeVisible()
      await expect(page.locator(`${selector} .fr-quiet-date time`).first()).toBeVisible()
      expect(await height(rows.first())).toBe(44)
      const del = rows.first().locator(".fr-danger-quiet")
      await expect(del).toHaveCSS("opacity", "0")
      await rows.first().hover()
      await expect(del).toHaveCSS("opacity", "1")
    }
    await expect(page.locator(".fr-legacy-row .fr-mini").first()).toHaveAttribute(
      "aria-label",
      /Visuals \d, Clarity \d, Tone \d \(scales of the first form\)/
    )
  })
})

test.describe("at 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test("a row has two lines, the second is the friction", async ({ page }) => {
    await serve(page)
    const row = card(page, "fixture-noa").locator(".fr-row")
    const h = await height(row)
    expect(h).toBeGreaterThan(44)
    expect(h).toBeLessThan(90)
    const tops = await row.evaluate((node) => [
      node.querySelector(".fr-name")?.getBoundingClientRect().top ?? 0,
      node.querySelector(".fr-snippet")?.getBoundingClientRect().top ?? 0,
    ])
    expect(tops[1]).toBeGreaterThan(tops[0] as number)
    await expect(row.locator(".fr-note-meta")).toBeHidden()
    const widths = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      window.innerWidth,
    ])
    expect(widths[0]).toBeLessThanOrEqual(widths[1] as number)
  })
})

test("without JavaScript every fact of a note can be read", async ({ page, browser }) => {
  await serve(page)
  const origin = new URL(page.url()).origin
  const html = renderPage(report, { config: fixtureConfig })
  const bare = await browser.newContext({ javaScriptEnabled: false, baseURL: origin })
  const plain = await bare.newPage()
  await plain.route("**/_feedback-review", (route) =>
    route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
  )
  await plain.goto("/_feedback-review")
  const ada = plain.locator("#note-sub-ada-0001-body")
  await expect(ada.locator(".fr-friction")).toBeVisible()
  await expect(ada.locator(".fr-facts")).toContainText("Persona")
  await expect(ada.locator(".fr-score")).toHaveCount(3)
  await expect(plain.locator("#note-sub-ada-0001 .fr-note-date")).toBeVisible()
  await bare.close()
})
