import { expect, test, type Page, type Route } from "@playwright/test"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import type { FeedbackReport, NoteContext } from "../../apps/site/src/worker/feedback-data.ts"

// The private review is a Worker page, so these specs serve its HTML on the preview
// origin and load the built strm-ui sheet from there. The check is the one the lead
// asked for: without JavaScript a note can be read, and one-by-one does not stack.

const context: NoteContext = {
  switches: [],
  secondsToNote: 12,
  furthest: { milestone: "words", depth: 40 },
  device: "desktop",
  viewport: { w: 1280, h: 800 },
  feedbackLang: "en",
  pageLang: "en",
  theme: "light",
  reducedMotion: false,
}

const report: FeedbackReport = {
  generatedAt: "2026-12-11T08:04:05.000Z",
  summary: {
    notes: 2,
    sessions: 2,
    favorites: { a: 1, "": 1 },
    averages: { visuals: 4, clarity: 4, tone: 4 },
  },
  silent: [],
  notes: [
    {
      sessionId: "session-ada",
      receivedAt: "2026-12-11T08:04:05.000Z",
      testerName: "Ada",
      signature: "",
      scores: { visuals: 4, clarity: 5, tone: 3 },
      favorite: "a",
      comment: "A tall note so a folded panel would move the next card.\n".repeat(6),
      copy: "b",
      context,
    },
    {
      sessionId: "session-cy",
      receivedAt: "2026-12-11T09:10:00.000Z",
      testerName: "Cy",
      signature: "",
      scores: { visuals: 3, clarity: 3, tone: 4 },
      favorite: "",
      comment: "A short note.",
      copy: "",
      context: { ...context, device: "phone", viewport: { w: 390, h: 844 } },
    },
  ],
}

function fulfill(html: string) {
  return async (route: Route) => {
    if (route.request().resourceType() !== "document") {
      await route.continue()
      return
    }
    await route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: html,
    })
  }
}

async function stylesheet(page: Page): Promise<string> {
  await page.goto("/")
  const href = await page.locator('link[rel="stylesheet"]').evaluateAll((links) => {
    for (const link of links) {
      const value = link.getAttribute("href")
      if (value?.startsWith("/_astro/") && value.endsWith(".css")) return value
    }
    return null
  })
  expect(href, "the built strm-ui stylesheet").toBeTruthy()
  return href ?? ""
}

interface Shot {
  scrollY: number
  notesTop: number
  currentTop: number
  currentPanel: number
  otherTop: number
  otherPanel: number
  otherPosition: string
}

/** The first frame in which the card that is leaving is still shown and out of flow. */
async function whileLeaving(page: Page, act: () => Promise<void>): Promise<Shot> {
  const pending = page.evaluate(() => {
    const notes = document.querySelector(".fr-notes")
    if (!notes) return Promise.reject(new Error("no notes"))
    const read = (): Shot | null => {
      const current = notes.querySelector(":scope > .fr-card.is-current")
      if (!current) return null
      const other = [...notes.querySelectorAll(":scope > .fr-card")].find((card) => {
        if (card === current) return false
        const style = getComputedStyle(card)
        return (
          style.position === "absolute" && style.display !== "none" && Number(style.opacity) > 0.04
        )
      })
      if (!other) return null
      const panelHeight = (card: Element) =>
        card.querySelector(":scope > .ui-expand__panel")?.getBoundingClientRect().height ?? 0
      return {
        scrollY: window.scrollY,
        notesTop: notes.getBoundingClientRect().top,
        currentTop: current.getBoundingClientRect().top,
        currentPanel: panelHeight(current),
        otherTop: other.getBoundingClientRect().top,
        otherPanel: panelHeight(other),
        otherPosition: getComputedStyle(other).position,
      }
    }
    return new Promise<Shot>((resolve, reject) => {
      const started = performance.now()
      const step = () => {
        const found = read()
        if (found) resolve(found)
        else if (performance.now() - started > 1500)
          reject(new Error("the leaving card never left the flow"))
        else requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
  })
  await act()
  return pending
}

async function panelHeight(page: Page, id: string): Promise<number> {
  return page.locator(id).evaluate((node) => node.getBoundingClientRect().height)
}

test("without JavaScript each note body is readable", async ({ page, browser }) => {
  const href = await stylesheet(page)
  const origin = new URL(page.url()).origin
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: origin })
  const bare = await context.newPage()
  await bare.route("**/_feedback-review", fulfill(renderPage(report, { stylesheet: href })))
  await bare.goto("/_feedback-review")
  const body = bare.locator("#note-session-ada-body")
  await expect(body).not.toHaveAttribute("inert", "")
  await expect(body.locator(".fr-comment")).toBeVisible()
  await expect(body.getByRole("button", { name: "Delete session" })).toBeVisible()
  const height = await body.evaluate((node) => node.getBoundingClientRect().height)
  expect(height).toBeGreaterThan(40)
  await context.close()
})

test.describe("one by one", () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test("a step fades in place, and the page is closed until the script runs", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" })
    const href = await stylesheet(page)
    await page.route("**/_feedback-review", fulfill(renderPage(report, { stylesheet: href })))
    await page.goto("/_feedback-review")
    const ada = page.locator("#note-session-ada-body")
    await expect(ada).toHaveAttribute("inert", "")
    const closed = await ada.evaluate((panel) => ({
      height: panel.getBoundingClientRect().height,
      expanded: panel.previousElementSibling?.getAttribute("aria-expanded") ?? "",
    }))
    expect(closed.height).toBe(0)
    expect(closed.expanded).toBe("false")

    await page.locator(".fr-row").nth(1).click()
    await page.waitForFunction(() => {
      const panel = document.querySelector("#note-session-cy-body")
      if (!panel) return false
      const now = panel.getBoundingClientRect().height
      const previous = Number(panel.getAttribute("data-stable") ?? "-1")
      panel.setAttribute("data-stable", String(Math.round(now)))
      return now > 40 && previous === Math.round(now)
    })
    const openPanel = await panelHeight(page, "#note-session-cy-body")
    const scrollBefore = await page.evaluate(() => window.scrollY)

    const intoOne = await whileLeaving(page, () =>
      page.getByRole("button", { name: "One by one" }).click()
    )
    expect(intoOne.otherPosition).toBe("absolute")
    expect(Math.abs(intoOne.currentTop - intoOne.notesTop)).toBeLessThan(2)
    expect(Math.abs(intoOne.otherTop - intoOne.currentTop)).toBeLessThan(12)
    // The head inside the body appears in this mode, so the panel may grow. It must not fold.
    expect(intoOne.currentPanel).toBeGreaterThan(openPanel - 2)
    expect(intoOne.scrollY).toBe(scrollBefore)

    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".fr-notes > .fr-card")].filter(
          (card) => getComputedStyle(card).display !== "none"
        ).length === 1
    )
    const duration = await page
      .locator(".fr-card.is-current")
      .evaluate((card) => getComputedStyle(card).transitionDuration)
    const longest = Math.max(...duration.split(",").map((part) => Number.parseFloat(part)))
    expect(longest).toBeGreaterThan(0.15)
    const panelDuration = await page
      .locator(".fr-card.is-current > .ui-expand__panel")
      .evaluate((panel) => getComputedStyle(panel).transitionDuration)
    expect(Math.max(...panelDuration.split(",").map((part) => Number.parseFloat(part)))).toBe(0)

    // Cy is the open note, so the first step is back to Ada. Next would be disabled.
    // Scroll the pager into view first: a click on an off-screen button scrolls the page,
    // which is the browser, not the step.
    for (const label of ["Previous", "Next"] as const) {
      await page.locator("#pager").scrollIntoViewIfNeeded()
      const before = await page.locator(".fr-card.is-current").evaluate((card) => ({
        top: card.getBoundingClientRect().top,
        notesTop: card.parentElement?.getBoundingClientRect().top ?? 0,
        panel:
          card.querySelector(":scope > .ui-expand__panel")?.getBoundingClientRect().height ?? 0,
      }))
      const beforeScroll = await page.evaluate(() => window.scrollY)
      const mid = await whileLeaving(page, () =>
        page.getByRole("button", { name: label }).evaluate((button) => {
          if (!(button instanceof HTMLButtonElement)) throw new Error("pager button")
          button.click()
        })
      )
      expect(mid.otherPosition).toBe("absolute")
      expect(Math.abs(mid.currentTop - mid.notesTop - (before.top - before.notesTop))).toBeLessThan(
        12
      )
      expect(Math.abs(mid.otherTop - mid.currentTop)).toBeLessThan(12)
      expect(Math.abs(mid.otherPanel - before.panel)).toBeLessThan(2)
      expect(mid.scrollY).toBe(beforeScroll)
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll(".fr-notes > .fr-card")].filter(
            (card) => getComputedStyle(card).display !== "none"
          ).length === 1
      )
    }
  })

  test("the same step stays in place on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ reducedMotion: "no-preference" })
    const href = await stylesheet(page)
    await page.route("**/_feedback-review", fulfill(renderPage(report, { stylesheet: href })))
    await page.goto("/_feedback-review")
    await page.getByRole("button", { name: "One by one" }).click()
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".fr-notes > .fr-card")].filter(
          (card) => getComputedStyle(card).display !== "none"
        ).length === 1
    )
    const beforeTop = await page
      .locator(".fr-card.is-current")
      .evaluate((card) => card.getBoundingClientRect().top)
    const beforePanel = await page
      .locator(".fr-card.is-current > .ui-expand__panel")
      .evaluate((panel) => panel.getBoundingClientRect().height)
    const beforeScroll = await page.evaluate(() => window.scrollY)
    const mid = await whileLeaving(page, () => page.getByRole("button", { name: "Next" }).click())
    expect(mid.otherPosition).toBe("absolute")
    expect(Math.abs(mid.currentTop - beforeTop)).toBeLessThan(12)
    expect(Math.abs(mid.otherTop - mid.currentTop)).toBeLessThan(12)
    expect(Math.abs(mid.otherPanel - beforePanel)).toBeLessThan(2)
    expect(mid.scrollY).toBe(beforeScroll)
  })
})
