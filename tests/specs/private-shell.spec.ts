import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Browser, type Page, type Route } from "@playwright/test"
import { ROOMS } from "../../apps/site/src/lib/private-rooms.ts"
import { renderFrame } from "../../apps/site/src/worker/private-frame.ts"
import { renderOverview } from "../../apps/site/src/worker/private-overview.ts"
import { renderPlaceholder } from "../../apps/site/src/worker/private-placeholder.ts"

// The frame of the private part (/_/, #496): navigation and accessibility. The Worker is not in
// the static preview, so the pages are drawn by the same renderers the Worker calls and served
// to the document request, as the panel's specs do. The built strm-ui CSS comes from the preview.

const counts = { notesNew: 3, invitesOpen: 2, boardWeek: 5 }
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
  const overview = room.id === "overview" ? renderOverview({ counts, noteTimes: null }) : null
  return renderFrame({
    url: new URL(path, "http://localhost"),
    room,
    title: room.title,
    body: overview ? overview.body : renderPlaceholder(room),
    stylesheet,
    counts,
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
          await page.addInitScript((value) => localStorage.setItem("fr-theme", value), theme)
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

      let nav = await visibleNav(page)
      await nav.getByRole("switch", { name: "Show planned" }).click()
      await expect(page.locator("html")).toHaveAttribute("data-show-planned", "")
      await expect(planned.first()).toBeVisible()

      await page.reload()
      await expect(page.locator("html")).toHaveAttribute("data-show-planned", "")
      await expect(planned.first()).toBeVisible()

      nav = await visibleNav(page)
      await expect(nav.getByRole("switch", { name: "Show planned" })).toBeChecked()
      await nav.getByRole("switch", { name: "Show planned" }).click()
      await expect(page.locator("html")).not.toHaveAttribute("data-show-planned")
      await expect(planned).toHaveCount(0)
    })

    test("the theme control switches data-theme and keeps it", async ({ page }) => {
      await open(page, "/_/")
      const html = page.locator("html")
      const nav = await visibleNav(page)
      await nav.locator("[data-pf-theme]").click()
      await expect(html).toHaveAttribute("data-theme", "dark")
      await page.reload()
      await expect(html).toHaveAttribute("data-theme", "dark")
      const again = await visibleNav(page)
      await again.locator("[data-pf-theme]").click()
      await expect(html).toHaveAttribute("data-theme", "light")
      await page.reload()
      await expect(html).toHaveAttribute("data-theme", "light")
    })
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
