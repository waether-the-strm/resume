import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import type { InviteView } from "../../apps/site/src/worker/feedback.ts"
import type { BoardEntry } from "../../apps/site/src/worker/board.ts"

// The panel as one page (#365): axe over every fold open, over the delete confirmation, the
// create dialog's footer on a phone, and the measurements the rebuild is judged by.

const report = buildReport(fixtureRows(), new Date("2026-12-14T09:00:00Z"), fixtureConfig)
const invite = (key: string, name: string, over: Partial<InviteView>): InviteView => ({
  key,
  name,
  variant: "a",
  note: "",
  createdAt: "2026-12-10 10:00:00",
  firstSeenAt: null,
  lastSeenAt: null,
  revokedAt: null,
  status: "created",
  feedbackAt: null,
  ...over,
})
const invites: InviteView[] = [
  invite("AAAAAA", "Nina", { variant: "b", note: "Met at a meetup" }),
  invite("BBBBBB", "Omar", {
    variant: "c",
    status: "opened",
    firstSeenAt: "2026-12-11 10:00:00",
    lastSeenAt: "2026-12-11 12:30:00",
  }),
  invite("CCCCCC", "Pia", {
    status: "feedback",
    firstSeenAt: "2026-12-11 10:00:00",
    lastSeenAt: "2026-12-11 10:00:00",
    feedbackAt: "2026-12-11T10:20:00.000Z",
  }),
  invite("DDDDDD", "Quin", {
    status: "revoked",
    revokedAt: "2026-12-12 09:00:00",
  }),
]

async function serve(page: Page, theme?: "light" | "dark"): Promise<void> {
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
    const room = new URL(route.request().url()).pathname.includes("/invites/") ? "invites" : "notes"
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: renderPage(report, {
        room,
        stylesheet: href as string,
        config: fixtureConfig,
        invites,
      }),
    })
  })
  if (theme) await page.addInitScript((value) => localStorage.setItem("strm-theme", value), theme)
  await page.goto("/_/feedback/")
}

test.describe("the panel as one page", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  for (const theme of ["light", "dark"] as const) {
    test(`axe finds nothing on the whole page with every fold open, ${theme}`, async ({ page }) => {
      await serve(page, theme)
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme)
      await page.evaluate(() =>
        document.querySelectorAll("details").forEach((d) => ((d as HTMLDetailsElement).open = true))
      )
      await page.locator(".fr-notes .fr-row").first().click()
      const results = await new AxeBuilder({ page }).analyze()
      expect(results.passes.length).toBeGreaterThan(0)
      expect(results.violations).toEqual([])
    })
  }

  test("axe finds nothing in the delete confirmation", async ({ page }) => {
    await serve(page)
    await page.locator(".fr-notes .fr-row").first().click()
    await page.locator(".fr-notes .fr-card.is-open [data-delete]").click()
    await expect(page.locator("dialog#confirm")).toBeVisible()
    const results = await new AxeBuilder({ page }).include("dialog#confirm").analyze()
    expect(results.passes.length).toBeGreaterThan(0)
    expect(results.violations).toEqual([])
  })

  test("with no note at all the variants are one calm line", async ({ page }) => {
    await page.goto("/")
    await page.route("**/_/feedback/", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: renderPage(buildReport([], new Date("2026-12-14T09:00:00Z"), fixtureConfig), {
          config: fixtureConfig,
          invites: [],
        }),
      })
    )
    await page.goto("/_/feedback/")
    await expect(page.locator("#variants .fr-empty")).toHaveText("Nobody rated a variant yet.")
    await expect(page.locator("#variants .fr-vcard")).toHaveCount(0)
    await expect(page.locator("#variants button, #variants .fr-vrow")).toHaveCount(0)
  })
})

test.describe("without JavaScript", () => {
  test.use({ viewport: { width: 1280, height: 900 }, javaScriptEnabled: false })

  test("no control that needs the script is drawn", async ({ page }) => {
    await serve(page)
    await expect(page.locator("#fr-theme")).toBeHidden()
    await expect(page.locator(".fr-notes-head .fr-mode")).toBeHidden()
    await expect(page.locator(".fr-vall")).toBeHidden()
    await expect(page.locator(".fr-vfold").first()).toBeHidden()
  })
})

test.describe("the head and the create dialog on a phone", () => {
  test.use({ viewport: { width: 390, height: 600 }, hasTouch: true, isMobile: true })

  test("both exports share one line and stay inside the page; the frame has the bar and Menu", async ({
    page,
  }) => {
    await serve(page)
    const boxes = await page.locator("#export-json, #export-md").evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect()
        return { top: r.top, bottom: r.bottom, right: r.right }
      })
    )
    expect(Math.max(...boxes.map((b) => b.top)), "both share a line").toBeLessThan(
      Math.min(...boxes.map((b) => b.bottom))
    )
    expect(Math.max(...boxes.map((b) => b.right))).toBeLessThanOrEqual(390)
    await expect(page.locator(".pf-bar [data-pf-menu]")).toBeVisible()
    await expect(page.locator("#fr-theme")).toHaveCount(0)
  })

  test("in the invitations room the count is in the head's line, not in a heading of its own", async ({
    page,
  }) => {
    await serve(page)
    await page.goto("/_/feedback/invites/")
    await expect(page.locator(".pf-head__meta #fr-inv-answer")).toHaveText("4")
    await expect(page.locator(".pf-head__meta")).toContainText("4 invitations")
    await expect(page.locator("#inv-h")).toHaveCount(0)
  })

  test("the hints are gone on touch, and the result line and buttons stay in view with many rows", async ({
    page,
  }) => {
    await serve(page)
    await page.goto("/_/feedback/invites/")
    await page.getByRole("button", { name: "Create invitations" }).first().tap()
    const dialog = page.locator("#fr-inv-dialog")
    await expect(dialog).toBeVisible()
    for (let i = 0; i < 6; i++) {
      await page.keyboard.type(`Tester ${i}`)
      await page.keyboard.press("Enter")
    }
    await expect(dialog.locator(".fr-inv-keys")).toBeHidden()
    const viewport = page.viewportSize()?.height ?? 0
    for (const selector of ["[data-create]", "[data-cancel]", "#fr-inv-dlg-msg"]) {
      const box = await dialog.locator(selector).boundingBox()
      expect(box, selector).not.toBeNull()
      expect((box?.y ?? 0) + (box?.height ?? 0), selector).toBeLessThanOrEqual(viewport)
    }
    const scrolls = await dialog
      .locator("#fr-inv-table")
      .evaluate((node) => node.scrollHeight > node.clientHeight)
    expect(scrolls, "the rows scroll inside the dialog").toBe(true)
  })
})

test.describe("the measurements", () => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    test(`first note, page height, note rows and overflow at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await serve(page)
      const m = await page.evaluate(() => {
        const first = document.querySelector(".fr-notes .fr-card")?.getBoundingClientRect()
        const notes = document.querySelector("#notes")?.getBoundingClientRect()
        return {
          firstNoteTop: Math.round((first?.top ?? 0) + scrollY),
          pageHeight: document.documentElement.scrollHeight,
          notesHeight: Math.round(notes?.height ?? 0),
          rows: document.querySelectorAll(".fr-notes .fr-card").length,
          overflow: document.documentElement.scrollWidth - innerWidth,
        }
      })
      test.info().annotations.push({
        type: `measure ${width}`,
        description: `first note ${m.firstNoteTop}px (${(m.firstNoteTop / height).toFixed(2)} screens); page ${m.pageHeight}px (${(m.pageHeight / height).toFixed(2)} screens); ${m.rows} rows ${m.notesHeight}px; overflow ${m.overflow}`,
      })
      expect(m.rows).toBe(20)
      expect(m.overflow).toBe(0)
      expect(m.firstNoteTop / height).toBeLessThan(width === 1440 ? 1.5 : 2.5)
      expect(m.notesHeight).toBeLessThan(20 * 130)
    })
  }
})

test.describe("a return visit, with the script as the Worker's bundler leaves it", () => {
  // The script carries `freshLine` as source text. The bundler keeps function names by wrapping
  // a nested function in `__name(fn, "name")`, so that call is in the text the page receives.
  // `freshLine` only runs fully on a return visit: there the page threw "__name is not defined"
  // and every script after the status, the notes' rows included, never started.
  test("the rows still open and the New tile counts", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(String(error)))
    await page.goto("/")
    const href = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => {
      for (const link of links) {
        const value = link.getAttribute("href")
        if (value?.startsWith("/_astro/") && value.endsWith(".css")) return value
      }
      return null
    })
    await page.evaluate(() => localStorage.setItem("fr-seen", "2026-12-01T00:00:00.000Z"))
    const plain = renderPage(report, {
      stylesheet: href as string,
      config: fixtureConfig,
      invites,
    })
    const bundled = plain.replace(
      /const add = (\([^)]*\)[^=]*=>\s*\{[\s\S]*?\n {2}\})/,
      'const add = /* @__PURE__ */ __name($1, "add")'
    )
    expect(bundled, "the nested function is wrapped as the bundler wraps it").toContain("__name((")
    await page.route("**/_/feedback/**", async (route: Route) => {
      if (route.request().resourceType() !== "document") return route.continue()
      return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: bundled })
    })
    await page.goto("/_/feedback/")
    await expect(page.locator("#fr-status-new")).toContainText("since 1 Dec")
    const row = page.locator(".fr-notes .fr-card .fr-row").first()
    await row.click()
    await expect(row).toHaveAttribute("aria-expanded", "true")
    expect(errors).toEqual([])
  })
})

// Series 4 (#496): each of the panel's three rooms is a room of the frame. The head is the
// frame's, the body starts at its left edge, nothing overflows, one h1 and no heading or fold
// that repeats it.
const boardEntries: BoardEntry[] = [
  {
    id: 1,
    name: "Ada",
    ms: 24_300,
    at: "2026-12-18 10:00:00",
    stage: "production",
    screen: "wide",
    w: 1440,
    h: 900,
    hidden: false,
  },
  {
    id: 2,
    name: "Gone",
    ms: 26_000,
    at: "2026-12-18 10:06:00",
    stage: "production",
    screen: "narrow",
    w: 390,
    h: 844,
    hidden: true,
  },
]

async function serveRooms(page: Page): Promise<void> {
  await page.goto("/")
  const href = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => {
    for (const link of links) {
      const value = link.getAttribute("href")
      if (value?.startsWith("/_astro/") && value.endsWith(".css")) return value
    }
    return null
  })
  await page.route(/\/_\/(feedback|game)\//, (route: Route) => {
    if (route.request().resourceType() !== "document") return route.continue()
    const path = new URL(route.request().url()).pathname
    const room = path.includes("/invites/")
      ? "invites"
      : path.includes("/board/")
        ? "board"
        : "notes"
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: renderPage(report, {
        room,
        stylesheet: href as string,
        config: fixtureConfig,
        invites,
        board: boardEntries,
      }),
    })
  })
}

const ROOMS = [
  { path: "/_/feedback/", title: "Notes" },
  { path: "/_/feedback/invites/", title: "Invitations" },
  { path: "/_/game/board/", title: "Board" },
] as const

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test.describe(`the panel's rooms in the frame at ${viewport.width}`, () => {
    test.use({ viewport })
    for (const room of ROOMS) {
      test(`${room.title}: the body starts at the head's edge, one h1, no fold or heading repeating it`, async ({
        page,
      }) => {
        await serveRooms(page)
        await page.goto(room.path)
        const edges = await page.evaluate(() => {
          const head = document.querySelector(".pf-head") as HTMLElement
          const fr = document.querySelector(".pf-main > .fr") as HTMLElement
          const first = fr.firstElementChild as HTMLElement
          return {
            head: head.getBoundingClientRect().left,
            body: first.getBoundingClientRect().left,
            scroll: document.documentElement.scrollWidth,
            inner: window.innerWidth,
          }
        })
        expect(edges.body, "the body's first block starts at the head's left edge").toBeCloseTo(
          edges.head,
          0
        )
        expect(edges.scroll, "no horizontal overflow").toBeLessThanOrEqual(edges.inner)
        await expect(page.locator("h1")).toHaveCount(1)
        await expect(page.locator("h1")).toHaveText(room.title)
        const repeats = await page.locator("main :is(h2, h3, summary)").evaluateAll(
          (nodes, title) =>
            nodes.filter((n) => {
              const text = (n.textContent ?? "").replace(/\s+/g, " ").trim().toLowerCase()
              return new RegExp(`^${title}( \\d+)?$`).test(text) || text.includes("game's board")
            }).length,
          room.title.toLowerCase()
        )
        expect(repeats, "no heading repeats the room's title").toBe(0)
        if (room.title !== "Notes") {
          await expect(page.locator(".pf-main > .fr > section > details")).toHaveCount(0)
          await expect(page.locator(".pf-main details")).toHaveCount(0)
        }
      })
    }
  })
}
