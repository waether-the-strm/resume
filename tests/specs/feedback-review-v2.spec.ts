import { readFile } from "node:fs/promises"
import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { formatDate, renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import type { InviteView } from "../../apps/site/src/worker/feedback.ts"

// The decision review (#259): variant matrix, persona filter, flags, the single note, the
// two exports, the invitations, and the sticky pager over a long note (#243). The Worker
// page is served from the fixture on the preview origin, filtered by the query like the
// Worker does; the built strm-ui sheet comes from the preview.

const report = buildReport(fixtureRows(), new Date("2026-12-14T09:00:00Z"), fixtureConfig)

async function serve(
  page: Page,
  invites: InviteView[] = [],
  room: "notes" | "invites" = "notes"
): Promise<void> {
  await page.goto("/")
  const href = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => {
    for (const link of links) {
      const value = link.getAttribute("href")
      if (value?.startsWith("/_astro/") && value.endsWith(".css")) return value
    }
    return null
  })
  expect(href, "the built strm-ui stylesheet").toBeTruthy()
  await page.route("**/_/feedback/**", async (route: Route) => {
    if (route.request().resourceType() !== "document") return route.continue()
    const asked = new URL(route.request().url()).searchParams.get("persona")
    const persona = fixtureConfig.personas.find((p) => p.id === asked)?.id ?? null
    const room = new URL(route.request().url()).pathname.includes("/invites/") ? "invites" : "notes"
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: renderPage(report, {
        room,
        stylesheet: href,
        config: fixtureConfig,
        persona,
        invites,
        url: new URL(route.request().url()),
      }),
    })
  })
  await page.goto(room === "invites" ? "/_/feedback/invites/" : "/_/feedback/")
}

/** Opens a folded section (#338) the way a reader does: a click on its summary, once. A room
 *  that is the section (Invitations, #496) has no fold: it only has to be there. */
async function openFold(page: Page, id: string): Promise<void> {
  const details = page.locator(`${id} > details`)
  if ((await details.count()) === 0) {
    await expect(page.locator(id)).toBeVisible()
    return
  }
  if (!(await details.evaluate((node: HTMLDetailsElement) => node.open))) {
    await details.locator("> summary").click()
  }
  await expect(details).toHaveJSProperty("open", true)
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
    await expect(b.locator('[data-scale="clarity"]')).not.toContainText("average")
    await expect(b.locator(".fr-vfav .fr-vnum")).toContainText("5")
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
    // A row carries each flag as a short badge; the title is the name and the rule (#362).
    const flags = (session: string) =>
      page.locator(`.fr-card[data-session="${session}"] .fr-row .fr-badge`)
    await expect(flags("fixture-noa")).toHaveCount(2)
    await expect(flags("fixture-noa").nth(0)).toHaveAttribute(
      "title",
      /^Understands but not convinced: /
    )
    await expect(flags("fixture-noa").nth(1)).toHaveAttribute("title", /^Feels junior: /)
    await expect(flags("fixture-kai")).toHaveCount(1)
    await expect(flags("fixture-kai")).toHaveAttribute("title", /^Quick scan: /)
    await expect(flags("fixture-ivo")).toHaveAttribute("title", /^Feels junior: /)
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
    await plain.route("**/_/feedback/", (route) =>
      route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
    )
    await plain.goto("/_/feedback/")
    await expect(plain.locator(".fr-variant").first()).toBeVisible()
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
    // The row scrolls inside its own container (#360); it does not stack.
    const row = await page
      .locator(".fr-vscroll")
      .evaluate((node) => ({ scroll: node.scrollWidth, client: node.clientWidth }))
    expect(row.scroll).toBeGreaterThan(row.client)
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

  test("the pager's buttons are the topmost thing at their centre all down a long note (#243)", async ({
    page,
  }) => {
    await serve(page)
    await page.getByRole("button", { name: "One by one" }).click()
    await page.evaluate(() => {
      location.hash = "#note-sub-ada-0001"
    })
    await expect(page.locator(".fr-card.is-current")).toHaveAttribute("data-session", "fixture-ada")
    const misses = await page.evaluate(async () => {
      const card = document.querySelector(".fr-card.is-current")
      const pager = document.querySelector("#pager")
      if (!card || !pager) throw new Error("no card or pager")
      const out: string[] = []
      const cardTop = card.getBoundingClientRect().top + window.scrollY
      const cardBottom = card.getBoundingClientRect().bottom + window.scrollY
      for (let y = cardTop; y < cardBottom; y += 40) {
        window.scrollTo(0, y)
        await new Promise((r) => requestAnimationFrame(() => r(null)))
        for (const step of ["-1", "1"]) {
          const button = pager.querySelector(`[data-step="${step}"]`)
          if (!button) throw new Error("no button")
          const b = button.getBoundingClientRect()
          const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
          if (!(hit === button || button.contains(hit))) {
            out.push(`${Math.round(y)}:${step}:${hit?.className ?? hit?.tagName}`)
          }
        }
      }
      return out
    })
    expect(misses).toEqual([])
  })
})

test.describe("at 1280", () => {
  test.use({ viewport: { width: 1280, height: 800 }, hasTouch: false })

  test("the pager's buttons are the topmost thing at their centre in a long note (#243)", async ({
    page,
  }) => {
    await serve(page)
    await page.getByRole("button", { name: "One by one" }).click()
    await page.evaluate(() => {
      location.hash = "#note-sub-ada-0001"
    })
    await expect(page.locator(".fr-card.is-current")).toHaveAttribute("data-session", "fixture-ada")
    await page.evaluate(() => {
      const summary = document.querySelector(".fr-card.is-current details.fr-context summary")
      const pager = document.querySelector("#pager")
      if (!summary || !pager) throw new Error("no summary or pager")
      const s = summary.getBoundingClientRect()
      const p = pager.getBoundingClientRect()
      window.scrollBy(0, s.top + s.height / 2 - (p.top + p.height / 2))
    })
    const hits = await page.evaluate(() =>
      ["-1", "1"].map((step) => {
        const button = document.querySelector(`#pager [data-step="${step}"]`)
        if (!button) throw new Error("no button")
        const b = button.getBoundingClientRect()
        const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
        return hit === button || button.contains(hit)
      })
    )
    expect(hits).toEqual([true, true])
    await page.getByRole("button", { name: "Previous" }).click()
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

/** The invitations room (#496): its section is open, as the page's only one. */
async function serveOpen(page: Page, invites: InviteView[] = []): Promise<void> {
  await serve(page, invites, "invites")
  await openFold(page, "#fr-invites")
}

const rows = (page: Page) => page.locator("#fr-inv-list .fr-inv-row")
const filterButton = (page: Page, name: RegExp) =>
  page.locator("#fr-inv-filter").getByRole("link", { name })

test.describe("the invitations", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("create: the POST, the new row on top, the link copied from the card", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    // Omar (C) is an open link, so B (3 rated) is the next copy until a link is made for it.
    await serveOpen(page, four.slice(1))
    const bodies: unknown[] = []
    await page.route("**/_/api/invites", async (route) => {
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
    await expect(rows(page)).toHaveCount(2)
    await expect(page.locator("#fr-inv-next strong")).toHaveText("B")
    await page.getByRole("button", { name: "Create invitations", exact: true }).click()
    const dialog = page.locator("dialog#fr-inv-dialog")
    await dialog.getByLabel("Name", { exact: true }).fill("Zed Tester")
    await dialog.getByLabel("Note, optional").fill("From the talk")
    await dialog.getByRole("button", { name: "Create 1 invitation" }).click()

    expect(bodies).toEqual([{ name: "Zed Tester", note: "From the talk" }])
    await expect(rows(page)).toHaveCount(3)
    const first = rows(page).first()
    await expect(first).toContainText("Zed Tester")
    await expect(first).toContainText("From the talk")
    await expect(first).toHaveAttribute("data-status", "created")
    await expect(first.locator('[data-slot="link"]')).toHaveAttribute(
      "href",
      "/t/?tester=Zed+Tester&k=ZZZZZZ&copy=b"
    )
    const origin = new URL(page.url()).origin
    const link = `${origin}/t/?tester=Zed+Tester&k=ZZZZZZ&copy=b`
    // B has one more open link: B is no longer next.
    await expect(page.locator("#fr-inv-next strong")).toHaveText("Default")
    await expect(dialog.locator('select option[value=""]').first()).toHaveText(
      "Auto, next is Default"
    )
    await expect(page.locator('#fr-inv-counts li[data-variant="b"]')).toContainText("+ 1 open")

    await expect(dialog).toBeHidden()
    await first.getByRole("button", { name: /Copy link/ }).click()
    await expect(first.getByRole("button", { name: /Copy|Copied/ }).first()).toHaveText("Copied.")
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link)
  })

  test("a 400 is shown by the row, and nothing is added; a failed request says so", async ({
    page,
  }) => {
    await serveOpen(page, four)
    await page.route("**/_/api/invites", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 400,
            contentType: "application/json",
            body: JSON.stringify({ error: "variant" }),
          })
        : route.continue()
    )
    await page.getByRole("button", { name: "Create invitations", exact: true }).click()
    const dialog = page.locator("dialog#fr-inv-dialog")
    const name = dialog.getByLabel("Name", { exact: true })
    await name.fill("Zed")
    await dialog.getByRole("button", { name: "Create 1 invitation" }).click()
    const message = dialog.locator("#fr-inv-dlg-msg")
    await expect(message).toContainText("That variant is not available.")
    await expect(name).toHaveAttribute("aria-invalid", "true")
    await expect(name).toBeFocused()
    await expect(rows(page)).toHaveCount(3)
    // A request that fails says so, and the row's mark goes.
    await page.route("**/_/api/invites", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue()
    )
    await dialog.getByRole("button", { name: "Create 1 invitation" }).click()
    await expect(message).toContainText("The request failed. No invitation was made.")
    await expect(rows(page)).toHaveCount(3)
  })

  test("the filter shows a count per state, and the cards that do not match are dimmed", async ({
    page,
  }) => {
    await serveOpen(page, four)
    await expect(filterButton(page, /^All/)).toHaveText("All 3")
    await expect(filterButton(page, /^not opened/)).toHaveText("not opened 1")
    await expect(filterButton(page, /^opened/)).toHaveText("opened 1")
    await expect(filterButton(page, /^answered/)).toHaveText("answered 1")
    await expect(page.locator(".fr-inv-views a")).toHaveText(["Active 3", "Revoked 1"])
    // The filter dims what does not match (#363): the cards that match are the undimmed ones.
    const matching = () =>
      page.locator("#fr-inv-list .fr-inv-row:not(.is-off) .fr-name").allTextContents()

    await filterButton(page, /^not opened/).click()
    await expect(filterButton(page, /^not opened/)).toHaveAttribute("aria-current", "true")
    await expect(page).toHaveURL(/\/invites\/\?state=created$/)
    await expect.poll(matching).toEqual(["Nina Created"])
    await filterButton(page, /^answered/).click()
    await expect.poll(matching).toEqual(["Pia Answered"])
    await filterButton(page, /^All/).click()
    await expect.poll(matching).toHaveLength(3)
    await expect(page).toHaveURL(/\/invites\/$/)
  })

  test("revoke asks first; Keep it leaves the row, confirming sends the DELETE and changes it", async ({
    page,
  }) => {
    await serveOpen(page, four)
    const deletes: string[] = []
    await page.route("**/_/api/invites/*", (route) => {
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
    // The card leaves the Active view; the Revoked view counts it.
    await expect(row).toHaveCount(0)
    expect(deletes).toEqual(["/_/api/invites/BBBBBB"])
    await expect(page.locator(".fr-inv-views a")).toHaveText(["Active 2", "Revoked 2"])
    await expect(filterButton(page, /^opened/)).toHaveText("opened 0")
    // C is no longer an open link, so the split loses it too.
    await expect(page.locator('#fr-inv-counts li[data-variant="c"]')).not.toContainText("open")
  })

  test("with no JavaScript the list and its links are plain HTML", async ({ page, browser }) => {
    await serveOpen(page, four)
    const origin = new URL(page.url()).origin
    const html = renderPage(report, { room: "invites", config: fixtureConfig, invites: four })
    const bare = await browser.newContext({ javaScriptEnabled: false, baseURL: origin })
    const plain = await bare.newPage()
    await plain.route("**/_/feedback/invites/", (route) =>
      route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
    )
    await plain.goto("/_/feedback/invites/")
    await expect(plain.locator("#fr-inv-list .fr-inv-row")).toHaveCount(3)
    await expect(plain.locator(".fr-inv-row:visible")).toHaveCount(3)
    await expect(plain.getByRole("link", { name: /tester=Nina\+Created/ })).toHaveAttribute(
      "href",
      "/t/?tester=Nina+Created&k=AAAAAA&copy=b"
    )
    // The views and the filter are links; what needs the script is not drawn.
    await expect(plain.locator(".fr-inv-views a")).toHaveCount(2)
    await expect(plain.locator("#fr-inv-filter a")).toHaveCount(4)
    await expect(plain.locator(".fr-inv-pick:visible, #fr-inv-all:visible")).toHaveCount(0)
    await expect(plain.locator("#fr-inv-pickbar")).toBeHidden()
    await expect(plain.locator("#fr-inv-dialog")).toBeHidden()
    await bare.close()
  })

  test("the empty view is one quiet line", async ({ page }) => {
    await serveOpen(page, [])
    await expect(page.locator("#fr-inv-empty")).toHaveText("No invitations yet.")
    await expect(page.locator("#fr-inv-filter")).toBeHidden()
    await expect(
      page.getByRole("button", { name: "Create invitations", exact: true })
    ).toBeVisible()
  })

  for (const theme of ["light", "dark"] as const) {
    test(`axe finds nothing in the section, ${theme}`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem("strm-theme", value), theme)
      await serveOpen(page, four)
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
    await serveOpen(page, [invite({ key: "LLLLLL", name: long, note: long }), ...four])
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      view: window.innerWidth,
    }))
    expect(widths.scroll).toBeLessThanOrEqual(widths.view)
  })
})

// One calm page (#338, ADR 0019): the order, the folded sections, the status block and what is
// new since the last visit.
test.describe("one calm page", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  const top = (page: Page, selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((node) => node.getBoundingClientRect().top + scrollY)

  test("the sections come in order, from the general to the particular", async ({ page }) => {
    await serve(page, four)
    const order = [
      // The head is the frame's now (#496): the room's line under the title, then the status.
      ".pf-head",
      ".fr-status",
      ".fr-filters",
      "#variants",
      'section[aria-labelledby="notes-h"]',
      ".fr-silent:not(.fr-legacy)",
      ".fr-legacy",
      ".fr-foot",
    ]
    const tops = []
    for (const selector of order) tops.push(await top(page, selector))
    expect(tops, order.join(" < ")).toEqual([...tops].sort((a, b) => a - b))
    // The invitations and the board are rooms of their own now (#496): not on this page.
    await expect(page.locator("#fr-invites, #board-h")).toHaveCount(0)
    await expect(cards(page).first()).toBeVisible()
  })

  test("every section has the one width", async ({ page }) => {
    await serve(page, four)
    const widths = await page
      .locator(
        "#variants, .fr-status, .fr-filters, .fr-silent:not(.fr-legacy), .fr-legacy, .fr-notes"
      )
      .evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().width)))
    expect(new Set(widths).size, widths.join(", ")).toBe(1)
  })

  for (const [width, height, screens] of [
    [1280, 900, 1.5],
    [390, 844, 2.5],
  ] as const) {
    test(`the first note starts within ${screens} screens at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await serve(page, four)
      const at = await top(page, ".fr-card")
      expect(at / height).toBeLessThan(screens)
    })
  }

  test("without JavaScript the invitations room is open and its links are plain HTML", async ({
    page,
    browser,
  }) => {
    await serve(page, four)
    const origin = new URL(page.url()).origin
    const html = renderPage(report, { room: "invites", config: fixtureConfig, invites: four })
    const bare = await browser.newContext({ javaScriptEnabled: false, baseURL: origin })
    const plain = await bare.newPage()
    await plain.route("**/_/feedback/invites/", (route) =>
      route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
    )
    await plain.goto("/_/feedback/invites/")
    await expect(plain.locator("#fr-inv-list .fr-inv-row").first()).toBeVisible()
    await bare.close()
  })

  test("an old address that names the invitations or the board goes to its room", async ({
    page,
  }) => {
    await serve(page, four)
    await page.goto("/_/feedback/#fr-invites")
    await expect(page).toHaveURL(/\/_\/feedback\/invites\/#fr-invites$/)
    await expect(
      page.getByRole("button", { name: "Create invitations", exact: true })
    ).toBeVisible()
    await page.goto("/_/feedback/#fr-inv-create-slot")
    await expect(page).toHaveURL(/\/_\/feedback\/invites\//)
    await page.goto("/_/feedback/#board-h")
    await expect(page).toHaveURL(/\/_\/game\/board\/#board-h$/)
    // The status link to the variants still goes to the section, which is always open.
    await page.goto("/_/feedback/")
    await page.locator(".fr-status-link", { hasText: "Variants" }).click()
    await expect(page.locator("#variants .fr-variant").first()).toBeVisible()
  })

  test("the status lines count what the fixture holds", async ({ page }) => {
    await serve(page, four)
    const line = (id: string) => page.locator(`#fr-status-${id} .fr-status-text`)
    await expect(line("variants")).toHaveText(
      "Most favourite votes: B (5 of 20) · 1 of 5 variants have five ratings"
    )
    await expect(line("people")).toHaveText(
      "10 of 20 notes carry a flag: Understands but not convinced 5, Feels junior 4, Quick scan 3"
    )
    await expect(line("devices")).toContainText(
      "5 known environments; quick scans on phone · iOS · Safari and phone · Android · Chrome"
    )
    await expect(line("invitations")).toHaveText(
      "4 invited: 1 not opened, 1 opened without a note, 1 answered, 1 revoked"
    )
    // A line with a target links to its section, or to the room that has it now.
    await expect(page.locator("#fr-status-invitations a")).toHaveAttribute(
      "href",
      "/_/feedback/invites/"
    )
    await expect(page.locator("#fr-status-devices a")).toHaveCount(0)
  })

  test("the invitations count stays on a revoke", async ({ page }) => {
    await serveOpen(page, four)
    await page.route("**/_/api/invites/*", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
    )
    await page.locator('.fr-inv-row[data-key="AAAAAA"] [data-revoke]').click()
    await page.getByRole("button", { name: "Revoke link" }).click()
    await expect(page.locator("#fr-inv-answer")).toHaveText("4")
    await expect(page.locator('.fr-inv-row[data-key="AAAAAA"]')).toHaveCount(0)
  })

  {
    const byTime = [...report.notes].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
    const since = byTime[2]?.receivedAt ?? ""
    const between = new Date(new Date(since).getTime() + 1000).toISOString()
    const newer = report.notes.filter((n) => n.receivedAt > between).length
    const newSessions = report.silent.filter((s) => s.startedAt > between).length
    const seed = (page: Page, value: string | null) =>
      page.goto("/").then(() =>
        page.evaluate((stored) => {
          localStorage.clear()
          sessionStorage.clear()
          if (stored) localStorage.setItem("fr-seen", stored)
        }, value)
      )

    const chip = (page: Page) => page.locator('#pf-rail [data-fresh="notes"]')
    const week = new Date(report.generatedAt).getTime() - 7 * 24 * 60 * 60 * 1000
    const inWeek =
      report.notes.filter((n) => Date.parse(n.receivedAt) > week).length +
      report.silent.filter((s) => Date.parse(s.startedAt) > week).length

    test("the panel's old last visit starts the room; the badge, the marks and a reload agree", async ({
      page,
    }) => {
      await seed(page, between)
      await serve(page, four)
      const text = page.locator("#fr-status-new .fr-status-text")
      await expect(text).toContainText(`since ${formatDate(between)}`)
      await expect(text).toContainText(`${newer} new note`)
      await expect(page.locator(".fr-card.pf-fresh")).toHaveCount(newer)
      await expect(page.locator(".fr-silent-row.pf-fresh")).toHaveCount(newSessions)
      await expect(page.locator(".fr-card.pf-fresh .pf-fresh-word").first()).toHaveText(", new")
      await expect(page.locator("#fr-notes-new")).toHaveText(` · ${newer} new`)
      // The badge counts the same rows the room marks (#545).
      await expect(chip(page)).toBeVisible()
      await expect(chip(page).locator("[data-n]")).toHaveText(String(newer + newSessions))
      const seen = await page.evaluate(() => localStorage.getItem("strm-private-seen"))
      expect(JSON.parse(seen ?? "{}").notes).toBe(new Date(report.generatedAt).toISOString())
      await page.reload()
      await expect(page.locator(".fr-card.pf-fresh")).toHaveCount(newer)
      await expect(chip(page).locator("[data-n]")).toHaveText(String(newer + newSessions))
      await expect(text).toContainText(`since ${formatDate(between)}`)
    })

    test("opening a new note clears its mark, the badge and the heading drop by one", async ({
      page,
    }) => {
      await seed(page, between)
      await serve(page, four)
      const first = page.locator(".fr-card.pf-fresh").first()
      const id = await first.getAttribute("id")
      await first.locator(".fr-row").click()
      await expect(page.locator(`#${id}`)).not.toHaveClass(/pf-fresh/)
      await expect(page.locator(".fr-card.pf-fresh")).toHaveCount(newer - 1)
      await expect(chip(page).locator("[data-n]")).toHaveText(String(newer - 1 + newSessions))
      if (newer > 1) await expect(page.locator("#fr-notes-new")).toHaveText(` · ${newer - 1} new`)
      else await expect(page.locator("#fr-notes-new")).toBeHidden()
      await page.reload()
      await expect(page.locator(`#${id}`)).not.toHaveClass(/pf-fresh/)
      await expect(page.locator(".fr-card.pf-fresh")).toHaveCount(newer - 1)
    })

    test("a row without an arrow clears after a moment on screen", async ({ page }) => {
      await seed(page, between)
      await serve(page, four, "invites")
      const marked = page.locator(".fr-inv-row.pf-fresh--view")
      await expect(marked).toHaveCount(2)
      await expect(page.locator('#pf-rail [data-fresh="invitations"] [data-n]')).toHaveText("2")
      await expect(marked).toHaveCount(0, { timeout: 6000 })
      await expect(page.locator('#pf-rail [data-fresh="invitations"]')).toBeHidden()
    })

    test("a cleared row that is gone from the data is not taken off the badge twice", async ({
      page,
    }) => {
      await seed(page, between)
      await serve(page, four)
      const first = page.locator(".fr-card.pf-fresh").first()
      const id = (await first.getAttribute("id")) ?? ""
      const session = await first.getAttribute("data-session")
      await first.locator(".fr-row").click()
      await expect(chip(page).locator("[data-n]")).toHaveText(String(newer - 1 + newSessions))
      const href = (await page.locator('link[rel="stylesheet"]').first().getAttribute("href")) ?? ""
      // The note is deleted elsewhere; the page reloads without it.
      const without = { ...report, notes: report.notes.filter((n) => n.sessionId !== session) }
      await page.unroute("**/_/feedback/**")
      await page.route("**/_/feedback/**", (route: Route) =>
        route.request().resourceType() !== "document"
          ? route.continue()
          : route.fulfill({
              status: 200,
              contentType: "text/html; charset=utf-8",
              body: renderPage(without, { stylesheet: href, config: fixtureConfig, invites: four }),
            })
      )
      await page.reload()
      await expect(page.locator(`#${id}`)).toHaveCount(0)
      const marks = await page.locator(".pf-fresh").count()
      await expect(chip(page).locator("[data-n]")).toHaveText(String(marks))
    })

    test("a built page of the panel ends the visit too", async ({ page }) => {
      await seed(page, between)
      await serve(page, four)
      await expect(page.locator(".fr-card.pf-fresh")).toHaveCount(newer)
      await page.goto("/lab/")
      await page.goto("/_/feedback/")
      await expect(page.locator(".pf-fresh")).toHaveCount(0)
      await expect(chip(page)).toBeHidden()
    })

    test("leaving the room ends the visit: the badge and the marks go together", async ({
      page,
    }) => {
      await seed(page, between)
      await serve(page, four)
      await expect(page.locator(".fr-card.pf-fresh")).toHaveCount(newer)
      await page.goto("/_/feedback/invites/")
      await expect(chip(page)).toBeHidden()
      await page.goto("/_/feedback/")
      await expect(page.locator(".pf-fresh")).toHaveCount(0)
      await expect(chip(page)).toBeHidden()
      await expect(page.locator("#fr-notes-new")).toBeHidden()
    })

    test("a filtered view marks what it shows and leaves the room unseen", async ({ page }) => {
      await seed(page, between)
      await serve(page, four)
      await page.evaluate(() => sessionStorage.clear())
      await page.evaluate(() => localStorage.removeItem("strm-private-seen"))
      const persona = fixtureConfig.personas[0]?.id ?? ""
      await page.goto(`/_/feedback/?persona=${persona}`)
      await expect(chip(page)).toBeVisible()
      expect(await page.evaluate(() => localStorage.getItem("strm-private-seen"))).toBeNull()
    })

    test("nothing new says so", async ({ page }) => {
      await seed(page, "2099-01-01T00:00:00.000Z")
      await serve(page, four)
      await expect(page.locator("#fr-status-new .fr-status-text")).toHaveText(
        `Nothing new since ${formatDate("2099-01-01T00:00:00.000Z")}`
      )
      await expect(page.locator(".pf-fresh")).toHaveCount(0)
      await expect(chip(page)).toBeHidden()
      await expect(page.locator("#fr-notes-new")).toBeHidden()
    })

    test("a room never opened in this browser counts the last 7 days", async ({ page }) => {
      await seed(page, null)
      await serve(page, four)
      await expect(page.locator(".pf-fresh")).toHaveCount(inWeek)
      if (inWeek > 0) await expect(chip(page).locator("[data-n]")).toHaveText(String(inWeek))
      else await expect(chip(page)).toBeHidden()
    })
  }

  for (const theme of ["light", "dark"] as const) {
    for (const state of ["closed", "open"] as const) {
      test(`axe finds nothing on the whole page, sections ${state}, ${theme}`, async ({ page }) => {
        await page.addInitScript((value) => localStorage.setItem("strm-theme", value), theme)
        await serve(page, four)
        if (state === "open") {
          for (const summary of await page.locator(".fr-silent > details > summary").all()) {
            await summary.click()
          }
        }
        const results = await new AxeBuilder({ page }).analyze()
        expect(results.passes.length).toBeGreaterThan(0)
        expect(
          results.violations.map(
            (v) =>
              `${v.id}: ${v.nodes
                .slice(0, 3)
                .map((n) => n.target.join(" "))
                .join(" | ")}`
          )
        ).toEqual([])
      })
    }
  }
})

test.describe("one calm page at 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test("nothing scrolls sideways, sections closed or open", async ({ page }) => {
    await serve(page, four)
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(await wide()).toBeLessThanOrEqual(0)
    for (const summary of await page.locator(".fr-silent > details > summary").all()) {
      await summary.click()
    }
    expect(await wide()).toBeLessThanOrEqual(0)
  })

  test("a summary and a status link are at least 44 px high", async ({ page }) => {
    await serve(page, four)
    const heights = await page
      .locator(".fr-silent > details > summary, .fr-status-link")
      .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height))
    for (const height of heights) expect(height).toBeGreaterThanOrEqual(44)
  })
})
