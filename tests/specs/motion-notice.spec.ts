import { expect, test, type Page } from "@playwright/test"

// The notice about reduced motion on the cover (#520): once, after the words are in; turning motion
// on changes the page under the blur. The rest of the suite has it answered (playwright.config.ts).

const PATH = "/cover/"
const notice = (page: Page) => page.locator("[data-motion-notice]")
const turnOn = (page: Page) => page.getByRole("button", { name: "Turn motion on" })
const keepOff = (page: Page) => page.getByRole("button", { name: "Keep motion off" })
const pair = (page: Page) => page.locator("[data-calm-pair]")
const whole = (page: Page) => page.locator(".ui-split__whole")

test.use({ storageState: { cookies: [], origins: [] } })

test("turning motion on: confirmed, changed behind the notice, and kept", async ({ page }) => {
  await page.goto(PATH)
  await expect(page.locator("h1")).toBeVisible()
  await expect(notice(page)).toBeVisible()
  const cover = page.locator(".cover")
  await expect(cover).toHaveCSS("filter", "blur(4px)")
  await turnOn(page).click()
  await expect(cover).toHaveCSS("filter", "blur(16px)")
  await expect(page.getByRole("status")).toHaveText(/Motion is on for this site/)
  await expect(page.locator("html")).toHaveAttribute("data-motion", "full")
  // The page has changed and come to rest while the notice still stands over it.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const words = document.querySelector(".cover__words")!
        const moving = words.getAnimations({ subtree: true }).some((a) => a.playState === "running")
        const open = document.querySelector<HTMLDialogElement>("[data-motion-notice]")!.open
        return { moving, open }
      })
    )
    .toEqual({ moving: false, open: true })
  await expect(notice(page)).toBeHidden()
  await expect(cover).toHaveCSS("filter", "none")
  await expect(whole(page)).toBeVisible()
  await expect(pair(page)).toBeHidden()

  await page.reload()
  await expect(whole(page)).toBeVisible()
  await page.waitForTimeout(2_000)
  await expect(notice(page)).toBeHidden()

  // The way back is in the menu.
  await page.locator(".ui-blob__title").click()
  const motion = page.locator("[data-blob='motion']")
  await expect(motion.locator(".is-on")).toHaveText("on")
  await motion.click()
  await expect(motion.locator(".is-on")).toHaveText("off")
  await expect(pair(page)).toBeVisible()
})

test("keeping it off is confirmed, changes nothing and is asked once", async ({ page }) => {
  await page.goto(PATH)
  await keepOff(page).click()
  await expect(page.getByRole("status")).toHaveText(/Motion stays off/)
  await expect(notice(page)).toBeHidden()
  await expect(page.locator("html")).not.toHaveAttribute("data-motion", /.+/)
  await expect(pair(page)).toBeVisible()
  await page.reload()
  await page.waitForTimeout(2_000)
  await expect(notice(page)).toBeHidden()
})

test("Escape closes it, and so does a press beside it", async ({ page }) => {
  for (const close of [
    () => page.keyboard.press("Escape"),
    async () => {
      await page.waitForTimeout(500)
      await page.mouse.click(20, 20)
    },
  ]) {
    await page.goto(PATH)
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await expect(notice(page)).toBeVisible()
    await close()
    await expect(notice(page)).toBeHidden()
    expect(await page.evaluate(() => localStorage.getItem("strm-motion-asked"))).toBe("1")
  }
})

test("it leaves a visitor who went straight to the game alone", async ({ page }) => {
  await page.goto(PATH)
  await pair(page).locator(".is-quiet").click()
  await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 15_000 })
  await expect(notice(page)).toBeHidden()
})

test("with storage blocked, motion still comes on for this visit", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("blocked", "SecurityError")
    }
  })
  await page.goto(PATH)
  await turnOn(page).click()
  await expect(notice(page)).toBeHidden()
  await expect(whole(page)).toBeVisible()
})

for (const size of [
  { width: 390, height: 844 },
  { width: 360, height: 640 },
  { width: 1280, height: 820 },
]) {
  test(`${size.width}×${size.height}: it fits, and the two buttons stay clear`, async ({
    page,
  }) => {
    await page.setViewportSize(size)
    await page.goto(PATH)
    await expect(notice(page)).toBeVisible()
    const box = (await notice(page).boundingBox())!
    const ways = (await pair(page).boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(size.width)
    expect(box.y + box.height).toBeLessThanOrEqual(size.height)
    const apart =
      box.y >= ways.y + ways.height || box.y + box.height <= ways.y || box.x >= ways.x + ways.width
    expect(apart).toBe(true)
  })
}

test.describe("where the system allows motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test("it never comes", async ({ page }) => {
    await page.goto(PATH)
    await expect(whole(page)).toBeVisible()
    await page.waitForTimeout(4_000)
    await expect(notice(page)).toBeHidden()
  })
})
