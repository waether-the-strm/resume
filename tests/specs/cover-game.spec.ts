import { expect, test, type Page } from "@playwright/test"

// The game behind "Boring, gimme some fun!" (#317), the MVP, on the cover of a local build, where
// `splitsPill` is on. The play itself is unit-tested (scripts/game/sim.test.ts); these check the
// page: what starts it, what it hides and gives back, the end and the board.

const PATH = "/cover/"

const split = (page: Page) => page.locator("[data-split]")
const whole = (page: Page) => page.locator(".ui-split__whole")
const fun = (page: Page) => page.locator(".ui-split__parts .ui-pill:not(.is-quiet)")
const game = (page: Page) => page.locator(".game")

async function openPair(page: Page, path = PATH) {
  await page.goto(path)
  await expect(split(page)).toHaveAttribute("data-state", "whole")
  await whole(page).click({ delay: 50 })
  await expect(split(page)).toHaveAttribute("data-state", "split")
}

test.describe("with reduced motion", () => {
  test("the filled pill stays the link to /play/", async ({ page }) => {
    await openPair(page)
    await fun(page).click()
    await expect(page).toHaveURL(/\/play\/$/)
  })
})

test.describe("with motion", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test("the cover carries none of the game until the press", async ({ page }) => {
    await page.goto(PATH)
    await expect(page.locator("script[data-game-words]")).toHaveCount(1)
    await expect(page.locator("style[data-game]")).toHaveCount(0)
    await expect(game(page)).toHaveCount(0)
  })

  test("a press turns every word into a brick, the pill into the paddle; Escape gives the cover back", async ({
    page,
  }) => {
    await openPair(page)
    // Wait until the pair can be pressed: the split's motion lands first.
    await expect(fun(page)).toHaveCSS("pointer-events", "auto")
    const words = await page
      .locator(".cover__title, .cover__line, .cover__when")
      .evaluateAll((elements) =>
        elements
          .map((e) =>
            [...e.querySelectorAll("*"), e]
              .filter((n) => !n.closest("[hidden]"))
              .flatMap((n) =>
                [...n.childNodes]
                  .filter((c) => c.nodeType === Node.TEXT_NODE)
                  .flatMap((c) => c.textContent?.match(/\S+/g) ?? [])
              )
          )
          .flat()
      )
    await fun(page).click()
    await expect(page).toHaveURL(new RegExp(`${PATH}$`))
    await expect(game(page)).toBeVisible()
    await expect(page.locator(".game__brick")).toHaveCount(words.length)
    await expect(page.locator(".cover__words")).toHaveCSS("visibility", "hidden")
    // The flood sets the words and the pill lands: then the ball can be launched.
    await expect(page.locator(".game.is-playing")).toBeVisible({ timeout: 5000 })
    await expect(page.locator(".game__brick.is-set")).toHaveCount(words.length)
    await expect(page.locator(".game__paddle")).toHaveText("Boring, gimme some fun!")
    await expect(page.locator(".game__hint")).toBeVisible()
    await page.keyboard.press("Space")
    await expect(page.locator(".game__hint")).toBeHidden()
    await expect(page.locator(".game__clock")).not.toHaveText(/^0\.0/)
    await page.keyboard.press("Escape")
    await expect(game(page)).toHaveCount(0)
    await expect(page.locator(".cover__words")).toHaveCSS("visibility", "visible")
    await expect(page.locator("html")).not.toHaveClass(/is-gaming/)
  })

  test("a bot plays to the end; the time goes on the board, and Again plays again", async ({
    page,
  }) => {
    test.setTimeout(180_000)
    await page.goto(`${PATH}?play=bot`)
    const card = page.locator(".game__card")
    await expect(card).toBeVisible({ timeout: 150_000 })
    await expect(page.locator(".game__won")).toHaveText("Every letter is free")
    await expect(page.locator(".game__board")).toHaveText("Nobody yet. Be first.")
    const time = (await page.locator(".game__result-time").innerText()).trim()
    expect(time).toMatch(/^\d+\.\d s$/)
    await expect(page.locator(".game__input")).toBeFocused()
    await page.locator(".game__input").fill("  Ada   Lovelace ")
    await page.locator(".game__save").click()
    const mine = page.locator(".game__entry.is-mine")
    await expect(mine).toContainText("Ada Lovelace")
    await expect(mine).toContainText(time)
    await expect(page.locator(".game__again")).toBeFocused()
    // Kept in this browser.
    const stored = await page.evaluate(() => localStorage.getItem("strm-play-board"))
    expect(JSON.parse(stored ?? "[]")).toHaveLength(1)
    await page.locator(".game__again").click()
    await expect(card).toHaveCount(0)
    await expect(page.locator(".game__brick").first()).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(game(page)).toHaveCount(0)
  })
})
