import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Locator, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import type { InviteView } from "../../apps/site/src/worker/feedback.ts"

// Creating invitations in a dialog (#364): a table of rows, driven from the keyboard, one
// POST per row, in order. The API is stubbed the way the other invitation specs stub it.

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

type Body = { name: string; note: string; variant?: string }

/** Stubs the POST: each request is recorded and answered by `answer` (index from 0). */
async function stub(
  page: Page,
  answer: (body: Body, index: number) => { status: number; body: unknown }
): Promise<Body[]> {
  const bodies: Body[] = []
  await page.route("**/_/api/invites", async (route) => {
    if (route.request().method() !== "POST") return route.continue()
    const body = route.request().postDataJSON() as Body
    const reply = answer(body, bodies.length)
    bodies.push(body)
    return route.fulfill({
      status: reply.status,
      contentType: "application/json",
      body: JSON.stringify(reply.body),
    })
  })
  return bodies
}

const created = (body: Body, index: number) => ({
  status: 201,
  body: {
    invite: invite({
      key: `NEW00${index}`,
      name: body.name,
      note: body.note,
      variant: body.variant ?? ["b", "default", "d"][index] ?? "a",
    }),
  },
})

const opener = (page: Page) => page.getByRole("button", { name: "Create invitations", exact: true })
const dialog = (page: Page) => page.locator("dialog#fr-inv-dialog")
const names = (page: Page) => dialog(page).locator('.fr-inv-trow [name="name"]')
const nameValues = (page: Page) =>
  names(page).evaluateAll((nodes) => nodes.map((node) => (node as HTMLInputElement).value))
const primary = (page: Page) => dialog(page).locator("[data-create]")
const message = (page: Page) => dialog(page).locator("#fr-inv-dlg-msg")
const cardNames = (page: Page) => page.locator("#fr-inv-list .fr-inv-row .fr-name")
const hasOutline = (field: Locator) =>
  field.evaluate((node) => {
    const style = getComputedStyle(node)
    return { width: style.outlineWidth, style: style.outlineStyle, color: style.outlineColor }
  })

test.describe("the creation dialog at 1440", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("opens from the button, labelled by its title, one empty row, the balance in its head", async ({
    page,
  }) => {
    await serve(page)
    await expect(dialog(page)).toBeHidden()
    await opener(page).focus()
    await page.keyboard.press("Enter")
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page)).toHaveAttribute("aria-labelledby", "fr-inv-dlg-h")
    await expect(dialog(page).getByRole("heading", { name: "Create invitations" })).toBeVisible()
    await expect(names(page)).toHaveCount(1)
    await expect(names(page).first()).toBeFocused()
    await expect(primary(page)).toBeDisabled()
    // One bar per variant; the one Auto gives next is marked and says so.
    const bars = dialog(page).locator("#fr-inv-bars > li")
    await expect(bars).toHaveCount(fixtureConfig.variants.ids.length)
    await expect(dialog(page).locator("#fr-inv-bars > li.is-next")).toHaveCount(1)
    await expect(dialog(page).locator("#fr-inv-bars > li.is-next")).toContainText(
      "Auto gives this one next."
    )
    // The three hints are printed under the table.
    await expect(dialog(page).locator(".fr-inv-keys kbd")).toHaveCount(3)
    // The form under the grid is gone; so is the old way to create.
    await expect(page.locator("#fr-inv-form")).toHaveCount(0)
  })

  test("three invitations from the keyboard alone: three POSTs in order, cards first, counts follow", async ({
    page,
  }) => {
    await serve(page)
    const bodies = await stub(page, created)
    await opener(page).focus()
    await page.keyboard.press("Enter")
    await page.keyboard.type("Marta")
    await page.keyboard.press("Tab")
    await page.keyboard.type("Design lead")
    await page.keyboard.press("Enter")
    await expect(names(page)).toHaveCount(2)
    await expect(names(page).nth(1)).toBeFocused()
    await page.keyboard.type("Olek")
    await page.keyboard.press("Enter")
    await page.keyboard.type("Sam")
    await expect(primary(page)).toHaveText("Create 3 invitations")
    await page.keyboard.press("ControlOrMeta+Enter")

    await expect(message(page)).toHaveText("3 invitations created.")
    expect(await hasOutline(message(page)).catch(() => null)).not.toBeNull()
    expect(bodies).toEqual([
      { name: "Marta", note: "Design lead" },
      { name: "Olek", note: "" },
      { name: "Sam", note: "" },
    ])
    // Each card is first when it is made: the last made stands first.
    await expect(cardNames(page)).toHaveText([
      "Sam",
      "Olek",
      "Marta",
      "Nina Created",
      "Omar Opened",
      "Pia Answered",
    ])
    await expect(page.locator("#fr-inv-list .fr-inv-row.is-new")).toHaveCount(3)
    await expect(page.locator("#fr-inv-filter .fr-seg").first()).toHaveText("All 6")
    await expect(page.locator("#fr-inv-answer")).toHaveText("6")
    await expect(page.locator('#fr-inv-counts li[data-variant="b"]')).toContainText("+ 2 open")
    // The success line is in the success colour, and the dialog closes after a beat, not at once.
    const colour = await message(page).evaluate((node) => getComputedStyle(node).color)
    const ok = await page.evaluate(() => {
      const probe = document.createElement("i")
      probe.style.color = "var(--fr-ok)"
      document.body.append(probe)
      const value = getComputedStyle(probe).color
      probe.remove()
      return value
    })
    expect(colour).toBe(ok)
    await expect(dialog(page)).toBeVisible()
    await expect(dialog(page)).toBeHidden({ timeout: 4000 })
    await expect(opener(page)).toBeFocused()
  })

  test("Enter, Backspace and the two-step Escape", async ({ page }) => {
    await serve(page)
    await opener(page).click()
    await expect(names(page)).toHaveCount(1)
    // Enter on an empty last row adds nothing; with a name it adds a row and moves there.
    await page.keyboard.press("Enter")
    await expect(names(page)).toHaveCount(1)
    await page.keyboard.type("Ada")
    await page.keyboard.press("Enter")
    await expect(names(page)).toHaveCount(2)
    await expect(names(page).nth(1)).toBeFocused()
    // Backspace in an empty Name of an empty row removes it and goes to the previous Name.
    await page.keyboard.press("Backspace")
    await expect(names(page)).toHaveCount(1)
    await expect(names(page).first()).toBeFocused()
    await expect(names(page).first()).toHaveValue("Ada")
    // A name that is not empty keeps its row.
    await page.keyboard.press("Enter")
    await page.keyboard.type("Bo")
    await page.keyboard.press("Backspace")
    await expect(names(page)).toHaveCount(2)
    await page.keyboard.press("Backspace")
    await expect(names(page).nth(1)).toHaveValue("")
    // Escape with text asks once, and says how many rows it would discard; the second closes.
    await page.keyboard.press("Escape")
    await expect(dialog(page)).toBeVisible()
    await expect(message(page)).toHaveText("Press Esc again to discard 1 row.")
    await page.keyboard.press("Escape")
    await expect(dialog(page)).toBeHidden()
    await expect(opener(page)).toBeFocused()
    // Nothing typed: Escape closes at once.
    await opener(page).click()
    await expect(names(page)).toHaveCount(1)
    await expect(names(page).first()).toHaveValue("")
    await page.keyboard.press("Escape")
    await expect(dialog(page)).toBeHidden()
    // The remove control of a row.
    await opener(page).click()
    await page.keyboard.type("A")
    await page.keyboard.press("Enter")
    await page.keyboard.type("B")
    await dialog(page).getByRole("button", { name: "Remove this row" }).first().click()
    await expect(names(page)).toHaveCount(1)
    await expect(names(page).first()).toHaveValue("B")
    await expect(primary(page)).toHaveText("Create 1 invitation")
  })

  test("a failure on the second row keeps it and the ones after it, with its reason", async ({
    page,
  }) => {
    await serve(page)
    const bodies = await stub(page, (body, index) =>
      index === 1 ? { status: 400, body: { error: "variant" } } : created(body, index)
    )
    await opener(page).click()
    await page.keyboard.type("Marta")
    await page.keyboard.press("Enter")
    await page.keyboard.type("Olek")
    await page.keyboard.press("Enter")
    await page.keyboard.type("Sam")
    await primary(page).click()

    await expect(message(page)).toContainText("1 created.")
    await expect(message(page)).toContainText("Not created: Olek.")
    await expect(message(page)).toContainText("That variant is not available.")
    expect(bodies.map((body) => body.name)).toEqual(["Marta", "Olek"])
    await expect(dialog(page)).toBeVisible()
    expect(await nameValues(page)).toEqual(["Olek", "Sam"])
    await expect(cardNames(page)).toHaveText([
      "Marta",
      "Nina Created",
      "Omar Opened",
      "Pia Answered",
    ])
    // The failed row's Name is outlined in the danger colour, as is the line; focus is on it.
    const failed = dialog(page).locator(".fr-inv-trow.is-fail")
    await expect(failed).toHaveCount(1)
    await expect(failed.locator('[name="name"]')).toBeFocused()
    const outline = await hasOutline(failed.locator('[name="name"]'))
    expect(outline.style).toBe("solid")
    expect(outline.width).toBe("2px")
    const line = await message(page).evaluate((node) => getComputedStyle(node).color)
    expect(outline.color).toBe(line)
    await expect(message(page)).toHaveAttribute("role", "status")
    await expect(primary(page)).toHaveText("Create 2 invitations")
    // Trying again sends only what is left.
    await primary(page).click()
    await expect(message(page)).toHaveText("2 invitations created.")
    expect(bodies.map((body) => body.name)).toEqual(["Marta", "Olek", "Olek", "Sam"])
    await expect(dialog(page)).toBeHidden({ timeout: 4000 })
    await expect(opener(page)).toBeFocused()
  })

  test("while requests run the button says so and the dialog does not close", async ({ page }) => {
    await serve(page)
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    await page.route("**/_/api/invites", async (route) => {
      if (route.request().method() !== "POST") return route.continue()
      await gate
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ invite: invite({ key: "SLOW00", name: "Slow", variant: "b" }) }),
      })
    })
    await opener(page).click()
    await page.keyboard.type("Slow")
    await page.keyboard.press("ControlOrMeta+Enter")
    await expect(primary(page)).toHaveText("Creating…")
    await expect(primary(page)).toBeDisabled()
    await page.keyboard.press("Escape")
    await dialog(page).getByRole("button", { name: "Cancel" }).click({ force: true })
    await expect(dialog(page)).toBeVisible()
    release()
    await expect(message(page)).toHaveText("1 invitation created.")
  })

  test("a failed request says it, and the row stays", async ({ page }) => {
    await serve(page)
    await page.route("**/_/api/invites", (route) =>
      route.request().method() === "POST" ? route.abort() : route.continue()
    )
    await opener(page).click()
    await page.keyboard.type("Zed")
    await page.keyboard.press("ControlOrMeta+Enter")
    await expect(message(page)).toContainText("The request failed. No invitation was made.")
    expect(await nameValues(page)).toEqual(["Zed"])
    await expect(cardNames(page)).toHaveCount(3)
  })

  for (const theme of ["light", "dark"] as const) {
    test(`axe finds nothing in the open dialog, ${theme}`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem("strm-theme", value), theme)
      await serve(page)
      await opener(page).click()
      await page.keyboard.type("Marta")
      await page.keyboard.press("Enter")
      await expect(dialog(page)).toBeVisible()
      const results = await new AxeBuilder({ page }).include("#fr-inv-dialog").analyze()
      expect(results.passes.length).toBeGreaterThan(0)
      expect(results.violations).toEqual([])
    })
  }
})

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("there is no button to create, and the dialog stays shut", async ({ page }) => {
    await serve(page)
    await expect(dialog(page)).toBeHidden()
    await expect(page.locator("#fr-inv-create-slot button")).toHaveCount(0)
  })
})

test.describe("the creation dialog at 390", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test("fills the width, each row stacked, nothing scrolls sideways", async ({ page }) => {
    await serve(page)
    await opener(page).click()
    await page.keyboard.type("Marta")
    const box = await dialog(page).boundingBox()
    expect(box!.width).toBeGreaterThan(390 - 40)
    expect(box!.x).toBeGreaterThanOrEqual(0)
    const row = dialog(page).locator(".fr-inv-trow").first()
    const name = await row.locator('[name="name"]').boundingBox()
    const note = await row.locator('[name="note"]').boundingBox()
    const variant = await row.locator('[name="variant"]').boundingBox()
    expect(note!.y).toBeGreaterThan(name!.y + name!.height - 1)
    expect(variant!.y).toBeGreaterThan(note!.y + note!.height - 1)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true)
  })
})
