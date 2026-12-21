import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import type { InviteView } from "../../apps/site/src/worker/feedback.ts"

// The invitations as cards (#363): the grid, the filter that dims, "Hide dimmed", the actions.

const report = buildReport(fixtureRows(), new Date("2026-12-14T09:00:00Z"), fixtureConfig)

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
  await page.route("**/_/feedback/**", (route: Route) => {
    if (route.request().resourceType() !== "document") return route.continue()
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: renderPage(report, {
        room: "invites",
        stylesheet: href,
        config: fixtureConfig,
        invites,
      }),
    })
  })
  await page.goto("/_/feedback/invites/")
  const details = page.locator("#fr-invites > details")
  if (!(await details.evaluate((node: HTMLDetailsElement) => node.open))) {
    await details.locator("> summary").click()
  }
  await expect(details).toHaveJSProperty("open", true)
}

const cards = (page: Page) => page.locator("#fr-inv-list .fr-inv-row")
const seg = (page: Page, name: RegExp) =>
  page.locator("#fr-inv-filter").getByRole("button", { name })
const opacity = (page: Page, key: string) =>
  page
    .locator(`.fr-inv-row[data-key="${key}"]`)
    .evaluate((node) => Number(getComputedStyle(node).opacity))

test.describe("the invitation cards at 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("four cards in a row, the head is the heading and the count", async ({ page }) => {
    await serve(page)
    const tops = await cards(page).evaluateAll((nodes) =>
      nodes.map((node) => Math.round(node.getBoundingClientRect().top))
    )
    expect(tops.slice(0, 4).every((top) => top === tops[0])).toBe(true)
    expect(tops[4]).toBeGreaterThan(tops[0]!)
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
    await expect.poll(() => opacity(page, "DDDDDD")).toBeCloseTo(0.1, 2)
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
    await expect(cards(page).locator("visible=true")).toHaveCount(5)
  })

  test("the counts add up to All, and follow a revoke", async ({ page }) => {
    await serve(page)
    const count = async (name: RegExp) =>
      Number((await seg(page, name).locator(".fr-count").textContent()) ?? "NaN")
    const sum = async () =>
      (await count(/^answered/)) +
      (await count(/^opened/)) +
      (await count(/^not opened/)) +
      (await count(/^revoked/))
    expect(await count(/^All/)).toBe(5)
    expect(await sum()).toBe(5)
    await page.route("**/_/api/invites/*", (route) =>
      route.request().method() === "DELETE"
        ? route.fulfill({ status: 200, contentType: "application/json", body: '{"revoked":true}' })
        : route.continue()
    )
    const row = page.locator('.fr-inv-row[data-key="BBBBBB"]')
    await row.getByRole("button", { name: /^Revoke/ }).click()
    await page.locator("dialog#confirm").getByRole("button", { name: "Revoke link" }).click()
    await expect(row).toHaveAttribute("data-status", "revoked")
    expect(await count(/^opened/)).toBe(1)
    expect(await count(/^revoked/)).toBe(2)
    expect(await sum()).toBe(5)
  })

  test("on hover the state row gives way to the actions; copy and revoke work from the keyboard", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    await serve(page)
    const row = page.locator('.fr-inv-row[data-key="BBBBBB"]')
    const tools = row.locator(".fr-inv-tools")
    await expect.poll(() => tools.evaluate((n) => Number(getComputedStyle(n).opacity))).toBe(0)
    await row.hover()
    await expect.poll(() => tools.evaluate((n) => Number(getComputedStyle(n).opacity))).toBe(1)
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
    await expect(seg(page, /^All/)).toHaveText("All 6")
    await expect(page.locator("#fr-inv-answer")).toHaveText("6")
    const same = await page.evaluate(() => {
      const rows = [...document.querySelectorAll(".fr-inv-row")]
      const shape = (n: Element) => [...n.querySelectorAll("*")].map((e) => e.className).join("|")
      return [shape(rows[0]!), shape(rows[1]!)]
    })
    expect(same[0]).toBe(same[1])
  })
})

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
    expect(await row.locator(".fr-inv-tools").evaluate((n) => getComputedStyle(n).opacity)).toBe(
      "1"
    )
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true)
  })
})
