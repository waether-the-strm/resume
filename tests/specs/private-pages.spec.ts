import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page, type Route } from "@playwright/test"
import { ROOMS } from "../../apps/site/src/lib/private-rooms.ts"
import { renderFrame } from "../../apps/site/src/worker/private-frame.ts"
import { renderOverview } from "../../apps/site/src/worker/private-overview.ts"

// The built rooms of the private part (#496): the lab and the Design system are Astro pages in
// the same frame as the Worker's rooms. Their head, column and rail must sit where the Worker's
// do and look the same, so each is measured against the Overview drawn by `renderFrame` (served
// to the document request, as private-shell.spec.ts does) rather than against fixed numbers.
// The preview is not production, so the built pages are at /lab/ and /ui/ (lib/stage.ts).

const viewports = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844 },
] as const

const pages = [
  { path: "/lab/", title: "Lab", rail: "Lab", tab: null },
  { path: "/ui/", title: "Overview", rail: "Design system", tab: "Overview" },
  { path: "/ui/tokens/", title: "Tokens", rail: "Design system", tab: "Tokens" },
  { path: "/ui/controls/", title: "Controls", rail: "Design system", tab: "Controls" },
  { path: "/ui/surfaces/", title: "Surfaces", rail: "Design system", tab: "Surfaces" },
  { path: "/ui/navigation/", title: "Navigation", rail: "Design system", tab: "Navigation" },
  { path: "/ui/motion/", title: "Motion", rail: "Design system", tab: "Motion" },
] as const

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

/** The Overview, drawn by the Worker's frame, at /_/. */
async function openOverview(page: Page): Promise<void> {
  const stylesheet = await stylesheetOf(page)
  const room = ROOMS.find((r) => r.id === "overview")
  if (!room) throw new Error("no Overview")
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
  const body = renderFrame({
    url: new URL("/_/", "http://localhost"),
    room,
    title: room.title,
    body: renderOverview({ counts, visitsWeek: undefined }).body,
    stylesheet,
    fresh,
  })
  await page.route("**/_/", (route: Route) =>
    route.request().resourceType() === "document"
      ? route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body })
      : route.continue()
  )
  await page.goto("/_/")
  await expect(page.locator("html.js")).toBeAttached()
}

const TYPE = ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "color"]
const BOX = [
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "marginTop",
  "marginBottom",
]

/** Where the head and the column are, and how the head and the rail look. */
async function measure(page: Page) {
  return page.evaluate(
    ({ type, box }) => {
      const rect = (selector: string) => {
        const r = document.querySelector(selector)?.getBoundingClientRect()
        return r ? { x: r.left, y: r.top, h: r.height } : null
      }
      const style = (selector: string, keys: string[]) => {
        const el = document.querySelector(selector)
        if (!el) return null
        const s = getComputedStyle(el)
        return Object.fromEntries(
          keys.map((k) => [
            k,
            s.getPropertyValue(k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)),
          ])
        )
      }
      return {
        crumbs: rect(".pf-head .pf-crumbs"),
        title: rect(".pf-head .pf-title"),
        bar: rect(".pf-bar"),
        main: style(".pf-main", ["paddingLeft", "paddingRight", "paddingTop"]),
        styles: {
          title: style(".pf-head .pf-title", [...type, ...box]),
          crumbs: style(".pf-head .pf-crumbs ol", [...type, ...box]),
          crumbLink: style(".pf-head .pf-crumbs a", [...type, "textDecorationLine"]),
          navItem: style("#pf-rail .ui-nav__item:not([aria-current])", [
            ...type,
            ...box,
            "minHeight",
          ]),
          navLabel: style("#pf-rail .ui-nav__item:not([aria-current]) .ui-nav__label", type),
          brand: style("#pf-rail .pf-brand a", type),
          body: style("body", type),
        },
      }
    },
    { type: TYPE, box: BOX }
  )
}

function describe(violations: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"]) {
  return violations
    .map(
      (v) =>
        `${v.id} (${v.impact}) ${v.help}\n${v.nodes.map((n) => `  ${n.target.join(" ")}`).join("\n")}`
    )
    .join("\n")
}

async function noOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow, "horizontal overflow").toBeLessThanOrEqual(0)
}

for (const viewport of viewports) {
  test.describe(`${viewport.name} ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })
    const phone = viewport.name === "phone"

    for (const built of pages) {
      test(`${built.path}: the head and the column of the Worker's rooms`, async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem("strm-theme", "light"))
        await openOverview(page)
        const reference = await measure(page)
        await page.goto(built.path)
        await expect(page.locator("html.js")).toBeAttached()
        const here = await measure(page)

        // The contract's reference numbers, checked on the Overview itself.
        if (phone) {
          expect(Math.round(reference.bar?.h ?? 0)).toBe(69)
          expect(reference.main?.paddingLeft).toBe("16px")
        } else {
          expect(Math.round(reference.crumbs?.y ?? 0)).toBe(48)
          expect(Math.round(reference.crumbs?.x ?? 0)).toBe(280)
        }

        for (const key of ["crumbs", "title"] as const) {
          expect(here[key], `${key} is drawn`).not.toBeNull()
          expect(
            Math.abs((here[key]?.x ?? 0) - (reference[key]?.x ?? 0)),
            `${key} x`
          ).toBeLessThanOrEqual(1)
          expect(
            Math.abs((here[key]?.y ?? 0) - (reference[key]?.y ?? 0)),
            `${key} y`
          ).toBeLessThanOrEqual(1)
        }
        expect(here.main).toEqual(reference.main)
        if (phone)
          expect(Math.abs((here.bar?.h ?? 0) - (reference.bar?.h ?? 0))).toBeLessThanOrEqual(1)
        expect(here.styles.title, "the title looks the same").toEqual(reference.styles.title)
        expect(here.styles.crumbs, "the crumbs look the same").toEqual(reference.styles.crumbs)
        expect(here.styles.crumbLink, "a crumb's link looks the same").toEqual(
          reference.styles.crumbLink
        )
        expect(here.styles.body, "the body's type is the same").toEqual(reference.styles.body)
        if (!phone) {
          expect(here.styles.navItem, "a rail item looks the same").toEqual(
            reference.styles.navItem
          )
          expect(here.styles.navLabel, "a rail label looks the same").toEqual(
            reference.styles.navLabel
          )
          expect(here.styles.brand, "the rail's brand looks the same").toEqual(
            reference.styles.brand
          )
        }
      })

      test(`${built.path}: one h1, one main, one left edge, the current rail item and tab`, async ({
        page,
      }) => {
        await page.goto(built.path)
        await expect(page.locator("html.js")).toBeAttached()
        // One h1: the head's. The Primitives page shows the home page's message as a primitive,
        // with the h1 that message has on the home page; that demo is the one exception.
        const h1 = page.locator("h1:not(.message h1)")
        await expect(h1).toHaveCount(1)
        await expect(h1).toHaveText(built.title)
        await expect(page.locator("main")).toHaveCount(1)
        await expect(page.locator("main h1.pf-title")).toHaveCount(1)

        const edges = await page.evaluate(() => {
          const head = document.querySelector(".pf-head")?.getBoundingClientRect().left
          const first = document.querySelector(".pf-head + *")?.getBoundingClientRect().left
          return { head, first }
        })
        expect(edges.first, "the body's first block").toBeDefined()
        expect(Math.abs((edges.head ?? 0) - (edges.first ?? -9))).toBeLessThanOrEqual(1)
        await noOverflow(page)

        const crumbs = page.getByRole("navigation", { name: "Breadcrumb" })
        await expect(crumbs.locator("[aria-current=page]")).toHaveText(built.title)

        const rail = page.locator("#pf-rail nav.ui-nav [aria-current='page']")
        await expect(rail).toHaveCount(1)
        await expect(rail).toContainText(built.rail)

        if (built.tab) {
          const tabs = page.getByRole("navigation", { name: "Design system pages" })
          await expect(tabs.getByRole("link")).toHaveText([
            "Overview",
            "Tokens",
            "Controls",
            "Surfaces",
            "Navigation",
            "Motion",
          ])
          await expect(tabs.locator("[aria-current='page']")).toHaveText(built.tab)
          await expect(crumbs.getByRole("link", { name: "Design system" })).toHaveAttribute(
            "href",
            "/ui/"
          )
        } else {
          await expect(page.locator(".pf-tabs")).toHaveCount(0)
        }
      })

      test(`${built.path}: axe`, async ({ page }) => {
        await page.goto(built.path)
        await expect(page.locator("html.js")).toBeAttached()
        const results = await new AxeBuilder({ page }).analyze()
        expect(results.passes.length, "axe ran").toBeGreaterThan(0)
        expect(results.violations, describe(results.violations)).toEqual([])
      })
    }

    test("/lab/: the experiments are the room's list, each a link with its line", async ({
      page,
    }) => {
      await page.goto("/lab/")
      const list = page.locator(".pf-main .pf-rooms")
      await expect(list.getByRole("link", { name: "The pill that splits" })).toHaveAttribute(
        "href",
        "/lab/split-pill/"
      )
      await expect(page.locator(".pf-main > .pf-lead")).toHaveCount(1)
    })

    test("/lab/split-pill/: the bar, the way back to the Lab, no overflow", async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("strm-theme", "light"))
      await openOverview(page)
      const reference = await measure(page)
      await page.goto("/lab/split-pill/")
      await expect(page.locator("html.js")).toBeAttached()
      const bar = page.locator(".pf-bar")
      await expect(bar).toBeVisible()
      await expect(bar).toContainText("Lab / The pill that splits")
      await expect(bar.getByRole("link", { name: "Lab" })).toHaveAttribute("href", "/lab/")
      await expect(page.locator("#pf-rail")).toBeHidden()
      const here = await measure(page)
      if (phone)
        expect(Math.abs((here.bar?.h ?? 0) - (reference.bar?.h ?? 0))).toBeLessThanOrEqual(1)
      // The bench's sticky stage sits right under the bar, before and after a scroll: nothing of
      // it hides under the bar.
      const gap = () =>
        page.evaluate(() => {
          const barBottom = document.querySelector(".pf-bar")?.getBoundingClientRect().bottom ?? 0
          const stage = document.querySelector(".lab__stage")
          return stage ? Math.abs(stage.getBoundingClientRect().top - barBottom) : null
        })
      expect(await gap()).toBeLessThanOrEqual(1)
      await page.mouse.wheel(0, 600)
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
      expect(await gap()).toBeLessThanOrEqual(1)
      await noOverflow(page)
    })

    test("the rail's theme control and /ui's THEME switch agree", async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("strm-theme", "light"))
      await page.goto("/ui/")
      await expect(page.locator("html.js")).toBeAttached()
      const html = page.locator("html")
      const control = page.locator("[data-pf-theme]").first()
      const dark = page.locator("[data-switch='theme'] button[data-value='dark']")
      await dark.click()
      await expect(html).toHaveAttribute("data-theme", "dark")
      await expect(control).toBeChecked()
      if (!phone) {
        await page.locator("#pf-rail [data-pf-settings]").click()
        await page.locator("#pf-rail").getByRole("switch", { name: "Dark theme" }).click()
        await expect(html).toHaveAttribute("data-theme", "light")
        await expect(
          page.locator("[data-switch='theme'] button[data-value='light']")
        ).toHaveAttribute("aria-pressed", "true")
      }
    })
  })
}
