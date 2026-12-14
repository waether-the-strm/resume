import { expect, test, type Page } from "@playwright/test"
import { withoutIntro } from "../intro.ts"

// Title 0 and the questions as sentences (#237). Scene 0 opens with a title card like the other
// three: "how 0. Before I start, I like to ask myself a few questions:" arrives centred and alone
// through the guide's engine, then goes to the corner. The three questions are sentences until the
// equation, where they fold into the signs `what?` `why?` `who?`. Reduced motion and no JavaScript
// show the signs and nothing else (the finished page); Polish keeps its questions in English
// (ADR 0011) and its draft answers.
test.use({ contextOptions: { reducedMotion: "no-preference" } })

const locales = [
  {
    path: "/",
    title: "Before I start, I like to ask myself a few questions:",
    sentences: ["what do I want to make?", "why do I want to make it?", "who is it for?"],
    sentenceAnswer: "Maybe a page that assembles itself as you scroll…",
    whoAnswer: "For whoever has an idea they'd hate to see done halfway.",
    signAnswer: "a page that builds itself, as you scroll.",
  },
  {
    path: "/pl/",
    title: "Na początku lubię zadać sobie kilka pytań:",
    sentences: ["what do I want to make?", "why do I want to make it?", "who is it for?"],
    sentenceAnswer: "strona, która buduje się sama, kiedy przewijasz.",
    whoAnswer: null,
    signAnswer: "strona, która buduje się sama, kiedy przewijasz.",
  },
] as const

/** Console errors and uncaught exceptions; the test asks for them at its end. */
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })
  return errors
}

/** Rests the page in the middle of a stop's hold, and holds the settle off (a finger is down). */
async function rest(page: Page, id: string) {
  await page.evaluate((stop) => {
    window.dispatchEvent(new Event("touchstart"))
    const track = document.querySelector<HTMLElement>(".track")!
    const stops = (
      JSON.parse(track.dataset.track!) as {
        stops: { id: string; travel: number; hold: number }[]
      }
    ).stops
    let end = 0
    for (const item of stops) {
      const from = end + item.travel
      end = from + item.hold
      if (item.id === stop) {
        const top = track.getBoundingClientRect().top + window.scrollY
        const screen = document.querySelector<HTMLElement>(".stage")!.offsetHeight
        window.scrollTo(0, top + ((from + end) / 2) * screen)
      }
    }
  }, id)
}

const guide = (page: Page) => page.locator(".guide")
const equation = (page: Page) => page.locator(".equation")

async function arrive(page: Page): Promise<number> {
  return page.evaluate(() => Number(document.documentElement.style.getPropertyValue("--arrive")))
}

for (const locale of locales) {
  test.describe(`title 0 and the fold at ${locale.path}`, () => {
    test("title 0 arrives centred and alone through the guide, then goes to the corner", async ({
      page,
    }) => {
      const errors = watchErrors(page)
      await page.goto(withoutIntro(locale.path))
      await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
      await expect(guide(page)).toHaveAttribute("data-step", "0")
      // Before the card: nothing of title 0 is said.
      await expect(page.locator(".guide .step:visible")).toHaveCount(0)

      await rest(page, "how-title")
      await expect(guide(page)).toHaveAttribute("data-step", "zero")
      await expect.poll(() => arrive(page)).toBe(1)
      const card = guide(page).locator('.step[data-for="zero"]')
      await expect(card).toBeVisible()
      await expect(card.locator(".title")).toHaveText(locale.title)
      await expect(card.locator(".n")).toHaveText("0")
      // The dot is painted after the number, like the other titles' numbers.
      const dot = await card.locator(".n").evaluate((n) => getComputedStyle(n, "::after").content)
      expect(dot).toBe('"."')
      const centre = await guide(page).evaluate((element) => {
        const box = element.getBoundingClientRect()
        return {
          x: box.left + box.width / 2,
          y: box.top + box.height / 2,
          w: innerWidth,
          h: innerHeight,
        }
      })
      expect(Math.abs(centre.x - centre.w / 2), "centred across").toBeLessThan(6)
      expect(Math.abs(centre.y - centre.h / 2), "centred down").toBeLessThan(centre.h * 0.12)
      // Alone: the equation has nothing drawn yet, and the stage is veiled.
      await expect(equation(page)).not.toHaveAttribute("data-line", /.*/)

      // The hand-over: the first of the travel out of it, then the title is in the corner, still
      // title 0, and the questions begin.
      await rest(page, "what")
      await expect.poll(() => arrive(page)).toBe(0)
      await expect(guide(page)).toHaveAttribute("data-step", "zero")
      await page.waitForTimeout(900)
      const corner = await guide(page).evaluate((element) => {
        const box = element.getBoundingClientRect()
        return { x: box.left, y: box.top, w: innerWidth }
      })
      expect(corner.x).toBeLessThan(corner.w * 0.5)
      expect(corner.y).toBeLessThan(80)
      expect(errors).toEqual([])
    })

    test("the questions are sentences until the equation, and fold into signs there", async ({
      page,
    }) => {
      const errors = watchErrors(page)
      await page.goto(withoutIntro(locale.path))
      await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
      // The module that makes the sentences comes with the guide, once the page has loaded.
      await rest(page, "who")
      await expect(equation(page)).toHaveAttribute("data-sentences", "")
      const questions = equation(page).locator(".above .q")
      await expect(questions).toHaveText([...locale.sentences], { useInnerText: true })
      await expect(equation(page).locator(".above .a").first()).toHaveText(locale.sentenceAnswer, {
        useInnerText: true,
      })
      if (locale.whoAnswer)
        await expect(equation(page).locator(".above .a").nth(2)).toHaveText(locale.whoAnswer, {
          useInnerText: true,
        })
      // Title 0 stands in the corner meanwhile.
      await expect(guide(page)).toHaveAttribute("data-step", "zero")

      // The fold is a view transition: `data-fold` stands on <html> while it runs.
      await page.evaluate(() => {
        const seen = { fold: false }
        ;(window as unknown as { __fold: typeof seen }).__fold = seen
        new MutationObserver(() => {
          if (document.documentElement.hasAttribute("data-fold")) seen.fold = true
        }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-fold"] })
      })
      await rest(page, "equation")
      await expect(equation(page)).not.toHaveAttribute("data-sentences", /.*/)
      await expect(questions).toHaveText(["what?", "why?", "who?"], { useInnerText: true })
      await expect(equation(page).locator(".above .a").first()).toHaveText(locale.signAnswer, {
        useInnerText: true,
      })
      expect(
        await page.evaluate(() => (window as unknown as { __fold: { fold: boolean } }).__fold.fold)
      ).toBe(true)
      await expect(page.locator("html")).not.toHaveAttribute("data-fold", /.*/)
      // The signs hold after the equation, and the sentences come back the way they went.
      await rest(page, "answer")
      await expect(questions).toHaveText(["what?", "why?", "who?"], { useInnerText: true })
      await rest(page, "who")
      await expect(equation(page)).toHaveAttribute("data-sentences", "")
      await expect(questions).toHaveText([...locale.sentences], { useInnerText: true })
      expect(errors).toEqual([])
    })

    test("the rail's first tick leads to the title card", async ({ page }) => {
      const errors = watchErrors(page)
      await page.goto(withoutIntro(locale.path))
      await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
      await rest(page, "look")
      await expect(guide(page)).toHaveAttribute("data-step", "3")
      await page.evaluate(() => window.dispatchEvent(new Event("touchend")))
      const tick = page.locator(".ui-rail__stop.is-chapter").first()
      await expect(tick).toHaveAttribute("data-id", "how-title")
      await tick.click()
      await expect(tick).toHaveClass(/is-landed/, { timeout: 8000 })
      await expect(guide(page)).toHaveAttribute("data-step", "zero", { timeout: 8000 })
      await expect.poll(() => arrive(page), { timeout: 8000 }).toBe(1)
      await expect(guide(page).locator('.step[data-for="zero"] .title')).toHaveText(locale.title)
      expect(errors).toEqual([])
    })
  })
}

test("every number of the guide ends in a dot", async ({ page }) => {
  await page.goto("/?stage=2&t=0.3")
  await expect(guide(page)).toHaveAttribute("data-step", "2")
  for (const step of ["1", "2", "3", "zero"]) {
    const dot = await page
      .locator(`.guide .step[data-for="${step}"] .n`)
      .evaluate((n) => getComputedStyle(n, "::after").content)
    expect(dot, `step ${step}`).toBe('"."')
  }
})

test("a frozen first stop shows title 0, not an empty page", async ({ page }) => {
  // Scene 0's first stop has nothing on the page, and a frozen moment has no intro to show, so
  // `?stage=0&t=0` resolves to title 0, the stop right after it (the first thing there is to see).
  for (const path of ["/?stage=0&t=0", "/?stage=0&t=0.01", "/pl/?stage=0&t=0"]) {
    await page.goto(path)
    await expect(page.locator("html")).toHaveAttribute("data-tour", "moment")
    await expect(guide(page)).toHaveAttribute("data-step", "zero")
    await expect(guide(page)).toBeVisible()
    await expect(guide(page)).toContainText(
      path.startsWith("/pl") ? "Na początku" : "Before I start"
    )
  }
})

test.describe("reduced motion, and no JavaScript", () => {
  test.describe("reduced motion", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } })

    test("the finished page: no tour, no title 0, the signs and their answers", async ({
      page,
    }) => {
      const errors = watchErrors(page)
      await page.goto("/")
      await expect(page.locator("html")).not.toHaveAttribute("data-tour", /.*/)
      await expect(page.locator(".guide .step:visible")).toHaveCount(0)
      // The sentences are in the document, hidden: the signs are the state that is shown.
      await expect(page.locator(".equation .rest:visible")).toHaveCount(0)
      await expect(page.locator(".equation .a-s:visible")).toHaveCount(0)
      await expect(page.locator(".equation .a-n").first()).not.toHaveAttribute("hidden", /.*/)
      await expect(page.locator(".message")).toBeVisible()
      expect(errors).toEqual([])
    })
  })

  test.describe("no JavaScript", () => {
    test.use({ javaScriptEnabled: false })

    test("the document says the signs, and the sentences are not on show", async ({ page }) => {
      await page.goto("/")
      await expect(page.locator(".equation .rest:visible")).toHaveCount(0)
      await expect(page.locator(".equation .a-s:visible")).toHaveCount(0)
      await expect(page.locator(".equation .rest").first()).toHaveAttribute("hidden", /.*/)
      await expect(page.locator(".equation .a-n").first()).not.toHaveAttribute("hidden", /.*/)
      await expect(page.locator(".message")).toBeVisible()
    })
  })
})
