import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import type { InviteView } from "../../apps/site/src/worker/feedback.ts"

// The invitations as cards (#363): the grid, the filter that dims, "Hide dimmed", the actions; the
// Active and Revoked views, restore and many at once, delete, the deleted list and the way to a
// session (#532).

// Pia's key is on Ada's note and on one more session without a note.
const rows = [
  ...fixtureRows().map((row) =>
    row.session_id === "fixture-ada" && row.event === "feedback_submitted"
      ? { ...row, payload: JSON.stringify({ ...JSON.parse(row.payload), inviteKey: "CCCCCC" }) }
      : row
  ),
  {
    id: 9001,
    received_at: "2026-12-14 08:30:00",
    event: "session_start",
    session_id: "fixture-again",
    payload: JSON.stringify({ inviteKey: "CCCCCC" }),
  },
]
const report = buildReport(rows, new Date("2026-12-14T09:00:00Z"), fixtureConfig)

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

const invites: InviteView[] = [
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
    note: "Sent by mail after the talk, a long line",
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
  invite({
    key: "EEEEEE",
    name: "Olga Opened",
    variant: "a",
    status: "opened",
    firstSeenAt: "2026-12-15 11:00:00",
    lastSeenAt: "2026-12-15 11:30:00",
  }),
]

async function serve(
  page: Page,
  address = "/_/feedback/invites/",
  list: InviteView[] = invites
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
  await page.route("**/_/feedback/**", (route: Route) => {
    if (route.request().resourceType() !== "document") return route.continue()
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: renderPage(report, {
        room: new URL(route.request().url()).pathname.includes("/invites/") ? "invites" : "notes",
        stylesheet: href,
        config: fixtureConfig,
        invites: list,
        url: new URL(route.request().url()),
      }),
    })
  })
  await page.goto(address)
  // The room is the section itself: no fold to open first.
  await expect(page.locator(".pf-title")).toBeVisible()
}

const cards = (page: Page) => page.locator("#fr-inv-list .fr-inv-row")
const seg = (page: Page, name: RegExp) => page.locator("#fr-inv-filter").getByRole("link", { name })
const opacity = (page: Page, key: string) =>
  page
    .locator(`.fr-inv-row[data-key="${key}"]`)
    .evaluate((node) => Number(getComputedStyle(node).opacity))

test.describe("the invitation cards at 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("three cards in a row, the head is the heading and the count", async ({ page }) => {
    await serve(page)
    const tops = await cards(page).evaluateAll((nodes) =>
      nodes.map((node) => Math.round(node.getBoundingClientRect().top))
    )
    // Three, so that a card holds three actions on one line (Jan, 22 Dec).
    expect(tops).toHaveLength(4)
    expect(tops.slice(0, 3).every((top) => top === tops[0])).toBe(true)
    expect(tops[3]).toBeGreaterThan(tops[0]!)
    await expect(page.locator("#fr-inv-answer")).toHaveText("5")
    const bar = await page
      .locator("#fr-inv-bar")
      .evaluate((node) => node.getBoundingClientRect().height)
    expect(bar).toBeLessThan(60)
  })

  test("the filter dims, does not disable, and the pointer lifts a dimmed card to half", async ({
    page,
  }) => {
    await serve(page)
    await seg(page, /^opened/).click()
    await expect.poll(() => opacity(page, "AAAAAA")).toBeCloseTo(0.1, 2)
    await expect.poll(() => opacity(page, "BBBBBB")).toBe(1)
    await expect.poll(() => opacity(page, "CCCCCC")).toBeCloseTo(0.1, 2)
    expect(await page.locator(".fr-inv-row[inert]").count()).toBe(0)
    expect(await page.locator(".fr-inv-row[hidden]").count()).toBe(0)
    await page.locator('.fr-inv-row[data-key="AAAAAA"]').hover()
    await expect.poll(() => opacity(page, "AAAAAA")).toBeCloseTo(0.5, 2)
  })

  test("Hide dimmed shows only while something is dimmed and leaves the matching cards", async ({
    page,
  }) => {
    await serve(page)
    const hide = page.getByLabel("Hide dimmed")
    await expect(hide).toBeHidden()
    await seg(page, /^opened/).click()
    await expect(hide).toBeVisible()
    await hide.check()
    await expect(page.locator("#fr-inv-list .fr-inv-row:visible")).toHaveCount(2)
    await expect(page.locator("#fr-inv-list .fr-inv-row:visible .fr-name")).toHaveText([
      "Omar Opened",
      "Olga Opened",
    ])
    await seg(page, /^All/).click()
    await expect(hide).toBeHidden()
    await expect(cards(page).locator("visible=true")).toHaveCount(4)
  })

  test("the state counts add up to Active, and follow a revoke", async ({ page }) => {
    await serve(page)
    const count = async (name: RegExp) =>
      Number((await seg(page, name).locator(".fr-count").textContent()) ?? "NaN")
    const sum = async () =>
      (await count(/^answered/)) + (await count(/^opened/)) + (await count(/^not opened/))
    expect(await count(/^All/)).toBe(4)
    expect(await sum()).toBe(4)
    await page.route("**/_/api/invites/*", (route) =>
      route.request().method() === "DELETE"
        ? route.fulfill({ status: 200, contentType: "application/json", body: '{"revoked":true}' })
        : route.continue()
    )
    const row = page.locator('.fr-inv-row[data-key="BBBBBB"]')
    await row.getByRole("button", { name: /^Revoke/ }).click()
    await page.locator("dialog#confirm").getByRole("button", { name: "Revoke link" }).click()
    await expect(row).toHaveCount(0)
    expect(await count(/^opened/)).toBe(1)
    expect(await sum()).toBe(3)
    await expect(page.locator(".fr-inv-views a")).toHaveText(["Active 3", "Revoked 2"])
    await expect(page.locator("#fr-inv-answer")).toHaveText("5")
  })

  test("on hover the state row gives way to the actions; copy and revoke work from the keyboard", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await serve(page)
    const row = page.locator('.fr-inv-row[data-key="BBBBBB"]')
    // The buttons fade, not the band: a fading band would hold its blur back (Jan, 22 Dec).
    const tools = row.locator(".fr-inv-actions")
    await expect.poll(() => tools.evaluate((n) => Number(getComputedStyle(n).opacity))).toBe(0)
    await row.hover()
    await expect.poll(() => tools.evaluate((n) => Number(getComputedStyle(n).opacity))).toBe(1)
    // The sessions and the state give way; the name and the note stay (Jan, 22 Dec).
    const foot = row.locator(".fr-inv-foot")
    await expect.poll(() => foot.evaluate((n) => Number(getComputedStyle(n).opacity))).toBe(0)
    expect(await row.locator(".fr-inv-note").evaluate((n) => getComputedStyle(n).opacity)).toBe("1")
    await page.mouse.move(0, 0)
    await row.getByRole("button", { name: /^Copy link/ }).focus()
    await expect.poll(() => tools.evaluate((n) => Number(getComputedStyle(n).opacity))).toBe(1)
    await page.keyboard.press("Enter")
    await expect(row.locator("[data-copy]")).toHaveText("Copied.")
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("k=BBBBBB")
    await page.keyboard.press("Tab")
    await expect(row.getByRole("button", { name: /^Revoke/ })).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.locator("dialog#confirm")).toBeVisible()
  })

  test("a card made after a creation is a card like the others, first, with the success outline", async ({
    page,
  }) => {
    await serve(page)
    await page.route("**/_/api/invites", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 201,
            contentType: "application/json",
            body: JSON.stringify({
              invite: invite({ key: "ZZZZZZ", name: "Zed Tester", variant: "b", note: "Hi" }),
            }),
          })
        : route.continue()
    )
    await page.getByRole("button", { name: "Create invitations", exact: true }).click()
    const dialog = page.locator("dialog#fr-inv-dialog")
    await dialog.getByLabel("Name", { exact: true }).fill("Zed Tester")
    await dialog.getByRole("button", { name: "Create 1 invitation" }).click()
    const first = cards(page).first()
    await expect(first).toContainText("Zed Tester")
    await expect(first).toHaveClass(/is-new/)
    await expect(first.locator(".fr-letter")).toHaveText("B")
    await expect(first.locator(".fr-sw.fr-tone")).toHaveCount(1)
    await expect(first.locator('[data-slot="status"]')).toHaveText("not opened")
    await expect(seg(page, /^All/)).toHaveText("All 5")
    await expect(page.locator("#fr-inv-answer")).toHaveText("6")
    const same = await page.evaluate(() => {
      const rows = [...document.querySelectorAll(".fr-inv-row")]
      const shape = (n: Element) => [...n.querySelectorAll("*")].map((e) => e.className).join("|")
      return [shape(rows[0]!), shape(rows[1]!)]
    })
    expect(same[0]).toBe(same[1])
  })
})

const views = (page: Page) => page.locator(".fr-inv-views a")
const bar = (page: Page) => page.locator("#fr-inv-pickbar")
const pick = (page: Page, name: string) => page.getByRole("checkbox", { name: `Select ${name}` })
const every = (page: Page) =>
  page.getByRole("checkbox", { name: "Select every invitation in this view" })

/** Answers the bulk and single routes, and records what was asked. */
async function answer(page: Page, fail: string[] = []): Promise<string[]> {
  const asked: string[] = []
  await page.route("**/_/api/invites/**", (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace("/_/api/invites/", "")
    const body = request.postData()
    asked.push(`${request.method()} ${path}${body ? ` ${body}` : ""}`)
    const keys: string[] = body ? request.postDataJSON().keys : []
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        done: keys.filter((k) => !fail.includes(k)),
        failed: keys.filter((k) => fail.includes(k)),
      }),
    })
  })
  return asked
}

test.describe("views, restore and many at once", () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test("Active is the default; Revoked is an address of its own, and Restore needs no dialog", async ({
    page,
  }) => {
    await serve(page)
    await expect(views(page)).toHaveText(["Active 4", "Revoked 1"])
    await expect(views(page).first()).toHaveAttribute("aria-current", "page")
    await views(page).nth(1).click()
    await expect(page).toHaveURL(/\/invites\/\?view=revoked$/)
    await expect(cards(page)).toHaveCount(1)
    await expect(page.locator("#fr-inv-filter")).toHaveCount(0)
    const row = page.locator('.fr-inv-row[data-key="DDDDDD"]')
    // The view says revoked; the card shows what it would go back to.
    await expect(row.locator('[data-slot="was"]')).toHaveText("not opened")
    await expect(row.getByRole("button")).toHaveText(["Restore", "Delete"])

    const asked = await answer(page)
    await row.hover()
    await row.getByRole("button", { name: /^Restore/ }).click()
    await expect(row).toHaveCount(0)
    expect(asked).toEqual(["POST DDDDDD/restore"])
    await expect(page.locator("dialog#confirm")).toBeHidden()
    await expect(views(page)).toHaveText(["Active 5", "Revoked 0"])
    await expect(page.locator("#fr-inv-viewempty")).toHaveText("No revoked invitations.")
    await expect(every(page)).toBeHidden()
    await expect(page.locator("#fr-inv-status")).toHaveText(
      "The link for Rolf Revoked works again."
    )
  })

  test("the bar appears with a selection; Revoke asks once and names the count", async ({
    page,
  }) => {
    await serve(page)
    await expect(bar(page)).toBeHidden()
    await pick(page, "Nina Created").check()
    await pick(page, "Omar Opened").check()
    await expect(bar(page)).toBeVisible()
    await expect(bar(page)).toContainText("2 selected")
    await expect(bar(page).getByRole("button")).toHaveText(["Revoke", "Clear selection"])
    await expect(every(page)).toHaveJSProperty("indeterminate", true)

    const asked = await answer(page)
    const dialog = page.locator("dialog#confirm")
    await bar(page).getByRole("button", { name: "Revoke" }).click()
    await expect(dialog).toContainText("Revoke 2 links?")
    await dialog.getByRole("button", { name: "Keep it" }).click()
    expect(asked).toEqual([])
    await bar(page).getByRole("button", { name: "Revoke" }).click()
    await dialog.getByRole("button", { name: "Revoke 2 links" }).click()
    await expect(cards(page)).toHaveCount(2)
    expect(asked).toEqual(['POST revoke {"keys":["AAAAAA","BBBBBB"]}'])
    await expect(views(page)).toHaveText(["Active 2", "Revoked 3"])
    await expect(bar(page)).toBeHidden()
    await expect(page.locator("#fr-inv-status")).toHaveText("2 links revoked.")
  })

  test("every invitation in the view, never a dimmed one; what failed stays selected", async ({
    page,
  }) => {
    await serve(page)
    await every(page).check()
    await expect(bar(page)).toContainText("4 selected")
    await seg(page, /^opened/).click()
    await expect(bar(page)).toContainText("2 selected")
    await expect(pick(page, "Nina Created")).toBeHidden()
    await every(page).check()
    await expect(bar(page)).toContainText("2 selected")
    await answer(page, ["EEEEEE"])
    await bar(page).getByRole("button", { name: "Revoke" }).click()
    await page.getByRole("button", { name: "Revoke 2 links" }).click()
    await expect(cards(page)).toHaveCount(3)
    await expect(pick(page, "Olga Opened")).toBeChecked()
    await expect(page.locator("#fr-inv-status")).toHaveText(
      "1 link revoked. 1 was not done. Try again."
    )
    await bar(page).getByRole("button", { name: "Clear selection" }).click()
    await expect(bar(page)).toBeHidden()
  })

  test("many restored at once from the Revoked view, with no dialog", async ({ page }) => {
    await serve(page, "/_/feedback/invites/?view=revoked")
    const asked = await answer(page)
    await every(page).check()
    await expect(bar(page).getByRole("button")).toHaveText(["Restore", "Delete", "Clear selection"])
    await bar(page).getByRole("button", { name: "Restore" }).click()
    await expect(cards(page)).toHaveCount(0)
    expect(asked).toEqual(['POST restore {"keys":["DDDDDD"]}'])
  })

  test("the state filter's address opens the same view", async ({ page }) => {
    await serve(page, "/_/feedback/invites/?state=feedback")
    await expect(seg(page, /^answered/)).toHaveAttribute("aria-current", "true")
    await expect(page.locator(".fr-inv-row.is-off")).toHaveCount(3)
  })
})

const revoked = (key: string, name: string, over: Partial<InviteView> = {}): InviteView =>
  invite({ key, name, status: "revoked", revokedAt: "2026-12-16 11:00:00", ...over })
const three = [
  invite({ key: "AAAAAA", name: "Ann Live" }),
  revoked("DDDDDD", "Rolf"),
  revoked("FFFFFF", "Mia"),
  revoked("GGGGGG", "Tor"),
  revoked("HHHHHH", "Ela", { deletedAt: "2026-12-18 09:00:00" }),
]

for (const [width, height] of [
  [1280, 800],
  [390, 844],
] as const) {
  test.describe(`delete and sessions at ${width}`, () => {
    test.use({ viewport: { width, height }, hasTouch: width === 390 })
    const revokedView = "/_/feedback/invites/?view=revoked"
    const dialog = (page: Page) => page.locator("dialog#confirm")
    const goneLink = (page: Page) => page.locator("#fr-inv-gonelink a")

    test("delete one, then many: one question each, naming the count", async ({ page }) => {
      await serve(page, revokedView, three)
      const asked = await answer(page)
      await expect(goneLink(page)).toHaveText("Deleted (1)")
      const row = page.locator('.fr-inv-row[data-key="DDDDDD"]')
      await row.hover()
      await row.getByRole("button", { name: /^Delete/ }).click()
      await expect(dialog(page)).toContainText("Delete 1 invitation for good?")
      await dialog(page).getByRole("button", { name: "Keep it" }).click()
      expect(asked).toEqual([])
      await row.getByRole("button", { name: /^Delete/ }).click()
      await dialog(page).getByRole("button", { name: "Delete 1 invitation" }).click()
      await expect(row).toHaveCount(0)
      await expect(goneLink(page)).toHaveText("Deleted (2)")

      await every(page).check()
      await bar(page).getByRole("button", { name: "Delete" }).click()
      await expect(dialog(page)).toContainText("Delete 2 invitations for good?")
      await expect(dialog(page)).toContainText(
        "Their links never work again; their notes and sessions stay."
      )
      await dialog(page).getByRole("button", { name: "Delete 2 invitations" }).click()
      await expect(cards(page)).toHaveCount(0)
      expect(asked).toEqual(["POST DDDDDD/delete", 'POST delete {"keys":["FFFFFF","GGGGGG"]}'])
      await expect(goneLink(page)).toHaveText("Deleted (4)")
      await expect(views(page)).toHaveText(["Active 1", "Revoked 0"])
      await expect(page.locator("#fr-inv-answer")).toHaveText("1")
    })

    test("before the migration the refusal says why, and the card stays", async ({ page }) => {
      await serve(page, revokedView, three)
      await page.route("**/_/api/invites/**", (route) =>
        route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "Deleting is not available yet." }),
        })
      )
      await every(page).check()
      await bar(page).getByRole("button", { name: "Delete" }).click()
      await dialog(page).getByRole("button", { name: "Delete 3 invitations" }).click()
      await expect(page.locator("#fr-inv-status")).toHaveText("Deleting is not available yet.")
      await expect(cards(page)).toHaveCount(3)
    })

    test("the deleted list is one link away, plain, with a way back", async ({ page }) => {
      await serve(page, revokedView, three)
      await goneLink(page).click()
      await expect(page).toHaveURL(/\?view=deleted$/)
      const gone = page.locator(".fr-inv-gone")
      await expect(gone).toHaveCount(1)
      await expect(gone).toContainText("Ela")
      await expect(gone).toContainText("Deleted 18 Dec 2026")
      await expect(page.locator(".fr-inv-gonelist").getByRole("button")).toHaveCount(0)
      await expect(cards(page)).toHaveCount(0)
      await expect(every(page)).toBeHidden()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
      ).toBe(true)
      expect((await new AxeBuilder({ page }).include("#fr-invites").analyze()).violations).toEqual(
        []
      )
      await page.getByRole("link", { name: "Back to revoked" }).click()
      await expect(cards(page)).toHaveCount(3)
    })

    test("every card keeps its lines in place: name, note, sessions, state", async ({ page }) => {
      await serve(page)
      const places = await cards(page).evaluateAll((nodes) =>
        nodes.map((card) => {
          const top = card.getBoundingClientRect().top
          return [".fr-inv-note", ".fr-inv-sess", ".fr-inv-foot"].map((s) =>
            Math.round(card.querySelector(s)!.getBoundingClientRect().top - top)
          )
        })
      )
      expect(new Set(places.map((p) => p.join())).size).toBe(1)
      // The line of sessions is something to read; the way there is the button among the actions.
      const line = page.locator('.fr-inv-row[data-key="CCCCCC"] .fr-inv-sess')
      await expect(line).toHaveText("Sessions (2)")
      await expect(line).toHaveAttribute("aria-hidden", "true")
      expect(await line.locator("a, button").count()).toBe(0)
    })

    test("at the narrowest card the three actions fit on one line", async ({ page }) => {
      await serve(page, "/_/feedback/invites/?view=revoked", [
        invite({
          key: "CCCCCC",
          name: "Pia Answered",
          status: "revoked",
          revokedAt: "2026-12-14 08:00:00",
        }),
      ])
      const grid = page.locator(".fr-inv-grid")
      // The smallest track the grid allows.
      await grid.evaluate((n) => ((n as HTMLElement).style.gridTemplateColumns = "18rem"))
      const actions = page.locator('.fr-inv-row[data-key="CCCCCC"] .fr-inv-actions')
      await expect(actions.locator("button, a")).toHaveCount(3)
      // Room for two digits.
      await actions.locator(".fr-inv-notelink").evaluate((n) => (n.textContent = "Sessions (12)"))
      expect(await actions.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true)
    })

    test("a card with sessions leads to them; the Notes room is filtered and says so", async ({
      page,
    }) => {
      const errors: string[] = []
      page.on("pageerror", (error) => errors.push(error.message))
      await serve(page)
      await expect(page.locator(".fr-inv-notelink")).toHaveCount(1)
      const link = page.locator('.fr-inv-row[data-key="CCCCCC"] .fr-inv-notelink')
      await page.locator('.fr-inv-row[data-key="CCCCCC"]').hover()
      await expect(link).toHaveText("Sessions (2)")
      await link.click()
      await expect(page).toHaveURL(/\/_\/feedback\/\?invite=CCCCCC$/)
      await expect(page.locator(".fr-invite-on")).toContainText(
        "Showing one invitation: Pia Answered. 1 note, 1 session without a note."
      )
      await expect(page.locator("article.fr-card")).toHaveCount(1)
      await expect(page.locator(".fr-silent-row")).toHaveCount(1)
      await expect(page.locator(".fr-silent-row")).toBeVisible()
      await expect(page.locator(".fr-status, .fr-filters, #variants")).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true
      )
      expect((await new AxeBuilder({ page }).include(".fr").analyze()).violations).toEqual([])
      await page.getByRole("link", { name: "Show every note" }).click()
      await expect(page.locator(".fr-invite-on")).toHaveCount(0)
      expect(errors).toEqual([])
    })
  })
}

test.describe("the invitation cards at 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test("one card in a row, the actions always there, nothing scrolls sideways", async ({
    page,
  }) => {
    await serve(page)
    const lefts = await cards(page).evaluateAll((nodes) =>
      nodes.map((node) => Math.round(node.getBoundingClientRect().left))
    )
    expect(new Set(lefts).size).toBe(1)
    const row = page.locator('.fr-inv-row[data-key="BBBBBB"]')
    await expect(row.getByRole("button", { name: /^Copy link/ })).toBeVisible()
    expect(await row.locator(".fr-inv-actions").evaluate((n) => getComputedStyle(n).opacity)).toBe(
      "1"
    )
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true)
  })

  test("a selection at 390: the bar stays inside the window", async ({ page }) => {
    await serve(page)
    await pick(page, "Omar Opened").check()
    await expect(bar(page)).toBeVisible()
    await expect
      .poll(async () => {
        const box = await bar(page).boundingBox()
        return box !== null && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844
      })
      .toBe(true)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true)
  })
})

// The selection bar is sticky at the window's foot. Tab must never land behind it (#534 review).
const many: InviteView[] = Array.from({ length: 40 }, (_, i) =>
  invite({ key: `T${String(i).padStart(5, "0")}`, name: `Tester ${i}` })
)
for (const viewport of [
  { width: 390, height: 664 },
  { width: 1280, height: 720 },
]) {
  test(`at ${viewport.width}, Tab never lands behind the selection bar`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await serve(page, "/_/feedback/invites/", many)
    await pick(page, "Tester 0").check()
    await expect(bar(page)).toBeVisible()
    await pick(page, "Tester 0").focus()
    const hidden: string[] = []
    for (let step = 0; step < 60; step++) {
      await page.keyboard.press("Tab")
      const covered = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        const bar = document.getElementById("fr-inv-pickbar")
        if (!el || !bar || bar.hidden || bar.contains(el)) return null
        const box = el.getBoundingClientRect()
        const top = bar.getBoundingClientRect().top
        if (box.height === 0 || box.bottom <= top) return null
        return el.getAttribute("aria-label") || el.textContent?.trim() || el.tagName
      })
      if (covered) hidden.push(covered)
    }
    expect(hidden, "controls focused behind the bar").toEqual([])
  })
}
