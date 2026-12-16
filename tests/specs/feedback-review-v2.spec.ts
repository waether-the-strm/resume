import { readFile } from "node:fs/promises"
import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import type { InviteView } from "../../apps/site/src/worker/feedback.ts"

// The decision review (#259): variant matrix, persona filter, flags, the single note, the
// two exports, the invitations, and the sticky pager over a long note (#243). The Worker
// page is served from the fixture on the preview origin, filtered by the query like the
// Worker does; the built strm-ui sheet comes from the preview.

const report = buildReport(fixtureRows(), new Date("2026-12-14T09:00:00Z"), fixtureConfig)

async function serve(page: Page, invites: InviteView[] = []): Promise<void> {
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
      body: renderPage(report, { stylesheet: href, config: fixtureConfig, persona, invites }),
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

// The Invitations view (#291). The page is the fixture and the API is answered here, so no
// Worker is behind it: what is checked is the view and its script.

const invite = (over: Partial<InviteView>): InviteView => ({
  key: "AAAAAA",
  name: "Ada",
  variant: "a",
  note: "",
  createdAt: "2026-12-16 09:00:00",
  firstSeenAt: null,
  lastSeenAt: null,
  revokedAt: null,
  status: "created",
  feedbackAt: null,
  ...over,
})

const four: InviteView[] = [
  invite({ key: "AAAAAA", name: "Nina Created", variant: "b", note: "Met at a meetup" }),
  invite({
    key: "BBBBBB",
    name: "Omar Opened",
    variant: "c",
    status: "opened",
    firstSeenAt: "2026-12-15 10:00:00",
    lastSeenAt: "2026-12-15 12:30:00",
  }),
  invite({
    key: "CCCCCC",
    name: "Pia Answered",
    variant: "a",
    status: "feedback",
    firstSeenAt: "2026-12-15 10:00:00",
    lastSeenAt: "2026-12-15 10:00:00",
    feedbackAt: "2026-12-15T10:20:00.000Z",
  }),
  invite({
    key: "DDDDDD",
    name: "Rolf Revoked",
    variant: "d",
    status: "revoked",
    revokedAt: "2026-12-16 11:00:00",
  }),
]

const rows = (page: Page) => page.locator("#fr-inv-list .fr-inv-row")
const filterButton = (page: Page, name: RegExp) =>
  page.locator("#fr-inv-filter").getByRole("button", { name })

test.describe("the invitations", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("create: the POST, the new row on top, the link shown and copied", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    // Omar (C) is an open link, so B (3 rated) is the next copy until a link is made for it.
    await serve(page, four.slice(1))
    const bodies: unknown[] = []
    await page.route("**/api/invites", async (route) => {
      if (route.request().method() !== "POST") return route.continue()
      bodies.push(route.request().postDataJSON())
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          invite: invite({
            key: "ZZZZZZ",
            name: "Zed Tester",
            variant: "b",
            note: "From the talk",
          }),
        }),
      })
    })
    await expect(rows(page)).toHaveCount(3)
    await expect(page.locator("#fr-inv-next strong")).toHaveText("B")
    await page.getByLabel("Name", { exact: true }).fill("Zed Tester")
    await page.getByLabel("Note, optional").fill("From the talk")
    await page.getByRole("button", { name: "Create invitation" }).click()

    expect(bodies).toEqual([{ name: "Zed Tester", note: "From the talk" }])
    await expect(rows(page)).toHaveCount(4)
    const first = rows(page).first()
    await expect(first).toContainText("Zed Tester")
    await expect(first).toContainText("From the talk")
    await expect(first).toHaveAttribute("data-status", "created")
    await expect(first.getByRole("link")).toHaveAttribute(
      "href",
      "/t/?tester=Zed+Tester&k=ZZZZZZ&copy=b"
    )
    const link = page.locator("#fr-inv-link")
    const origin = new URL(page.url()).origin
    await expect(link).toHaveValue(`${origin}/t/?tester=Zed+Tester&k=ZZZZZZ&copy=b`)
    await expect(link).toBeFocused()
    expect(
      await link.evaluate((input: HTMLInputElement) => input.selectionEnd! - input.selectionStart!)
    ).toBe(origin.length + "/t/?tester=Zed+Tester&k=ZZZZZZ&copy=b".length)
    // The form is empty again, and B has one more open link: B is no longer next.
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue("")
    await expect(page.locator("#fr-inv-next strong")).toHaveText("Default")
    await expect(page.locator("#fr-inv-variant")).toContainText("Auto, next is Default")
    await expect(page.locator('#fr-inv-counts li[data-variant="b"]')).toContainText("+ 1 open")

    await page.getByRole("button", { name: "Copy", exact: true }).click()
    await expect(page.locator("#fr-inv-status")).toHaveText("Copied.")
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await link.inputValue())
    await first.getByRole("button", { name: /Copy link/ }).click()
    await expect(first.getByRole("button", { name: /Copy|Copied/ }).first()).toHaveText("Copied.")
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await link.inputValue())
  })

  test("an empty name is a 400 shown by the field, and nothing is added", async ({ page }) => {
    await serve(page, four)
    await page.route("**/api/invites", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 400,
            contentType: "application/json",
            body: JSON.stringify({ error: "name" }),
          })
        : route.continue()
    )
    await page.getByRole("button", { name: "Create invitation" }).click()
    const message = page.locator("#fr-inv-err-name")
    await expect(message).toBeVisible()
    await expect(message).toHaveText("A name is needed.")
    await expect(page.getByLabel("Name", { exact: true })).toHaveAttribute("aria-invalid", "true")
    await expect(page.getByLabel("Name", { exact: true })).toBeFocused()
    await expect(rows(page)).toHaveCount(4)
    // A request that fails says so, and the field's message goes.
    await page.route("**/api/invites", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue()
    )
    await page.getByRole("button", { name: "Create invitation" }).click()
    await expect(page.locator("#fr-inv-status")).toHaveText(
      "The request failed. No invitation was made."
    )
    await expect(message).toBeHidden()
  })

  test("the filter shows counts, and no feedback yet is created plus opened", async ({ page }) => {
    await serve(page, four)
    await expect(filterButton(page, /^All/)).toHaveText("All 4")
    await expect(filterButton(page, /^No feedback yet/)).toHaveText("No feedback yet 2")
    await expect(filterButton(page, /^Feedback/)).toHaveText("Feedback 1")
    await expect(filterButton(page, /^Revoked/)).toHaveText("Revoked 1")
    const visible = () =>
      page.locator("#fr-inv-list .fr-inv-row:visible .fr-name").allTextContents()

    await filterButton(page, /^No feedback yet/).click()
    await expect(filterButton(page, /^No feedback yet/)).toHaveAttribute("aria-pressed", "true")
    await expect.poll(visible).toEqual(["Nina Created", "Omar Opened"])
    await filterButton(page, /^Feedback/).click()
    await expect.poll(visible).toEqual(["Pia Answered"])
    await filterButton(page, /^Revoked/).click()
    await expect.poll(visible).toEqual(["Rolf Revoked"])
    await filterButton(page, /^All/).click()
    await expect.poll(visible).toHaveLength(4)
  })

  test("revoke asks first; Keep it leaves the row, confirming sends the DELETE and changes it", async ({
    page,
  }) => {
    await serve(page, four)
    const deletes: string[] = []
    await page.route("**/api/invites/*", (route) => {
      if (route.request().method() !== "DELETE") return route.continue()
      deletes.push(new URL(route.request().url()).pathname)
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ revoked: true }),
      })
    })
    const row = page.locator('.fr-inv-row[data-key="BBBBBB"]')
    const dialog = page.locator("dialog#confirm")
    await row.getByRole("button", { name: /^Revoke/ }).click()
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText("Revoke this link?")
    await expect(dialog).toContainText("The link for Omar Opened stops working")
    await expect(dialog).toContainText("The invitation and its notes stay here")
    await dialog.getByRole("button", { name: "Keep it" }).click()
    await expect(dialog).toBeHidden()
    expect(deletes).toEqual([])
    await expect(row).toHaveAttribute("data-status", "opened")

    await row.getByRole("button", { name: /^Revoke/ }).click()
    await dialog.getByRole("button", { name: "Revoke link" }).click()
    await expect(row).toHaveAttribute("data-status", "revoked")
    expect(deletes).toEqual(["/api/invites/BBBBBB"])
    await expect(row.locator('[data-slot="status"]')).toHaveText("revoked")
    await expect(row.getByRole("button")).toHaveCount(0)
    await expect(row.getByRole("link")).toHaveCount(0)
    await expect(filterButton(page, /^Revoked/)).toHaveText("Revoked 2")
    await expect(filterButton(page, /^No feedback yet/)).toHaveText("No feedback yet 1")
    // C is no longer an open link, so the split loses it too.
    await expect(page.locator('#fr-inv-counts li[data-variant="c"]')).not.toContainText("open")
  })

  test("with no JavaScript the list and its links are plain HTML", async ({ page, browser }) => {
    await serve(page, four)
    const origin = new URL(page.url()).origin
    const html = renderPage(report, { config: fixtureConfig, invites: four })
    const bare = await browser.newContext({ javaScriptEnabled: false, baseURL: origin })
    const plain = await bare.newPage()
    await plain.route("**/_feedback-review", (route) =>
      route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
    )
    await plain.goto("/_feedback-review")
    await expect(plain.locator("#fr-inv-list .fr-inv-row")).toHaveCount(4)
    await expect(plain.locator(".fr-inv-row:visible")).toHaveCount(4)
    await expect(plain.getByRole("link", { name: /tester=Nina\+Created/ })).toHaveAttribute(
      "href",
      "/t/?tester=Nina+Created&k=AAAAAA&copy=b"
    )
    await expect(plain.locator("#fr-inv-filter")).toBeHidden()
    await expect(plain.locator("#fr-inv-form")).toBeHidden()
    await bare.close()
  })

  test("the empty view is one quiet line", async ({ page }) => {
    await serve(page, [])
    await expect(page.locator("#fr-inv-empty")).toHaveText("No invitations yet.")
    await expect(page.locator("#fr-inv-filter")).toBeHidden()
  })

  for (const theme of ["light", "dark"] as const) {
    test(`axe finds nothing in the section, ${theme}`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem("strm-theme", value), theme)
      await serve(page, four)
      const results = await new AxeBuilder({ page }).include("#fr-invites").analyze()
      expect(results.passes.length).toBeGreaterThan(0)
      expect(results.violations).toEqual([])
    })
  }
})

test.describe("the invitations at 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test("nothing scrolls sideways, with a long name and a long note", async ({ page }) => {
    const long = "Wolfeschlegelsteinhausenbergerdorff".repeat(2)
    await serve(page, [invite({ key: "LLLLLL", name: long, note: long }), ...four])
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      view: window.innerWidth,
    }))
    expect(widths.scroll).toBeLessThanOrEqual(widths.view)
  })
})
