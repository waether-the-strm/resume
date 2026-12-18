import { expect, test, type Page, type Route } from "@playwright/test"
import { buildReport } from "../../apps/site/src/worker/feedback-data.ts"
import { fixtureConfig, fixtureRows } from "../../apps/site/src/worker/feedback-fixture.ts"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import type { InviteView } from "../../apps/site/src/worker/feedback.ts"

// The panel's shared codes (#358): danger in two volumes, the theme switch, and the contrast of
// the colour block. The Worker page is served from the fixture on the preview origin.

const report = buildReport(fixtureRows(), new Date("2026-12-14T09:00:00Z"), fixtureConfig)
const invites: InviteView[] = [
  {
    key: "BBBBBB",
    name: "Omar Opened",
    variant: "c",
    note: "",
    createdAt: "2026-12-15 09:00:00",
    firstSeenAt: "2026-12-15 10:00:00",
    lastSeenAt: "2026-12-15 12:30:00",
    revokedAt: null,
    status: "opened",
    feedbackAt: null,
  },
]

async function href(page: Page): Promise<string> {
  await page.goto("/")
  const value = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => {
    for (const link of links) {
      const v = link.getAttribute("href")
      if (v?.startsWith("/_astro/") && v.endsWith(".css")) return v
    }
    return null
  })
  expect(value, "the built strm-ui stylesheet").toBeTruthy()
  return value as string
}

async function serve(page: Page): Promise<void> {
  const stylesheet = await href(page)
  await page.route("**/_feedback-review**", (route: Route) => {
    if (route.request().resourceType() !== "document") return route.continue()
    return route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: renderPage(report, { stylesheet, config: fixtureConfig, invites }),
    })
  })
  await page.goto("/_feedback-review")
}

const colors = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((node) => {
      const s = getComputedStyle(node)
      return { color: s.color, background: s.backgroundColor, border: s.borderTopColor }
    })

/** `rgb(…)` or `rgba(…)` or `color(srgb …)` as 0..1 channels and alpha. */
function parse(value: string): { rgb: number[]; a: number } {
  const srgb = value.match(/^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)/)
  if (srgb) return { rgb: [1, 2, 3].map((i) => Number(srgb[i])), a: srgb[4] ? Number(srgb[4]) : 1 }
  const m = value.match(/rgba?\(([^)]+)\)/)
  if (!m) throw new Error(`cannot read ${value}`)
  const p = (m[1] as string)
    .split(/[ ,/]+/)
    .filter(Boolean)
    .map(Number)
  return { rgb: [0, 1, 2].map((i) => (p[i] as number) / 255), a: p[3] ?? 1 }
}
/** The alpha of any computed colour: the trailing `/ a`, or 1. */
const alpha = (value: string): number => Number(value.match(/\/ ([\d.]+)\)$/)?.[1] ?? 1)
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const lum = (rgb: number[]) =>
  0.2126 * lin(rgb[0] as number) + 0.7152 * lin(rgb[1] as number) + 0.0722 * lin(rgb[2] as number)
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(parse(a).rgb), lum(parse(b).rgb)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

test.describe("the panel's shared codes", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("a quiet danger button is calm at rest and takes the danger tone on hover", async ({
    page,
  }) => {
    await serve(page)
    await page.locator("#fr-invites > details > summary").click()
    const revoke = page.locator('.fr-inv-row[data-key="BBBBBB"] [data-revoke]')
    await expect(revoke).toHaveClass(/fr-danger-quiet/)
    const danger = await page.evaluate(() => {
      const probe = document.createElement("i")
      probe.style.color = "var(--fr-danger-text)"
      document.body.append(probe)
      const value = getComputedStyle(probe).color
      probe.remove()
      return value
    })
    const rest = await colors(page, "[data-revoke]")
    expect(rest.color).not.toBe(danger)
    await revoke.hover()
    await expect
      .poll(async () => (await colors(page, "[data-revoke]")).color, { timeout: 2000 })
      .toBe(danger)
    const hover = await colors(page, "[data-revoke]")
    expect(hover.background).not.toBe(rest.background)
    expect(alpha(hover.border)).toBeGreaterThan(0.4)
    expect(alpha(hover.border)).toBeLessThan(0.7)
  })

  test("the quiet danger look is at rest where there is no hover", async ({ browser }) => {
    const context = await browser.newContext({
      hasTouch: true,
      isMobile: true,
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    })
    const page = await context.newPage()
    await serve(page)
    await page.locator("#fr-invites > details > summary").tap()
    const danger = await page.evaluate(() => {
      const probe = document.createElement("i")
      probe.style.color = "var(--fr-danger-text)"
      document.body.append(probe)
      const value = getComputedStyle(probe).color
      probe.remove()
      return value
    })
    expect((await colors(page, "[data-revoke]")).color).toBe(danger)
    await context.close()
  })

  test("the confirming button is filled with danger at rest; focus opens on the safe one", async ({
    page,
  }) => {
    await serve(page)
    await page.locator("#fr-invites > details > summary").click()
    await page.locator('.fr-inv-row[data-key="BBBBBB"] [data-revoke]').click()
    const dialog = page.locator("dialog#confirm")
    await expect(dialog).toBeVisible()
    const ok = dialog.locator('button[value="delete"]')
    const fill = await colors(page, 'dialog#confirm button[value="delete"]')
    expect(parse(fill.background).rgb.map((c) => Math.round(c * 255))).toEqual([217, 4, 41])
    expect(parse(fill.color).rgb).toEqual([1, 1, 1])
    await expect(ok).not.toBeFocused()
    await expect(dialog.getByRole("button", { name: "Keep it" })).toBeFocused()
  })

  test("the theme switch sets data-theme, survives a reload, and is absent without JavaScript", async ({
    page,
    browser,
  }) => {
    await serve(page)
    const button = page.locator("#fr-theme")
    await expect(button).toBeVisible()
    expect((await button.boundingBox())?.width).toBeCloseTo(44, 0)
    await expect(button).toHaveAttribute("aria-label", "Switch to the dark theme")
    await button.click()
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
    await expect(button).toHaveAttribute("aria-label", "Switch to the light theme")
    expect(await page.evaluate(() => localStorage.getItem("fr-theme"))).toBe("dark")
    await page.reload()
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
    await page.locator("#fr-theme").click()
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light")

    const origin = new URL(page.url()).origin
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL: origin })
    const bare = await context.newPage()
    await bare.route("**/_feedback-review", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: renderPage(report, { config: fixtureConfig }),
      })
    )
    await bare.goto("/_feedback-review")
    await expect(bare.locator("#fr-theme")).toBeHidden()
    await context.close()
  })

  test("with the system in dark and nothing stored, the button shows the moon and offers the light theme", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      colorScheme: "dark",
      viewport: { width: 1280, height: 900 },
    })
    const page = await context.newPage()
    await serve(page)
    expect(await page.evaluate(() => localStorage.getItem("fr-theme"))).toBeNull()
    const button = page.locator("#fr-theme")
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
    await expect(button).toHaveAttribute("aria-label", "Switch to the light theme")
    await expect(button.locator(".fr-moon")).toBeVisible()
    await expect(button.locator(".fr-sun")).toBeHidden()
    await button.click()
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light")
    await expect(button).toHaveAttribute("aria-label", "Switch to the dark theme")
    await expect(button.locator(".fr-sun")).toBeVisible()
    await context.close()
  })

  test("every text pair of the colour block reaches 4.5:1 in both themes", async ({ page }) => {
    await serve(page)
    const pairs: [string, string, string][] = [
      ["warning text on its fill", "--fr-warn-on", "--fr-warn-fill"],
      ["warning text on a card", "--fr-warn-text", "--paper-raised"],
      ["danger text on its fill", "--fr-danger-on", "--fr-danger-fill"],
      ["danger text on a card", "--fr-danger-text", "--paper-raised"],
      ["this person on a card", "--fr-who", "--paper-raised"],
      ["success on a card", "--fr-ok", "--paper-raised"],
      ["the scale's strong end on a card", "--fr-scale", "--paper-raised"],
    ]
    const numbers: string[] = []
    for (const theme of ["light", "dark"]) {
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme)
      for (const [name, fg, bg] of pairs) {
        const [a, b] = await page.evaluate(
          ([x, y]) => {
            const read = (variable: string): string => {
              const probe = document.createElement("i")
              probe.style.color = `var(${variable})`
              document.body.append(probe)
              const value = getComputedStyle(probe).color
              probe.remove()
              return value
            }
            return [read(x as string), read(y as string)]
          },
          [fg, bg]
        )
        const value = ratio(a as string, b as string)
        numbers.push(`${theme} ${name}: ${value.toFixed(1)}`)
        expect(value, `${theme}: ${name}`).toBeGreaterThanOrEqual(4.5)
      }
    }
    test.info().annotations.push({ type: "contrast", description: numbers.join("; ") })
  })
})
