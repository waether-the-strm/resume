// A flick with momentum must not skip a scene's title card (#242). The settle already holds
// stops; this is the fling that crosses an arrival before idle. Keys and the rail still jump.
import { expect, test, type Page } from "@playwright/test"
import { withoutIntro } from "../intro.ts"
import { placeReading, readPage, scrollToCentre, settle, type PlacedStop } from "../rest.ts"

test.use({
  contextOptions: { reducedMotion: "no-preference" },
  viewport: { width: 390, height: 664 },
  hasTouch: true,
  isMobile: true,
})

async function openTour(page: Page) {
  await page.goto(withoutIntro("/"))
  await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
  await settle(page)
}

async function placed(page: Page) {
  return placeReading(await page.evaluate(readPage))
}

async function stopById(page: Page, id: string): Promise<PlacedStop> {
  const row = await placed(page)
  const stop = row.placed.find((item) => item.id === id)
  if (!stop) throw new Error(`no stop ${id}`)
  return stop
}

async function landOn(page: Page, id: string) {
  await scrollToCentre(page, await stopById(page, id))
  const row = await placed(page)
  expect(row.placed[row.hold]?.id, `landed on ${id}`).toBe(id)
}

/** A fast finger: large steps, no pause, so Chromium keeps a fling after the lift. */
async function fling(page: Page, distance: number, stepPx = 48) {
  const client = await page.context().newCDPSession(page)
  const height = page.viewportSize()?.height ?? 664
  const x = Math.round((page.viewportSize()?.width ?? 390) / 2)
  const margin = 24
  const travel = Math.min(Math.abs(distance), height - margin * 2)
  const startY = distance > 0 ? height - margin : margin
  const endY = distance > 0 ? startY - travel : startY + travel
  const steps = Math.max(3, Math.round(travel / stepPx))
  const point = (y: number) => [{ x, y: Math.round(y), id: 0 }]
  try {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: point(startY),
    })
    for (let step = 1; step <= steps; step++) {
      const y = startY + ((endY - startY) * step) / steps
      await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(y) })
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  } finally {
    await client.detach()
  }
}

async function holdId(page: Page): Promise<string> {
  const row = await placed(page)
  return row.hold < 0 ? "travel" : (row.placed[row.hold]?.id ?? "travel")
}

/** Start recording the highest scroll position, one sample per frame, inside the page. */
async function recordPeak(page: Page) {
  await page.evaluate(() => {
    const win = window as unknown as { __peakY: number; __peakOn: boolean }
    win.__peakY = window.scrollY
    win.__peakOn = true
    const frame = () => {
      win.__peakY = Math.max(win.__peakY, window.scrollY)
      if (win.__peakOn) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
}

/** Stop recording; the peak as screens from the top of the track. */
async function readPeak(page: Page): Promise<number> {
  return page.evaluate(() => {
    const win = window as unknown as { __peakY: number; __peakOn: boolean }
    win.__peakOn = false
    const track = document.querySelector(".track")
    const stage = document.querySelector(".stage")
    if (!(track instanceof HTMLElement) || !(stage instanceof HTMLElement)) return 0
    const origin = track.getBoundingClientRect().top + window.scrollY
    return (win.__peakY - origin) / stage.offsetHeight
  })
}

/**
 * Fling until the momentum has crossed `cardId`. A short fling that never reaches the card
 * is not the skip this issue is about; one that crosses it must still land on it. Each attempt
 * flings harder than the last (further, in bigger steps, so the finger is faster at the lift),
 * from a fresh page, because a machine's synthetic fling can be weaker than CI's.
 */
async function flingAcross(page: Page, fromId: string, cardId: string, distance: number) {
  const card = await stopById(page, cardId)
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt > 0) await openTour(page)
    await landOn(page, fromId)
    await recordPeak(page)
    await fling(page, distance + attempt * 120, 48 + attempt * 24)
    await settle(page)
    const peak = await readPeak(page)
    // The calm after a fling, so a later programmatic land is not pulled back.
    await page.waitForTimeout(500)
    if (peak > card.to) {
      expect(await holdId(page), `a fling across ${cardId} lands on it`).toBe(cardId)
      expect((await placed(page)).arrive).toBeGreaterThan(0.99)
      return
    }
  }
  throw new Error(`no fling crossed ${cardId}`)
}

test("a fling from the equation lands on how 1, then how 2, then how 3", async ({ page }) => {
  await openTour(page)
  await flingAcross(page, "equation", "words-title", 360)
  await flingAcross(page, "words", "structure-title", 360)
  await flingAcross(page, "tokens", "look-title", 420)
})

test("after the card has been seen, the next fling can leave it, and going up is not trapped", async ({
  page,
}) => {
  await openTour(page)
  await landOn(page, "words-title")
  await fling(page, 220)
  await settle(page)
  await page.waitForTimeout(500)
  expect(await holdId(page), "a fling off a seen card leaves it").not.toBe("words-title")

  await landOn(page, "words-title")
  await fling(page, -220)
  await settle(page)
  await page.waitForTimeout(500)
  expect(await holdId(page), "going up from the card is not trapped").not.toBe("words-title")
})

test("a rail jump and the keys still pass a title card", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 })
  await openTour(page)
  await landOn(page, "equation")
  await page.locator('.ui-rail__stop[data-id="words"]').click()
  await settle(page)
  expect(await holdId(page), "the rail lands on the words, not the card").toBe("words")

  await landOn(page, "equation")
  await page.keyboard.press("ArrowDown")
  await settle(page)
  expect(await holdId(page)).toBe("answer")
  await page.keyboard.press("ArrowDown")
  await settle(page)
  expect(await holdId(page), "the next key is the title card, one stop").toBe("words-title")
})
