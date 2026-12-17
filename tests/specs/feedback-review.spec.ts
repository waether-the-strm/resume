import { expect, test, type Page, type Route } from "@playwright/test"
import { renderPage } from "../../apps/site/src/worker/feedback-page.ts"
import { fixtureConfig } from "../../apps/site/src/worker/feedback-fixture.ts"
import { NO_ENVIRONMENT } from "../../apps/site/src/worker/feedback-environment.ts"
import type { FeedbackReport, Note, NoteContext } from "../../apps/site/src/worker/feedback-data.ts"

// The private review is a Worker page, so these specs serve its HTML on the preview
// origin and load the built strm-ui sheet from there. The check is the one the lead
// asked for: without JavaScript a note can be read, and one-by-one does not stack.

const context: NoteContext = {
  switches: [],
  variantsSeen: ["b"],
  secondsToNote: 12,
  furthest: { milestone: "words", depth: 40 },
  device: "desktop",
  viewport: { w: 1280, h: 800 },
  feedbackLang: "en",
  pageLang: "en",
  theme: "light",
  reducedMotion: false,
  environment: NO_ENVIRONMENT,
}

const base: Omit<
  Note,
  | "sessionId"
  | "submissionId"
  | "receivedAt"
  | "testerName"
  | "scores"
  | "friction"
  | "variantRated"
> = {
  signature: "",
  persona: "hiring",
  personaNote: "",
  inviteKey: "",
  favorite: "a",
  favoriteReasons: ["clear"],
  followup: null,
  flags: [],
  context,
}

const report: FeedbackReport = {
  generatedAt: "2026-12-11T08:04:05.000Z",
  summary: { notes: 2, sessions: 2, legacy: 0 },
  silent: [],
  legacy: [],
  notes: [
    {
      ...base,
      sessionId: "session-ada",
      submissionId: "sub-ada-0001",
      receivedAt: "2026-12-11T08:04:05.000Z",
      testerName: "Ada",
      scores: { clarity: 5, level: 4, conviction: 3 },
      variantRated: "b",
      friction: "A tall note so a folded panel would move the next card.\n".repeat(40),
    },
    {
      ...base,
      sessionId: "session-cy",
      submissionId: "sub-cy-0001",
      receivedAt: "2026-12-11T09:10:00.000Z",
      testerName: "Cy",
      scores: { clarity: 3, level: 3, conviction: 4 },
      favorite: "",
      variantRated: "",
      friction: "A short note.",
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

interface Frame {
  y: number
  pager: number
  height: number
}

/** Largest change between two samples. A fade glides; a jump is the whole note in one frame. */
function maxStep(values: number[]): number {
  return values.reduce((max, value, index) => {
    const previous = values[index - 1]
    if (previous === undefined) return max
    return Math.max(max, Math.abs(value - previous))
  }, 0)
}

/** Pager movement that the notes' height glide does not account for. */
function strayPager(samples: Frame[]): number {
  let stray = 0
  for (let i = 1; i < samples.length; i++) {
    const current = samples[i]
    const previous = samples[i - 1]
    if (!current || !previous) continue
    stray = Math.max(
      stray,
      Math.abs(current.pager - previous.pager) - Math.abs(current.height - previous.height)
    )
  }
  return stray
}

function press(page: Page, name: string): Promise<void> {
  return page.getByRole("button", { name }).evaluate((button) => {
    if (!(button instanceof HTMLButtonElement)) throw new Error("pager button")
    button.click()
  })
}

/** scrollY, the pager's top and the notes' height on every frame of one step. */
function startFrames(page: Page, ms = 900): Promise<Frame[]> {
  return page.evaluate((limit) => {
    const notes = document.querySelector(".fr-notes")
    const pager = document.querySelector("#pager")
    const samples: { y: number; pager: number; height: number }[] = []
    const started = performance.now()
    return new Promise<typeof samples>((resolve) => {
      const tick = () => {
        samples.push({
          y: window.scrollY,
          pager: pager?.getBoundingClientRect().top ?? 0,
          height: notes?.getBoundingClientRect().height ?? 0,
        })
        if (performance.now() - started < limit) requestAnimationFrame(tick)
        else resolve(samples)
      }
      requestAnimationFrame(tick)
    })
  }, ms)
}

/** One step, sampled in the page: the click, every frame, and the frame where the old card is leaving. */
function watchStep(
  page: Page,
  name: string,
  ms = 1000
): Promise<{ mid: Shot | null; samples: Frame[] }> {
  return page.evaluate(
    ({ name, limit }) => {
      const notes = document.querySelector(".fr-notes")
      const pager = document.querySelector("#pager")
      if (!notes) return Promise.reject(new Error("no notes"))
      const button = [...document.querySelectorAll("button")].find(
        (candidate) =>
          candidate instanceof HTMLButtonElement && candidate.textContent?.trim() === name
      )
      if (!(button instanceof HTMLButtonElement)) return Promise.reject(new Error("pager button"))
      const samples: { y: number; pager: number; height: number }[] = []
      let mid: {
        scrollY: number
        notesTop: number
        currentTop: number
        currentPanel: number
        otherTop: number
        otherPanel: number
        otherPosition: string
      } | null = null
      const panelHeight = (card: Element) =>
        card.querySelector(":scope > .ui-expand__panel")?.getBoundingClientRect().height ?? 0
      const read = () => {
        const current = notes.querySelector(":scope > .fr-card.is-current")
        if (!current) return null
        const other = [...notes.querySelectorAll(":scope > .fr-card")].find((card) => {
          if (card === current) return false
          const style = getComputedStyle(card)
          return (
            style.position === "absolute" &&
            style.display !== "none" &&
            Number(style.opacity) > 0.04
          )
        })
        if (!other) return null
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
      const record = () => {
        samples.push({
          y: window.scrollY,
          pager: pager?.getBoundingClientRect().top ?? 0,
          height: notes.getBoundingClientRect().height,
        })
      }
      const started = performance.now()
      return new Promise<{ mid: Shot | null; samples: Frame[] }>((resolve) => {
        let clicked = false
        const tick = () => {
          record()
          if (!clicked) {
            clicked = true
            button.click()
            record()
          }
          if (!mid) mid = read()
          if (performance.now() - started < limit) requestAnimationFrame(tick)
          else resolve({ mid, samples })
        }
        requestAnimationFrame(tick)
      })
    },
    { name, limit: ms }
  )
}

function startLeaving(page: Page): Promise<Shot> {
  return page.evaluate(() => {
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
}

/** The first frame in which the card that is leaving is still shown and out of flow. */
async function whileLeaving(page: Page, act: () => Promise<void>): Promise<Shot> {
  const pending = startLeaving(page)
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
  await bare.route(
    "**/_feedback-review",
    fulfill(renderPage(report, { stylesheet: href, config: fixtureConfig }))
  )
  await bare.goto("/_feedback-review")
  const panels = bare.locator(".fr-card > .ui-expand__panel")
  await expect(panels).toHaveCount(2)
  for (const panel of await panels.all()) {
    await expect(panel).not.toHaveAttribute("inert", "")
    expect(await panel.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThan(40)
  }
  const body = bare.locator("#note-sub-ada-0001-body")
  await expect(body.locator(".fr-comment")).toBeVisible()
  await expect(body.getByRole("button", { name: "Delete session" })).toBeVisible()
  await expect(bare.locator("#note-sub-cy-0001-body .fr-comment")).toHaveText("A short note.")
  await context.close()
})

test.describe("one by one", () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test("a step fades in place, and the page is closed until the script runs", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" })
    const href = await stylesheet(page)
    await page.route(
      "**/_feedback-review",
      fulfill(renderPage(report, { stylesheet: href, config: fixtureConfig }))
    )
    await page.goto("/_feedback-review")
    const ada = page.locator("#note-sub-ada-0001-body")
    await expect(ada).toHaveAttribute("inert", "")
    const closed = await ada.evaluate((panel) => ({
      height: panel.getBoundingClientRect().height,
      expanded: panel.previousElementSibling?.getAttribute("aria-expanded") ?? "",
    }))
    expect(closed.height).toBe(0)
    expect(closed.expanded).toBe("false")

    await page.locator(".fr-row").nth(1).click()
    await page.waitForFunction(() => {
      const panel = document.querySelector("#note-sub-cy-0001-body")
      if (!panel) return false
      const now = panel.getBoundingClientRect().height
      const previous = Number(panel.getAttribute("data-stable") ?? "-1")
      panel.setAttribute("data-stable", String(Math.round(now)))
      return now > 40 && previous === Math.round(now)
    })
    const openPanel = await panelHeight(page, "#note-sub-cy-0001-body")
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

    // The notes' top is in view, so a step may change the address and the height, not scrollY.
    await page.evaluate(() => window.scrollTo(0, 0))
    const placed = await page.evaluate(() => {
      const notes = document.querySelector(".fr-notes")
      const card = document.querySelector(".fr-card.is-current")
      const pager = document.querySelector("#pager")
      if (!notes || !card || !pager) return null
      if (!(pager instanceof HTMLElement) || !(card instanceof HTMLElement)) return null
      return {
        notesTop: notes.getBoundingClientRect().top,
        margin: Number.parseFloat(getComputedStyle(notes).marginBlockEnd),
        space: (() => {
          const stuck = pager.style.position
          pager.style.position = "static"
          const gap = pager.getBoundingClientRect().top - card.getBoundingClientRect().bottom
          pager.style.position = stuck
          return gap
        })(),
      }
    })
    expect(placed).not.toBeNull()
    expect(placed?.notesTop).toBeGreaterThanOrEqual(0)
    expect(placed?.margin).toBe(12)
    expect(placed?.space).toBeGreaterThanOrEqual(12)
    expect(placed?.space).toBeLessThan(24)
    await expect(page).toHaveURL(/#note-sub-cy-0001$/)

    // Cy is the open note, so the first step is back to Ada. Next would be disabled.
    for (const label of ["Previous", "Next"] as const) {
      const before = await page.locator(".fr-card.is-current").evaluate((card) => ({
        top: card.getBoundingClientRect().top,
        notesTop: card.parentElement?.getBoundingClientRect().top ?? 0,
        panel:
          card.querySelector(":scope > .ui-expand__panel")?.getBoundingClientRect().height ?? 0,
      }))
      const watched = await watchStep(page, label)
      const { samples } = watched
      const mid = watched.mid
      expect(mid, "the leaving card stayed in view for a frame").not.toBeNull()
      if (!mid) return
      expect(samples.length).toBeGreaterThan(5)
      expect(mid.otherPosition).toBe("absolute")
      expect(Math.abs(mid.currentTop - mid.notesTop - (before.top - before.notesTop))).toBeLessThan(
        12
      )
      expect(Math.abs(mid.otherTop - mid.currentTop)).toBeLessThan(12)
      expect(Math.abs(mid.otherPanel - before.panel)).toBeLessThan(2)
      const heights = samples.map((frame) => frame.height)
      const travel = Math.max(...heights) - Math.min(...heights)
      expect(travel).toBeGreaterThan(80)
      const heightStep = maxStep(heights)
      expect(heightStep, `height frame ${heightStep} of ${travel}`).toBeLessThan(travel * 0.45 + 2)
      const stray = strayPager(samples)
      expect(stray, `pager moved ${stray}px beyond the height glide`).toBeLessThan(16)
      expect(maxStep(samples.map((frame) => frame.y))).toBeLessThan(2)
      await expect(page).toHaveURL(
        label === "Previous" ? /#note-sub-ada-0001$/ : /#note-sub-cy-0001$/
      )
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
    await page.route(
      "**/_feedback-review",
      fulfill(renderPage(report, { stylesheet: href, config: fixtureConfig }))
    )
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
    const notesTop = await page.evaluate(
      () => document.querySelector(".fr-notes")?.getBoundingClientRect().top ?? -1
    )
    expect(notesTop).toBeGreaterThanOrEqual(0)
    const mid = await whileLeaving(page, () => press(page, "Next"))
    expect(mid.otherPosition).toBe("absolute")
    expect(Math.abs(mid.currentTop - beforeTop)).toBeLessThan(12)
    expect(Math.abs(mid.otherTop - mid.currentTop)).toBeLessThan(12)
    expect(Math.abs(mid.otherPanel - beforePanel)).toBeLessThan(2)
    expect(mid.scrollY).toBe(beforeScroll)
    await expect(page).toHaveURL(/#note-sub-cy-0001$/)
  })

  async function showOne(page: Page, motion: "no-preference" | "reduce") {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ reducedMotion: motion })
    const href = await stylesheet(page)
    await page.route(
      "**/_feedback-review",
      fulfill(renderPage(report, { stylesheet: href, config: fixtureConfig }))
    )
    await page.goto("/_feedback-review")
    await page.getByRole("button", { name: "One by one" }).click()
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".fr-notes > .fr-card")].filter(
          (card) => getComputedStyle(card).display !== "none"
        ).length === 1
    )
  }

  /** The reader is inside the open note, `where` of the way from its top to the page end. */
  async function readNote(page: Page, where: "deep" | "bottom") {
    await page.evaluate((place) => {
      const notes = document.querySelector(".fr-notes")
      if (!notes) return
      const top = notes.getBoundingClientRect().top + window.scrollY
      const end = document.documentElement.scrollHeight - window.innerHeight
      window.scrollTo(0, place === "bottom" ? end : top + 700)
    }, where)
  }

  async function noteTop(page: Page): Promise<number> {
    return page.evaluate(
      () => document.querySelector(".fr-notes")?.getBoundingClientRect().top ?? -1
    )
  }

  async function motionMs(page: Page): Promise<number> {
    return page.evaluate(() => {
      const time = getComputedStyle(document.documentElement)
        .getPropertyValue("--motion-move")
        .trim()
      const amount = Number.parseFloat(time)
      if (!amount) return 0
      return time.endsWith("ms") ? amount : amount * 1000
    })
  }

  /** The step has to have landed by --motion-move plus a short margin, not whenever it likes. */
  async function expectLanded(page: Page) {
    const place = await page.evaluate(() => {
      const notes = document.querySelector(".fr-notes")
      const card = document.querySelector(".fr-card.is-current")
      const top = card?.getBoundingClientRect().top ?? -1
      const spacer = document.getElementById("fr-scroll-hold")
      return {
        top,
        y: window.scrollY,
        view: window.innerHeight,
        max: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
        spacer: spacer ? spacer.getBoundingClientRect().height : 0,
        height: notes instanceof HTMLElement ? notes.style.height : "missing",
      }
    })
    expect(place.top).toBeGreaterThanOrEqual(-2)
    expect(place.top).toBeLessThan(place.view)
    expect(place.height).toBe("")
    expect(place.spacer).toBeLessThan(1)
    return place
  }

  /** After the step has landed, scrollY is sampled for 3s and must not drift. */
  async function staysStill(page: Page, landed: number) {
    const started = Date.now()
    while (Date.now() - started < 3000) {
      await page.waitForTimeout(200)
      const y = await page.evaluate(() => window.scrollY)
      expect(Math.abs(y - landed), "the page moved after the step").toBeLessThan(1.5)
    }
  }

  test("the bottom of a long note eases to the next note's top, then stays still", async ({
    page,
  }) => {
    await showOne(page, "no-preference")
    await readNote(page, "bottom")
    const before = await page.evaluate(() => ({
      y: window.scrollY,
      notes: document.querySelector(".fr-notes")?.getBoundingClientRect().top ?? 0,
      max: document.documentElement.scrollHeight - window.innerHeight,
    }))
    expect(before.notes).toBeLessThan(-200)
    expect(before.y).toBeGreaterThan(100)
    expect(before.max - before.y).toBeLessThan(2)
    const motion = await motionMs(page)
    expect(motion).toBeGreaterThan(400)
    await press(page, "Next")
    await page.waitForTimeout(120)
    const mid = await page.evaluate(() => window.scrollY)
    await page.waitForTimeout(motion + 100 - 120)
    const end = await expectLanded(page)
    expect(
      end.top <= 2 || Math.abs(end.max - end.y) <= 2,
      `top ${end.top} scroll ${end.y} of ${end.max}`
    ).toBe(true)
    expect(mid).toBeLessThan(before.y - 15)
    expect(mid).toBeGreaterThan(end.y + 15)
    await staysStill(page, end.y)
    await expect(page).toHaveURL(/#note-sub-cy-0001$/)
  })

  test("reduced motion puts the next note's top in view at once", async ({ page }) => {
    await showOne(page, "reduce")
    await readNote(page, "bottom")
    const before = await noteTop(page)
    expect(before).toBeLessThan(-200)
    const motion = await motionMs(page)
    expect(motion).toBe(0)
    await press(page, "Next")
    await page.waitForTimeout(motion + 100)
    const end = await expectLanded(page)
    await staysStill(page, end.y)
  })

  test("a real wheel during the scroll is not pulled back", async ({ page }) => {
    await showOne(page, "no-preference")
    for (const size of [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
    ] as const) {
      await page.setViewportSize(size)
      await readNote(page, "bottom")
      const before = await noteTop(page)
      expect(before, String(size.width)).toBeLessThan(-200)
      await page.mouse.move(size.width / 2, size.height / 2)
      await page.evaluate(() => {
        const samples: number[] = []
        const tick = () => {
          samples.push(window.scrollY)
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
        ;(window as unknown as { __wheelSamples: number[] }).__wheelSamples = samples
      })
      await page.keyboard.press("ArrowRight")
      await page.waitForTimeout(150)
      await page.mouse.wheel(0, 900)
      const mark = await page.evaluate(
        () => (window as unknown as { __wheelSamples: number[] }).__wheelSamples.length
      )
      await page.waitForTimeout(800)
      const frames = await page.evaluate((start) => {
        const samples = (window as unknown as { __wheelSamples: number[] }).__wheelSamples
        return samples.slice(start).map((y) => Math.round(y * 10) / 10)
      }, mark)
      expect(frames.length, String(size.width)).toBeGreaterThan(8)
      for (let i = 1; i < frames.length; i++) {
        const previous = frames[i - 1]
        const current = frames[i]
        if (previous === undefined || current === undefined) continue
        expect(
          current,
          `${size.width} frame ${i}: ${current} after ${previous}`
        ).toBeGreaterThanOrEqual(previous - 1)
      }
      await press(page, "Previous")
      await page.waitForFunction(() => location.hash === "#note-sub-ada-0001")
      await page.waitForFunction(
        () => {
          const notes = document.querySelector(".fr-notes")
          return notes instanceof HTMLElement && notes.style.height === ""
        },
        undefined,
        { timeout: 2000 }
      )
    }
  })

  test("a touch or a key cancels the scroll", async ({ page }) => {
    await showOne(page, "no-preference")
    for (const input of ["touch", "key"] as const) {
      await readNote(page, "bottom")
      const before = await noteTop(page)
      expect(before).toBeLessThan(-200)
      await press(page, "Next")
      await page.evaluate((kind) => {
        if (kind === "touch") {
          window.dispatchEvent(new Event("touchmove", { bubbles: true }))
          return
        }
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown", bubbles: true }))
      }, input)
      await page.waitForTimeout(80)
      const parked = await page.evaluate(() => ({
        y: window.scrollY,
        top: document.querySelector(".fr-notes")?.getBoundingClientRect().top ?? 0,
      }))
      expect(parked.top, input).toBeLessThan(-80)
      await page.waitForTimeout(700)
      const later = await page.evaluate(() => window.scrollY)
      expect(Math.abs(later - parked.y), input).toBeLessThan(2)
      await press(page, "Previous")
      await page.waitForFunction(() => location.hash === "#note-sub-ada-0001")
      await page.waitForFunction(
        () => {
          const notes = document.querySelector(".fr-notes")
          return notes instanceof HTMLElement && notes.style.height === ""
        },
        undefined,
        { timeout: 2000 }
      )
    }
  })

  test("the context disclosure stays open or closed across the pager", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.emulateMedia({ reducedMotion: "no-preference" })
    const href = await stylesheet(page)
    await page.route(
      "**/_feedback-review",
      fulfill(renderPage(report, { stylesheet: href, config: fixtureConfig }))
    )
    await page.goto("/_feedback-review")
    await page.getByRole("button", { name: "One by one" }).click()
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".fr-notes > .fr-card")].filter(
          (card) => getComputedStyle(card).display !== "none"
        ).length === 1
    )
    const context = page.locator(".fr-card.is-current details.fr-context")
    await context.locator("summary").click()
    await expect(context).toHaveJSProperty("open", true)
    await expect(context.locator(".fr-ctx")).toBeVisible()
    await press(page, "Next")
    const next = page.locator(".fr-card.is-current details.fr-context")
    await expect(next).toHaveJSProperty("open", true)
    await expect(next.locator("dt").filter({ hasText: "Page language" })).toBeVisible()
    await next.locator("summary").click()
    await expect(next).toHaveJSProperty("open", false)
    await press(page, "Previous")
    await expect(page.locator(".fr-card.is-current details.fr-context")).toHaveJSProperty(
      "open",
      false
    )
  })
})

// The mail links to one note (#273): `?note=<id>` and `#note-<id>` both open it and scroll to it.
test.describe("the mail link opens the note itself", () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  const target = "sub-last-0001"
  const long: FeedbackReport = {
    ...report,
    summary: { notes: 14, sessions: 14, legacy: 0 },
    notes: [
      ...report.notes,
      ...Array.from({ length: 11 }, (_, i): Note => {
        const first = report.notes[1] as Note
        return {
          ...first,
          sessionId: `session-pad-${i}`,
          submissionId: `sub-pad-${i}-0001`,
          testerName: `Pad ${i}`,
        }
      }),
      {
        ...(report.notes[1] as Note),
        sessionId: "session-last",
        submissionId: target,
        testerName: "Last",
        friction: "The note the mail points at.",
      },
    ],
  }

  async function open(page: Page, path: string): Promise<void> {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const href = await stylesheet(page)
    await page.route(
      "**/_feedback-review**",
      fulfill(renderPage(long, { stylesheet: href, config: fixtureConfig }))
    )
    await page.goto(path)
  }

  for (const path of [`/_feedback-review#note-${target}`, `/_feedback-review?note=${target}`]) {
    test(`${path.includes("?") ? "the query" : "the hash"} opens and scrolls to the note`, async ({
      page,
    }) => {
      await open(page, path)
      const card = page.locator(`#note-${target}`)
      await expect(card.locator(".fr-row")).toHaveAttribute("aria-expanded", "true")
      await expect(card.locator(".fr-comment")).toHaveText("The note the mail points at.")
      await expect(card).toBeInViewport()
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
      // The first note stays closed.
      await expect(page.locator("#note-sub-ada-0001 .fr-row")).toHaveAttribute(
        "aria-expanded",
        "false"
      )
    })
  }

  test("an id that matches no note leaves the page at the top", async ({ page }) => {
    await open(page, "/_feedback-review?note=sub-nobody-0001")
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await expect(page.locator(".fr-row[aria-expanded='true']")).toHaveCount(0)
  })
})
