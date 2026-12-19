import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import { feedbackConfig } from "../../apps/site/src/testing/config.ts"

// The variants as one row of cards beside a rail of labels (#360): which cards fold, "Show all",
// the remembered state, the flags counted from the notes, the render without JavaScript and the
// widths. The Worker page is served from the fixture on the preview origin, as in the other
// feedback specs.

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
    const asked = new URL(route.request().url()).searchParams.get("persona")
    const persona = fixtureConfig.personas.find((p) => p.id === asked)?.id ?? null
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: renderPage(report, { stylesheet: href, config: fixtureConfig, persona, invites: [] }),
    })
  })
  await page.goto("/_feedback-review")
}

const card = (page: Page, id: string) => page.locator(`.fr-vcard[data-variant="${id}"]`)
const openIds = (page: Page) =>
  page
    .locator(".fr-vcard:not(.is-min)")
    .evaluateAll((n) => n.map((c) => (c as HTMLElement).dataset.variant))

test.describe("the variants row at 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("three cards are open and the rest are strips: fewest votes, then fewest ratings fold", async ({
    page,
  }) => {
    await serve(page)
    await expect(page.locator(".fr-vcard")).toHaveCount(5)
    await expect(page.locator(".fr-vcard.is-min")).toHaveCount(2)
    // Favourite votes (and ratings) of the fixture: B 5, A 4, Default 3 and 4 rated, C 3, D 3.
    const open = await openIds(page)
    expect(open).toHaveLength(3)
    const votes = await page.locator(".fr-vcard").evaluateAll((nodes) =>
      nodes.map((n) => ({
        id: (n as HTMLElement).dataset.variant,
        min: n.classList.contains("is-min"),
        votes: Number(n.querySelector(".fr-vfav .fr-vnum")?.textContent?.replace("Favourite", "")),
        rated: Number(n.querySelector(".fr-testers")?.textContent),
      }))
    )
    const worstOpen = votes.filter((v) => !v.min)
    const best = votes.filter((v) => v.min)
    for (const o of worstOpen)
      for (const f of best)
        expect(o.votes > f.votes || (o.votes === f.votes && o.rated >= f.rated)).toBe(true)
    // A strip says what it is and has a control that opens it.
    const strip = page.locator(".fr-vcard.is-min .fr-vstrip").first()
    await expect(strip).toBeVisible()
    await expect(strip).toHaveAttribute("aria-expanded", "false")
    await expect(page.locator(".fr-vcard:not(.is-min) .fr-vfold").first()).toHaveAttribute(
      "aria-expanded",
      "true"
    )
  })

  test("the quotes are under a native details, closed to begin with", async ({ page }) => {
    await serve(page)
    const details = page.locator(".fr-vcard:not(.is-min) .fr-vquotes").first()
    await expect(details).toHaveJSProperty("open", false)
    await expect(details.locator("summary")).toContainText("friction quote")
    await details.locator("summary").click()
    await expect(details.locator(".fr-quote").first()).toBeVisible()
    await expect(details.locator(".fr-quote-by a").first()).toHaveAttribute("href", /^#/)
  })

  test("three cards, two strips and the rail fit: no sideways scroll, the page does not overflow", async ({
    page,
  }) => {
    await serve(page)
    const m = await page.evaluate(() => {
      const scroller = document.querySelector(".fr-vscroll") as HTMLElement
      return {
        scroll: scroller.scrollWidth,
        client: scroller.clientWidth,
        page: document.documentElement.scrollWidth,
        view: window.innerWidth,
      }
    })
    expect(m.scroll).toBeLessThanOrEqual(m.client)
    expect(m.page).toBeLessThanOrEqual(m.view)
  })

  test("the rows of the rail and of every card line up", async ({ page }) => {
    await serve(page)
    const rows = await page.evaluate(() => {
      const bottom = (el: Element | null) => Math.round(el?.getBoundingClientRect().bottom ?? -1)
      const rail = [...document.querySelectorAll(".fr-vrail > span")]
      const cards = [...document.querySelectorAll(".fr-vcard:not(.is-min)")]
      return {
        rail: rail.map(bottom),
        cards: cards.map((c) => [...c.querySelectorAll(".fr-vaxis")].map(bottom)),
        favs: cards.map((c) =>
          Math.round(c.querySelector(".fr-vfav")?.getBoundingClientRect().top ?? 0)
        ),
      }
    })
    for (const axes of rows.cards) {
      expect(axes).toHaveLength(3)
      axes.forEach((b, i) =>
        expect(Math.abs(b - (rows.rail[2 + i] as number))).toBeLessThanOrEqual(3)
      )
    }
    expect(new Set(rows.favs).size).toBe(1)
  })

  test("Show all opens every card and then reads Show 3", async ({ page }) => {
    await serve(page)
    const all = page.locator("#fr-vall")
    await expect(all).toHaveText("Show all 5")
    await all.click()
    await expect(page.locator(".fr-vcard.is-min")).toHaveCount(0)
    await expect(all).toHaveText("Show 3")
    await all.click()
    await expect(page.locator(".fr-vcard.is-min")).toHaveCount(2)
    await expect(all).toHaveText("Show all 5")
  })

  test("a card folds and opens on its own, and the state is remembered", async ({ page }) => {
    await serve(page)
    const before = await openIds(page)
    const first = before[0] as string
    await card(page, first).locator(".fr-vfold").click()
    await expect(card(page, first)).toHaveClass(/is-min/)
    const folded = page.locator(".fr-vcard.is-min .fr-vstrip").first()
    await expect(page.locator("#fr-vall")).toHaveText("Show all 5")
    await page.reload()
    await expect(card(page, first)).toHaveClass(/is-min/)
    await card(page, first).locator(".fr-vstrip").click()
    await expect(card(page, first)).not.toHaveClass(/is-min/)
    await expect(folded).toBeVisible()
    await page.reload()
    await expect(card(page, first)).not.toHaveClass(/is-min/)
  })

  test("the flags of a card are counted from the notes of that variant", async ({ page }) => {
    await serve(page)
    for (const id of ["a", "b"]) {
      const expected = new Map<string, number>()
      for (const n of report.notes.filter((x) => x.variantRated === id))
        for (const f of n.flags) expected.set(f, (expected.get(f) ?? 0) + 1)
      const shown = await card(page, id)
        .locator(".fr-vflag")
        .evaluateAll((nodes) => nodes.map((n) => Number(n.querySelector(".fr-vnum")?.textContent)))
      expect(shown.reduce((s, n) => s + n, 0)).toBe(
        [...expected.values()].reduce((s, n) => s + n, 0)
      )
      expect(shown).toHaveLength(expected.size)
    }
  })

  test("the persona filter narrows the variants", async ({ page }) => {
    await serve(page)
    await page.getByRole("link", { name: /^Hiring/ }).click()
    await expect(page).toHaveURL(/persona=hiring/)
    const rated = await page.locator(".fr-testers").allTextContents()
    expect(rated.map(Number).reduce((s, n) => s + n, 0)).toBe(5)
    await expect(page.locator("#matrix-h")).toContainText("5")
  })
})

test.describe("the variants row at 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test("the row scrolls inside its container and the page does not", async ({ page }) => {
    await serve(page)
    const m = await page.evaluate(() => {
      const scroller = document.querySelector(".fr-vscroll") as HTMLElement
      return {
        scroll: scroller.scrollWidth,
        client: scroller.clientWidth,
        page: document.documentElement.scrollWidth,
        view: window.innerWidth,
      }
    })
    expect(m.scroll).toBeGreaterThan(m.client)
    expect(m.page).toBeLessThanOrEqual(m.view)
    // The rail stays at the left while the row scrolls.
    const rail = page.locator(".fr-vrail")
    const left = async () => Math.round((await rail.boundingBox())?.x ?? -1)
    const at = await left()
    await page.locator(".fr-vscroll").evaluate((n) => (n.scrollLeft = 150))
    expect(Math.abs((await left()) - at)).toBeLessThanOrEqual(1)
  })
})

test.describe("the variants without JavaScript", () => {
  test.use({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false })

  test("every card is open and every fact is readable", async ({ page }) => {
    await page.route("**/_feedback-review", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: renderPage(report, { config: fixtureConfig }),
      })
    )
    await page.goto("/_feedback-review")
    await expect(page.locator(".fr-vcard")).toHaveCount(5)
    await expect(page.locator(".fr-vcard.is-min")).toHaveCount(0)
    for (const c of await page.locator(".fr-vcard").all()) {
      await expect(c.locator(".fr-vhead h3")).toBeVisible()
      await expect(c.locator(".fr-vfav")).toBeVisible()
      await expect(c.locator(".fr-vstrip")).toBeHidden()
    }
    await expect(page.locator(".fr-vfold").first()).toBeHidden()
    await expect(page.locator("#fr-vall")).toBeHidden()
    await expect(page.locator(".fr-vquotes summary").first()).toBeVisible()
  })
})

test.describe("the rail with the real words of the scales", () => {
  // The fixture's scale ends are short ("Still unclear"); the real ones are a line each
  // ("Someone who shapes the product"). They wrap inside the rail and never run over a card.
  test("no scale end leaves the rail", async ({ page }) => {
    await page.goto("/")
    const href = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => {
      for (const link of links) {
        const value = link.getAttribute("href")
        if (value?.startsWith("/_astro/") && value.endsWith(".css")) return value
      }
      return null
    })
    const config = { ...fixtureConfig, scales: feedbackConfig.scales }
    await page.route("**/_feedback-review**", async (route: Route) => {
      if (route.request().resourceType() !== "document") return route.continue()
      return route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: renderPage(report, { stylesheet: href as string, config, invites: [] }),
      })
    })
    await page.goto("/_feedback-review")
    const m = await page.evaluate(() => {
      const rail = document.querySelector(".fr-vrail") as HTMLElement
      const card = document.querySelector(".fr-vcard") as HTMLElement
      const ends = [...rail.querySelectorAll("small span")].map(
        (n) => n.getBoundingClientRect().right
      )
      return {
        ends: Math.max(...ends),
        rail: rail.getBoundingClientRect().right,
        card: card.getBoundingClientRect().left,
        count: ends.length,
        page: document.documentElement.scrollWidth - innerWidth,
      }
    })
    expect(m.count).toBe(6)
    expect(m.ends, "every scale end ends inside the rail").toBeLessThanOrEqual(m.rail)
    expect(m.rail, "the rail ends before the first card").toBeLessThanOrEqual(m.card)
    expect(m.page).toBeLessThanOrEqual(0)
  })
})
