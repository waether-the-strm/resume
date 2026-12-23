import AxeBuilder from "@axe-core/playwright"
import { createRequire } from "node:module"
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { expect, test, type Browser, type Page, type Route } from "@playwright/test"
import { ROOMS } from "../../apps/site/src/lib/private-rooms.ts"
import { renderFrame } from "../../apps/site/src/worker/private-frame.ts"
import { renderOverview } from "../../apps/site/src/worker/private-overview.ts"
import {
  PLACEHOLDER_STYLE,
  placeholderMeta,
  renderPlaceholder,
} from "../../apps/site/src/worker/private-placeholder.ts"

// The frame of the private part (/_/, #496): navigation and accessibility. The Worker is not in
// the static preview, so the pages are drawn by the same renderers the Worker calls and served
// to the document request, as the panel's specs do. The built strm-ui CSS comes from the preview.

const counts = { notesWeek: 3, invitesOpen: 2, boardWeek: 5 }
// The rail's badges (#545): 3, 2 and 5 entries from the last minutes, none seen in a new browser.
const ago = (n: number): [string, string] => [
  new Date(Date.now() - n * 60_000).toISOString(),
  `row:${n}`,
]
const fresh = {
  at: new Date().toISOString(),
  times: {
    notes: [1, 2, 3].map(ago),
    invitations: [4, 5].map(ago),
    board: [6, 7, 8, 9, 10].map(ago),
  },
}
const rooms = [
  { path: "/_/", id: "overview", title: "Overview" },
  { path: "/_/docs/", id: "docs", title: "Docs" },
] as const
const viewports = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844 },
] as const
const themes = ["light", "dark"] as const

async function stylesheetOf(page: Page): Promise<string> {
  await page.goto("/")
  const href = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => {
    for (const link of links) {
      const v = link.getAttribute("href")
      if (v?.startsWith("/_astro/") && v.endsWith(".css")) return v
    }
    return null
  })
  expect(href, "the built strm-ui stylesheet").toBeTruthy()
  return href as string
}

function pageFor(path: string, stylesheet: string): string {
  const room = ROOMS.find((r) => r.path === path)
  if (!room) throw new Error(`no room at ${path}`)
  const overview = room.id === "overview" ? renderOverview({ counts, visitsWeek: undefined }) : null
  return renderFrame({
    url: new URL(path, "http://localhost"),
    room,
    title: room.title,
    body: overview ? overview.body : renderPlaceholder(room),
    ...(overview ? {} : { meta: placeholderMeta(room), style: PLACEHOLDER_STYLE }),
    stylesheet,
    fresh,
    signOut: true,
  })
}

/** Answers the page documents under /_/ with the frame; everything else goes on to the preview. */
async function serve(page: Page, stylesheet: string): Promise<void> {
  await page.route("**/_/**", (route: Route) => {
    const url = new URL(route.request().url())
    const known = rooms.some((r) => r.path === url.pathname)
    if (route.request().resourceType() !== "document" || !known) return route.continue()
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: pageFor(url.pathname, stylesheet),
    })
  })
}

async function open(page: Page, path: string): Promise<void> {
  await serve(page, await stylesheetOf(page))
  await page.goto(path)
  await expect(page.locator("html.js")).toBeAttached()
}

/** The nav a reader can use now: the rail on a desktop, the sheet on a phone (opened first). */
async function visibleNav(page: Page) {
  const menu = page.locator("[data-pf-menu]")
  if (await menu.isVisible()) {
    await menu.click()
    await expect(page.locator("#pf-sheet")).toBeVisible()
    return page.locator("#pf-sheet")
  }
  return page.locator("#pf-rail")
}

/** The island's settings in `nav`, opened: its two switches are inside. */
async function settingsOf(nav: ReturnType<Page["locator"]>) {
  const button = nav.locator("[data-pf-settings]")
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click()
  await expect(button).toHaveAttribute("aria-expanded", "true")
  return nav.locator(".pf-settings")
}

function describe(violations: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"]) {
  return violations
    .map(
      (v) =>
        `${v.id} (${v.impact}) ${v.help}\n${v.nodes.map((n) => `  ${n.target.join(" ")}`).join("\n")}`
    )
    .join("\n")
}

for (const viewport of viewports) {
  test.describe(`${viewport.name} ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })
    const phone = viewport.name === "phone"

    for (const room of rooms) {
      for (const theme of themes) {
        test(`axe: ${room.path} ${theme}`, async ({ page }) => {
          await page.addInitScript((value) => localStorage.setItem("strm-theme", value), theme)
          await open(page, room.path)
          await expect(page.locator("html")).toHaveAttribute("data-theme", theme)
          const results = await new AxeBuilder({ page }).analyze()
          expect(results.passes.length, "axe ran").toBeGreaterThan(0)
          expect(results.violations, describe(results.violations)).toEqual([])
          if (phone) {
            await visibleNav(page)
            const open = await new AxeBuilder({ page }).analyze()
            expect(open.violations, describe(open.violations)).toEqual([])
          }
        })
      }

      test(`skip link, current page, breadcrumb: ${room.path}`, async ({ page }) => {
        await open(page, room.path)
        await page.keyboard.press("Tab")
        const skip = page.locator(".pf-skip")
        await expect(skip).toBeFocused()
        await page.keyboard.press("Enter")
        await expect(page.locator("main#main")).toBeFocused()
        // A target, not a control: no ring round the whole view (Jan, 22 Dec); the next link has one.
        const ring = (selector: string) =>
          page.locator(selector).evaluate((el) => getComputedStyle(el).outlineStyle)
        expect(await ring("main#main")).toBe("none")
        await page.keyboard.press("Tab")
        expect(
          await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)
        ).toBe("solid")

        const crumbs = page.getByRole("navigation", { name: "Breadcrumb" })
        await expect(crumbs).toBeVisible()
        await expect(crumbs.locator("[aria-current=page]")).toHaveText(room.title)

        const nav = await visibleNav(page)
        const current = nav.locator('nav.ui-nav [aria-current="page"]')
        await expect(current).toHaveCount(1)
        await expect(current).toContainText(room.title)
      })
    }

    if (phone) {
      test("the Menu opens a dialog; Escape closes it and returns focus; a link navigates", async ({
        page,
      }) => {
        await open(page, "/_/")
        const menu = page.locator("[data-pf-menu]")
        await expect(page.locator("#pf-rail")).toBeHidden()
        await menu.focus()
        await page.keyboard.press("Enter")
        const sheet = page.getByRole("dialog", { name: "Menu" })
        await expect(sheet).toBeVisible()
        await expect(sheet.getByRole("navigation", { name: "Private" })).toBeVisible()
        await page.keyboard.press("Escape")
        await expect(sheet).toBeHidden()
        await expect(menu).toBeFocused()
        await expect(menu).toHaveAttribute("aria-expanded", "false")

        await menu.click()
        await sheet.getByRole("link", { name: /^Docs/ }).click()
        await expect(page).toHaveURL(/\/_\/docs\/$/)
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Docs")
      })
    } else {
      test("the rail is visible and the Menu button is not", async ({ page }) => {
        await open(page, "/_/")
        await expect(page.locator("#pf-rail")).toBeVisible()
        await expect(page.getByRole("navigation", { name: "Private" })).toBeVisible()
        await expect(page.locator("[data-pf-menu]")).toBeHidden()
      })
    }

    test("Show planned: off, on, kept across a reload, off again", async ({ page }) => {
      await open(page, "/_/")
      const planned = page.locator(".is-planned").filter({ visible: true })
      await expect(planned).toHaveCount(0)

      let nav = await settingsOf(await visibleNav(page))
      await nav.getByRole("switch", { name: "Show planned" }).click()
      await expect(page.locator("html")).toHaveAttribute("data-show-planned", "")
      await expect(planned.first()).toBeVisible()

      await page.reload()
      await expect(page.locator("html")).toHaveAttribute("data-show-planned", "")
      await expect(planned.first()).toBeVisible()

      nav = await settingsOf(await visibleNav(page))
      await expect(nav.getByRole("switch", { name: "Show planned" })).toBeChecked()
      await nav.getByRole("switch", { name: "Show planned" }).click()
      await expect(page.locator("html")).not.toHaveAttribute("data-show-planned")
      await expect(planned).toHaveCount(0)
    })

    test("the island stays at the bottom while the nav scrolls under it", async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: 560 })
      await page.addInitScript(() => localStorage.setItem("strm-private-planned", "on"))
      await open(page, "/_/")
      const nav = await visibleNav(page)
      const scroller = phone ? nav.locator(".pf-sheet__body") : nav
      const island = nav.locator(".pf-controls")
      const bottom = async () => {
        const b = await island.boundingBox()
        return (b?.y ?? 0) + (b?.height ?? 0)
      }
      // With every room shown the nav is taller than the window, and the island is in view.
      expect(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
      const before = await bottom()
      expect(before).toBeLessThanOrEqual(560)
      await scroller.evaluate((el) => el.scrollTo(0, el.scrollHeight / 2))
      expect(Math.abs((await bottom()) - before)).toBeLessThan(1)
      // Nothing of the nav shows below the island: the foot is the paper to the window's end.
      const foot = await nav.locator(".pf-foot").boundingBox()
      expect(Math.abs((foot?.y ?? 0) + (foot?.height ?? 0) - 560)).toBeLessThan(1)
    })

    test("a link reached by Tab is never under the island", async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: 560 })
      await page.addInitScript(() => localStorage.setItem("strm-private-planned", "on"))
      await open(page, "/_/")
      const nav = await visibleNav(page)
      await nav.locator("nav.ui-nav a").first().focus()
      for (let i = 0; i < 40; i++) {
        const at = await page.evaluate(() => {
          const el = document.activeElement
          const foot = el?.closest(".pf-rail, .pf-sheet")?.querySelector(".pf-foot")
          if (!el || !foot || el.closest(".pf-foot")) return null
          return {
            bottom: el.getBoundingClientRect().bottom,
            top: foot.getBoundingClientRect().top,
          }
        })
        if (!at) break
        expect(at.bottom, "a focused link ends above the island").toBeLessThanOrEqual(at.top + 1)
        await page.keyboard.press("Tab")
      }
      await expect(nav.locator("[data-pf-settings]")).toBeFocused()
    })

    test("Settings opens in the island; Escape closes it and returns focus", async ({ page }) => {
      await open(page, "/_/")
      const nav = await visibleNav(page)
      const button = nav.locator("[data-pf-settings]")
      await expect(nav.getByRole("switch", { name: "Dark theme" })).toBeHidden()
      await settingsOf(nav)
      const theme = nav.getByRole("switch", { name: "Dark theme" })
      await expect(theme).toBeVisible()
      await theme.focus()
      await page.keyboard.press("Escape")
      await expect(button).toHaveAttribute("aria-expanded", "false")
      await expect(button).toBeFocused()
      if (phone) await expect(page.locator("#pf-sheet")).toBeVisible()
    })

    test("the theme control switches data-theme and keeps it", async ({ page }) => {
      await open(page, "/_/")
      const html = page.locator("html")
      const nav = await settingsOf(await visibleNav(page))
      await nav.getByRole("switch", { name: "Dark theme" }).click()
      await expect(html).toHaveAttribute("data-theme", "dark")
      await page.reload()
      await expect(html).toHaveAttribute("data-theme", "dark")
      const again = await settingsOf(await visibleNav(page))
      await expect(again.getByRole("switch", { name: "Dark theme" })).toBeChecked()
      await again.getByRole("switch", { name: "Dark theme" }).click()
      await expect(html).toHaveAttribute("data-theme", "light")
      await page.reload()
      await expect(html).toHaveAttribute("data-theme", "light")
      expect(await page.evaluate(() => localStorage.getItem("strm-theme"))).toBe("light")
    })

    test("a theme kept under the old key is carried over to the shared one once", async ({
      page,
    }) => {
      await page.addInitScript(() => {
        if (!sessionStorage.getItem("seeded")) {
          sessionStorage.setItem("seeded", "1")
          localStorage.setItem("fr-theme", "dark")
        }
      })
      await open(page, "/_/")
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
      const stored = await page.evaluate(() => [
        localStorage.getItem("strm-theme"),
        localStorage.getItem("fr-theme"),
      ])
      expect(stored).toEqual(["dark", null])
    })

    test("a built page's frame control follows a theme set by the page itself", async ({
      page,
    }) => {
      await page.goto("/lab/")
      await expect(page.locator("html.js")).toBeAttached()
      const nav = await settingsOf(await visibleNav(page))
      const control = nav.getByRole("switch", { name: "Dark theme" })
      await page.evaluate(() => document.documentElement.setAttribute("data-theme", "dark"))
      await expect(control).toBeChecked()
      await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"))
      await expect(control).not.toBeChecked()
    })

    // Point 3 of the room's contract (series 4): every room's head and body in the same place.
    for (const room of rooms) {
      test(`the head and the body share one place and one left edge: ${room.path}`, async ({
        page,
      }) => {
        await open(page, room.path)
        const box = async (selector: string) => {
          const b = await page.locator(selector).first().boundingBox()
          expect(b, selector).not.toBeNull()
          return b as { x: number; y: number; width: number; height: number }
        }
        const crumbs = await box(".pf-crumbs")
        const head = await box(".pf-head")
        const first = await box(".pf-head + *")
        expect(first.x).toBe(head.x)
        expect(crumbs.x).toBe(head.x)
        if (phone) {
          expect((await box(".pf-bar")).height).toBe(69)
          expect(head.x).toBe(16)
          expect(crumbs.y).toBe(101)
        } else {
          expect(head.x).toBe(280)
          expect(crumbs.y).toBe(48)
        }
        expect(Math.abs((await box("h1.pf-title")).y - (phone ? 132 : 79))).toBeLessThan(1)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        )
        expect(overflow, "no horizontal overflow").toBe(false)
      })
    }

    test("a tile reads its room, its number, then its line", async ({ page }) => {
      await open(page, "/_/")
      await expect(
        page.getByRole("link", { name: "Notes 3 notes in the last 7 days" })
      ).toBeVisible()
      const usage = page.locator(".pf-tiles a.ui-stat", { hasText: "Usage" })
      await expect(usage).toHaveAccessibleName(/^Usage\b.*–.*visits this week$/)
    })

    test("the bar is one height on a short built page too", async ({ page }) => {
      await page.goto("/lab/")
      const bar = page.locator(".pf-bar")
      if (phone) expect((await bar.boundingBox())?.height).toBe(69)
      else await expect(bar).toBeHidden()
    })

    if (!phone) {
      test("the rail's foot is not cut at the fold, with Sign out drawn", async ({ page }) => {
        await open(page, "/_/")
        const buttons = page.locator("#pf-rail .pf-controls__btn")
        await expect(buttons.first()).toContainText("strm.dev")
        await expect(buttons.last()).toContainText("Sign out")
        const b = await buttons.last().boundingBox()
        expect((b?.y ?? 0) + (b?.height ?? 0)).toBeLessThanOrEqual(viewport.height)
      })
    }
  })
}

test.describe("without JavaScript", () => {
  async function noScript(browser: Browser, width: number, height: number) {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width, height },
    })
    const page = await context.newPage()
    // The stylesheet's name is read with scripting off too: it is in the home page's markup.
    const home = await page.goto("/")
    const stylesheet = /href="(\/_astro\/[^"]+\.css)"/.exec((await home?.text()) ?? "")?.[1]
    expect(stylesheet, "the built strm-ui stylesheet").toBeTruthy()
    await serve(page, stylesheet as string)
    await page.goto("/_/")
    return { context, page }
  }

  for (const [name, width, height] of [
    ["desktop", 1280, 800],
    ["phone", 390, 844],
  ] as const) {
    test(`the nav links are reachable and planned stays hidden (${name})`, async ({ browser }) => {
      const { context, page } = await noScript(browser, width, height)
      const nav = page.getByRole("navigation", { name: "Private" })
      await expect(nav).toBeVisible()
      await expect(nav.getByRole("link", { name: /^Notes/ })).toBeVisible()
      await expect(nav.getByRole("link", { name: /^Usage/ })).toBeVisible()
      await expect(nav.getByRole("link", { name: /^Docs/ })).toBeVisible()
      await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
      await expect(page.locator(".is-planned").filter({ visible: true })).toHaveCount(0)
      // Controls that need a script are not drawn.
      await expect(page.locator("[data-pf-planned]")).toBeHidden()
      await expect(page.locator("[data-pf-theme]")).toBeHidden()
      await nav.getByRole("link", { name: /^Docs/ }).click()
      await expect(page).toHaveURL(/\/_\/docs\/$/)
      await context.close()
    })
  }
})

// The specs above draw the frame with this file's own TypeScript loader. The Worker draws it from
// Wrangler's bundle, built by esbuild with `keepNames`, which wraps each nested function in
// `__name(fn, "name")`; a function inlined in the page by its source text carries that call with
// it. So the frame is drawn here from the same kind of bundle (esbuild comes from Wrangler, the
// version the Worker is built with), and the page must run without one error.
test.describe("the frame from the Worker's bundle", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("the page runs without an error and the Menu opens", async ({ page }) => {
    const site = new URL("../../apps/site/", import.meta.url).pathname
    const wrangler = createRequire(join(site, "package.json")).resolve("wrangler/package.json")
    // Only the call used here; the tests do not depend on esbuild's types.
    const esbuild = createRequire(wrangler)("esbuild") as {
      build: (options: Record<string, unknown>) => Promise<unknown>
    }
    const out = join(mkdtempSync(join(tmpdir(), "frame-")), "frame.mjs")
    await esbuild.build({
      entryPoints: [join(site, "src/worker/private-frame.ts")],
      absWorkingDir: site,
      bundle: true,
      format: "esm",
      platform: "neutral",
      keepNames: true,
      outfile: out,
      logLevel: "silent",
    })
    const bundled = (await import(pathToFileURL(out).href)) as {
      renderFrame: typeof renderFrame
    }
    const stylesheet = await stylesheetOf(page)
    const room = ROOMS.find((r) => r.path === "/_/docs/")
    if (!room) throw new Error("no room at /_/docs/")
    const html = bundled.renderFrame({
      url: new URL(room.path, "http://localhost"),
      room,
      title: room.title,
      body: renderPlaceholder(room),
      meta: placeholderMeta(room),
      style: PLACEHOLDER_STYLE,
      stylesheet,
      fresh,
      signOut: true,
    })
    expect(html, "the bundle carries the helper, as the Worker's does").toContain("__name(")

    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.route("**/_/docs/", (route) =>
      route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
    )
    await page.goto(room.path)
    await expect(page.locator("html.js")).toBeAttached()
    await page.locator("[data-pf-menu]").click()
    await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible()
    expect(errors).toEqual([])
  })
})
