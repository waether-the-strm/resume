import { expect, test, type Page } from "@playwright/test"
import { withoutIntro } from "../intro.ts"

// The blob and the arrow keys on a phone (#262): one group at rest, tops and bottoms level, a
// spacing token between them; and the blob returns to the centre when the keys go away.
test.use({
  contextOptions: { reducedMotion: "no-preference" },
  viewport: { width: 390, height: 844 },
  hasTouch: true,
})

async function tourOn(page: Page) {
  await page.goto(withoutIntro("/"))
  await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
  await expect(page.locator(".ui-keys")).toBeVisible()
  // The blob's own intro fold has settled.
  await expect(page.locator(".ui-blob")).not.toHaveClass(/is-slim/)
  await page.waitForTimeout(1200)
}

const boxes = (page: Page) =>
  page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
    const keys = box(".ui-keys")
    const blob = box(".ui-blob")
    const snug = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--space-snug")
    )
    return {
      keys: { left: keys.left, right: keys.right, top: keys.top, bottom: keys.bottom },
      blob: {
        left: blob.left,
        right: blob.right,
        top: blob.top,
        bottom: blob.bottom,
        centre: blob.left + blob.width / 2,
      },
      width: document.documentElement.clientWidth,
      snug,
    }
  })

test("at rest the keys column is the blob's height, level at top and bottom, with a snug gap", async ({
  page,
}) => {
  await tourOn(page)
  const at = await boxes(page)
  expect(Math.abs(at.keys.top - at.blob.top)).toBeLessThanOrEqual(1)
  expect(Math.abs(at.keys.bottom - at.blob.bottom)).toBeLessThanOrEqual(1)
  expect(Math.abs(at.keys.left - at.blob.right - at.snug)).toBeLessThanOrEqual(1)
  // One group: the same margin on its left (the blob) and its right (the keys).
  expect(Math.abs(at.blob.left - (at.width - at.keys.right))).toBeLessThanOrEqual(1)
})

test("when the keys go, the blob glides to the centre; it moves out again with them", async ({
  page,
}) => {
  await tourOn(page)
  const rest = await boxes(page)
  expect(rest.blob.centre).toBeLessThan(rest.width / 2 - 10)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect(page.locator(".ui-keys")).toHaveClass(/is-away/)
  await expect
    .poll(async () => Math.abs((await boxes(page)).blob.centre - rest.width / 2), { timeout: 3000 })
    .toBeLessThanOrEqual(1)
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(page.locator(".ui-keys")).not.toHaveClass(/is-away/)
  await expect
    .poll(async () => Math.abs((await boxes(page)).blob.centre - rest.blob.centre), {
      timeout: 3000,
    })
    .toBeLessThanOrEqual(1)
})
