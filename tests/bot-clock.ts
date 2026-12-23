import type { Page } from "@playwright/test"

// A bot's game takes ~20 to 50 s of the game's own time, and the game steps on
// `requestAnimationFrame` with the frame's length as its clock. Playwright's fake clock fires those
// frames as fast as the page can draw them, so the same game is played to the same end, without
// the waiting. Install before `goto`, then `playToTheEnd`.

/** Puts the page's clock in the test's hands, running from 0 (nothing moves until it is run). */
export async function handOverClock(page: Page): Promise<void> {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
}

/**
 * Runs the page's clock in steps until `done` is true. The limit is real time: before the page has
 * loaded what it plays with (a font, the game's script) a step moves nothing, and a limit in page
 * time would run out while it waits. A short real pause between the steps lets a request, a stub
 * or a font answer in its own time.
 */
export async function runUntil(
  page: Page,
  done: () => Promise<boolean>,
  { stepMs = 500, limitMs = 150_000 }: { stepMs?: number; limitMs?: number } = {}
): Promise<void> {
  const until = Date.now() + limitMs
  while (Date.now() < until) {
    if (await done()) return
    await page.clock.runFor(stepMs)
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error(`the condition did not come in ${limitMs} ms of real time`)
}

/** Runs the clock until the end card is shown, then lets it run on its own again. */
export async function playToTheEnd(page: Page): Promise<void> {
  await runUntil(page, () => page.locator(".game__card").isVisible())
  await page.clock.resume()
}
