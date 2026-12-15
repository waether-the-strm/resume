import { readFile } from "node:fs/promises"
import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"

// The decision review (#259): variant matrix, persona filter, flags, the single note, the
// two exports, the link generator, and the sticky pager over a long note (#243). The Worker
// page is served from the fixture on the preview origin, filtered by the query like the
// Worker does; the built strm-ui sheet comes from the preview.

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
      body: renderPage(report, { stylesheet: href, config: fixtureConfig, persona }),
    })
  })
  await page.goto("/_feedback-review")
}

const cards = (page: Page) => page.locator(".fr-card")
const variant = (page: Page, id: string) => page.locator(`.fr-variant[data-variant="${id}"]`)

test.describe("the decision review", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("the matrix counts testers, votes and scores per variant; averages only from five", async ({
    page,
  }) => {
    await serve(page)
    await expect(page.locator(".fr-variant")).toHaveCount(5)
    const a = variant(page, "a")
    await expect(a.locator(".fr-testers")).toHaveText("5")
    await expect(a.locator('[data-scale="clarity"]')).toContainText("average")
    await expect(a.locator(".fr-dist")).toHaveCount(3)
    const b = variant(page, "b")
    await expect(b.locator(".fr-testers")).toHaveText("3")
    await expect(b.locator('[data-scale="clarity"]')).toContainText("average from 5 notes")
    await expect(b.locator(".fr-votes")).toContainText("Favourite 5")
    // The friction is quoted under the variant it was written about.
    await expect(b.locator(".fr-quotes")).toContainText("The first screen is bold")
    await expect(a.locator(".fr-quotes")).not.toContainText("The first screen is bold")
    // A distribution says its counts in words, not only in bars.
    await expect(a.locator('[data-scale="level"] .fr-dist')).toHaveAttribute(
      "aria-label",
      /Level, notes per score\. 1: 0, 2: 0, 3: 2, 4: 2, 5: 1/
    )
  })

  test("the persona filter narrows the matrix, the notes and the counts", async ({ page }) => {
    await serve(page)
    await expect(cards(page)).toHaveCount(20)
    await expect(page.getByRole("link", { name: /^Hiring/ })).toContainText("5")
    await page.getByRole("link", { name: /^Hiring/ }).click()
    await expect(page).toHaveURL(/persona=hiring/)
    await expect(cards(page)).toHaveCount(5)
    await expect(page.getByRole("link", { name: /^Hiring/ })).toHaveAttribute(
      "aria-current",
      "true"
    )
    // Everything follows: the matrix counts only hiring testers.
    const rated = await page.locator(".fr-testers").allTextContents()
    expect(rated.map(Number).reduce((sum, n) => sum + n, 0)).toBe(5)
    await expect(page.locator("#notes-h")).toContainText("persona: Hiring")
    await page.getByRole("link", { name: /^Outside tech/ }).click()
    await expect(cards(page)).toHaveCount(3)
    await page.getByRole("link", { name: /^All \d+$/ }).click()
    await expect(cards(page)).toHaveCount(20)
  })

  test("flags show on the row by rule, and a clean note has none", async ({ page }) => {
    await serve(page)
    const flags = (session: string) =>
      page.locator(`.fr-card[data-session="${session}"] .fr-row .fr-flag`)
    await expect(flags("fixture-noa")).toHaveText(["Understands but not convinced", "Feels junior"])
    await expect(flags("fixture-kai")).toHaveText(["Quick scan"])
    await expect(flags("fixture-ivo")).toHaveText(["Feels junior"])
    await expect(flags("fixture-oli")).toHaveCount(0)
    // A flag says its rule, so it is not a colour or a guess.
    await expect(flags("fixture-kai")).toHaveAttribute("title", /under 50%/)
  })

  test("a note leads with the friction, then the context, with a slot for the follow-up", async ({
    page,
  }) => {
    await serve(page)
    const noa = page.locator('.fr-card[data-session="fixture-noa"]')
    await noa.locator(".fr-row").click()
    const body = noa.locator(".fr-body")
    await expect(body.locator(".fr-friction")).toContainText("Clear and not convincing")
    const order = await body.evaluate((node) => {
      const top = (selector: string) =>
        node.querySelector(selector)?.getBoundingClientRect().top ?? -1
      return [
        top(".fr-friction"),
        top(".fr-scores"),
        top(".fr-followup"),
        top("details.fr-context"),
      ]
    })
    expect(order).toEqual([...order].sort((x, y) => x - y))
    expect(order.every((y) => y > 0)).toBe(true)
    await expect(body.locator(".fr-followup")).toContainText("No follow-up answer")
    await body.locator("details.fr-context summary").click()
    const context = body.locator(".fr-ctx")
    await expect(context).toContainText("Rated variant")
    await expect(context).toContainText("Variants seen")
    await expect(context).toContainText("Time to the note")
    await expect(context).toContainText("Furthest point")
    await expect(context).toContainText("Device")
    await expect(context).toContainText("Theme")
    // An answered follow-up fills the slot.
    const ada = page.locator('.fr-card[data-session="fixture-ada"]')
    await ada.locator(".fr-row").click()
    await expect(ada.locator(".fr-followup")).toContainText("I wanted one finished project.")
    await expect(ada.locator(".fr-followup")).toContainText("Needed proof")
  })

  test("both exports download the filtered set, friction first, flags included", async ({
    page,
  }) => {
    await serve(page)
    await page.getByRole("link", { name: /^Hiring/ }).click()
    await expect(cards(page)).toHaveCount(5)

    const [jsonDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Export JSON" }).click(),
    ])
    expect(jsonDownload.suggestedFilename()).toBe("feedback-hiring-2026-12-14.json")
    const json = JSON.parse(await readFile((await jsonDownload.path()) ?? "", "utf8")) as {
      count: number
      filter: { persona: string }
      notes: { tester: string; flags: string[]; friction: string }[]
    }
    expect(json.count).toBe(5)
    expect(json.filter.persona).toBe("Hiring")
    expect(json.notes.map((n) => n.tester).sort()).toEqual(["Ada", "Fay", "Jun", "Noa", "Ray"])
    expect(json.notes.find((n) => n.tester === "Noa")?.flags).toContain("Feels junior")

    const [mdDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Export Markdown" }).click(),
    ])
    expect(mdDownload.suggestedFilename()).toBe("feedback-hiring-2026-12-14.md")
    const md = await readFile((await mdDownload.path()) ?? "", "utf8")
    expect(md).toContain("Filter: Hiring. 5 notes.")
    expect(md).toContain("### Noa (Hiring): Understands but not convinced, Feels junior")
    expect(md).not.toContain("### Bo")
  })

  test("v1 notes wait in a collapsed Legacy section", async ({ page }) => {
    await serve(page)
    const legacy = page.locator(".fr-legacy details")
    await expect(legacy).toHaveJSProperty("open", false)
    await expect(legacy.locator(".fr-legacy-row").first()).not.toBeVisible()
    await legacy.locator("summary").click()
    await expect(legacy.locator(".fr-legacy-row")).toHaveCount(2)
    await expect(legacy).toContainText("Calm. The tone is the best part.")
    // They are not in the matrix or the note count.
    await expect(cards(page)).toHaveCount(20)
  })

  test("the generator hands out balanced variants, shows counts and copies the link", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await serve(page)
    await expect(page.locator("#fr-gen-next strong")).toHaveText("B")
    const counts = page.locator("#fr-gen-counts li")
    await expect(counts).toHaveText([/Default\s*4/, /A\s*5/, /B\s*3/, /C\s*4/, /D\s*4/])

    await page.getByLabel("Tester name").fill("Zed Tester")
    await page.getByRole("button", { name: "Make link" }).click()
    const link = page.locator("#fr-gen-link")
    const first = new URL(await link.inputValue())
    expect(first.pathname).toBe("/")
    expect(first.searchParams.get("tester")).toBe("Zed Tester")
    expect(first.searchParams.get("copy")).toBe("b")
    // The link that is out counts for B until a note arrives under that name.
    await expect(counts.nth(2)).toContainText("+ 1 sent")
    await expect(page.locator("#fr-gen-next strong")).not.toHaveText("B")

    await page.getByLabel("Tester name").fill("Yan")
    await page.getByRole("button", { name: "Make link" }).click()
    const second = new URL(await link.inputValue())
    expect(second.searchParams.get("copy")).toBeNull() // Default has no parameter
    // The same name again keeps its variant.
    await page.getByLabel("Tester name").fill("zed tester")
    await page.getByRole("button", { name: "Make link" }).click()
    expect(new URL(await link.inputValue()).searchParams.get("copy")).toBe("b")

    await page.getByRole("button", { name: "Copy" }).click()
    await expect(page.locator("#fr-gen-status")).toHaveText("Copied.")
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await link.inputValue())
    // The waiting links survive a reload.
    await page.reload()
    await expect(page.locator("#fr-gen-counts li").nth(2)).toContainText("+ 1 sent")
  })

  test("no JavaScript still reads the matrix and every note", async ({ page, browser }) => {
    await serve(page)
    const origin = new URL(page.url()).origin
    const html = renderPage(report, { config: fixtureConfig })
    const bare = await browser.newContext({ javaScriptEnabled: false, baseURL: origin })
    const plain = await bare.newPage()
    await plain.route("**/_feedback-review", (route) =>
      route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
    )
    await plain.goto("/_feedback-review")
    await expect(plain.locator(".fr-variant")).toHaveCount(5)
    await expect(plain.locator("#note-sub-ada-0001-body .fr-friction")).toBeVisible()
    await bare.close()
  })
})

test.describe("at 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test("the page does not scroll sideways and the matrix stacks", async ({ page }) => {
    await serve(page)
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      view: window.innerWidth,
    }))
    expect(widths.scroll).toBeLessThanOrEqual(widths.view)
    const tops = await page
      .locator(".fr-variant")
      .evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().left)))
    expect(new Set(tops).size).toBe(1)
  })

  test("the note's context link does not cover the sticky Previous button (#243)", async ({
    page,
  }) => {
    await serve(page)
    await page.getByRole("button", { name: "One by one" }).click()
    // Ada has the longest friction and a context disclosure; Bo is the note before her.
    await page.evaluate(() => {
      location.hash = "#note-sub-ada-0001"
    })
    await expect(page.locator(".fr-card.is-current")).toHaveAttribute("data-session", "fixture-ada")
    await expect(page.getByRole("button", { name: "Previous" })).toBeEnabled()

    // Scroll until the context summary is exactly where the pager is.
    await page.evaluate(() => {
      const summary = document.querySelector(".fr-card.is-current details.fr-context summary")
      const pager = document.querySelector("#pager")
      if (!summary || !pager) throw new Error("no summary or pager")
      const s = summary.getBoundingClientRect()
      const p = pager.getBoundingClientRect()
      window.scrollBy(0, s.top + s.height / 2 - (p.top + p.height / 2))
    })
    const covered = await page.evaluate(() => {
      const summary = document.querySelector(".fr-card.is-current details.fr-context summary")
      const previous = document.querySelector('#pager [data-step="-1"]')
      if (!summary || !previous) throw new Error("no summary or button")
      const s = summary.getBoundingClientRect()
      const b = previous.getBoundingClientRect()
      const overlap = s.bottom > b.top && s.top < b.bottom && s.right > b.left && s.left < b.right
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
      return { overlap, hitIsButton: hit === previous || previous.contains(hit) }
    })
    // The link really is under the button, and the button is what a tap reaches.
    expect(covered.overlap).toBe(true)
    expect(covered.hitIsButton).toBe(true)

    await page.getByRole("button", { name: "Previous" }).tap()
    await expect(page).toHaveURL(/#note-sub-bo-0001$/)
    await expect(page.locator(".fr-card.is-current")).toHaveAttribute("data-session", "fixture-bo")
  })
})
