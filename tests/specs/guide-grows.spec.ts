import { expect, test, type Page } from "@playwright/test"
import { withoutIntro } from "../intro.ts"

// #239: scene 2's title in the corner grows with each stop (places, then rules, then a look), and
// scene 3's title is "Let's take a look." Each state is asserted by its text (the final text, which
// assistive technology gets while the new words flap in), forwards and backwards, by wheel, keys
// and the rail; and in reduced motion.
test.use({ contextOptions: { reducedMotion: "no-preference" } })

const states = [
  { stop: "structure", text: "Same words, given places." },
  { stop: "components", text: "Same words, given places and rules." },
  { stop: "tokens", text: "Same words, given places, rules and a look." },
] as const

const title = (page: Page) => page.locator('.guide .step[data-for="2"] .title')

/** The text of the title as the screen reader gets it, whatever the entrance is doing. */
async function said(page: Page): Promise<string> {
  return page.evaluate(() => {
    const element = document.querySelector('.guide .step[data-for="2"] .title')!
    const copy = element.cloneNode(true) as HTMLElement
    copy.querySelectorAll(".ui-entrance__visual").forEach((node) => node.remove())
    return copy.textContent ?? ""
  })
}

async function restAt(page: Page, id: string) {
  await page.locator(`.ui-rail__stop[data-id="${id}"]`).click()
  await expect(page.locator(`.ui-rail__stop[data-id="${id}"]`)).toHaveClass(/is-landed/)
}

/** Rests at the centre of a stop by scrolling there (the phone has no rail). */
async function scrollTo(page: Page, id: string) {
  await page.evaluate((stop) => {
    const track = document.querySelector<HTMLElement>(".track")!
    const data = JSON.parse(track.dataset.track!) as {
      stops: { id: string; travel: number; hold: number }[]
    }
    let end = 0
    let at = 0
    for (const item of data.stops) {
      const from = end + item.travel
      end = from + item.hold
      if (item.id === stop) at = (from + end) / 2
    }
    const top = track.getBoundingClientRect().top + window.scrollY
    window.scrollTo(0, top + at * document.querySelector<HTMLElement>(".stage")!.offsetHeight)
  }, id)
}

async function ready(page: Page) {
  await page.goto(withoutIntro("/"))
  await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
  // The guide's chunk is fetched on the first scroll.
  await page.mouse.move(640, 400)
}

test.describe("1280×820", () => {
  test.use({ viewport: { width: 1280, height: 820 } })

  test("keys: the title gains its words forwards and loses them backwards", async ({ page }) => {
    await ready(page)
    await restAt(page, "structure")
    await expect.poll(() => said(page)).toBe(states[0].text)
    await page.keyboard.press("ArrowDown")
    await expect.poll(() => said(page)).toBe(states[1].text)
    await page.keyboard.press("ArrowDown")
    await expect.poll(() => said(page)).toBe(states[2].text)
    await page.keyboard.press("ArrowUp")
    await expect.poll(() => said(page)).toBe(states[1].text)
    await page.keyboard.press("ArrowUp")
    await expect.poll(() => said(page)).toBe(states[0].text)
    // At rest the element is plain again: no entrance left running.
    await expect(title(page).locator(".ui-entrance__visual")).toHaveCount(0)
  })

  test("wheel: a notch forward adds, a notch back takes away", async ({ page }) => {
    await ready(page)
    await restAt(page, "structure")
    await page.mouse.move(640, 400)
    // Each notch is given once the page has come to rest from the last one.
    const rested = (id: string) =>
      expect(page.locator(`.ui-rail__stop[data-id="${id}"]`)).toHaveClass(/is-landed/)
    await page.mouse.wheel(0, 120)
    await rested("components")
    await expect.poll(() => said(page)).toBe(states[1].text)
    await page.mouse.wheel(0, 120)
    await rested("tokens")
    await expect.poll(() => said(page)).toBe(states[2].text)
    await page.mouse.wheel(0, -120)
    await rested("components")
    await expect.poll(() => said(page)).toBe(states[1].text)
  })

  test("the added words flap in, hold the accent about a second, then settle to the ink", async ({
    page,
  }) => {
    await ready(page)
    await restAt(page, "structure")
    await expect.poll(() => said(page)).toBe(states[0].text)
    const colour = (selector: string) =>
      page.evaluate((query) => getComputedStyle(document.querySelector(query)!).color, selector)
    const ink = await colour('.guide .step[data-for="2"] .title')
    await page.keyboard.press("ArrowDown")
    const added = title(page).locator(".grow")
    await expect(added).toHaveCount(1)
    await expect(added).toHaveClass(/is-new/)
    expect(await colour('.guide .step[data-for="2"] .grow'), "in the accent").not.toBe(ink)
    // The entrance runs, and the final text is held once, hidden, for assistive technology.
    await expect(added.locator(".ui-entrance__text")).toHaveText("and rules")
    await expect(added).not.toHaveClass(/is-new/, { timeout: 5000 })
    await expect.poll(() => colour('.guide .step[data-for="2"] .grow')).toBe(ink)
    await expect(title(page)).toHaveText(states[1].text)
  })

  test("going back melts the last addition and does not replay the others", async ({ page }) => {
    await ready(page)
    await restAt(page, "tokens")
    await expect.poll(() => said(page)).toBe(states[2].text)
    await page.evaluate(() => {
      const target = document.querySelector('.guide .step[data-for="2"] .title')!
      Object.assign(window, { melted: false })
      new MutationObserver(() => {
        if (target.querySelector(".grow.is-melting")) Object.assign(window, { melted: true })
      }).observe(target, { subtree: true, attributes: true, childList: true })
    })
    await page.keyboard.press("ArrowUp")
    await expect(title(page)).toHaveText(states[1].text)
    expect(await page.evaluate(() => (window as unknown as { melted: boolean }).melted)).toBe(true)
    await expect(title(page).locator(".grow")).toHaveText("and rules")
  })

  test("the rail lands on the right state without replaying additions", async ({ page }) => {
    await ready(page)
    await restAt(page, "structure")
    const seen = await page.evaluate(() => {
      const log: string[] = []
      const target = document.querySelector('.guide .step[data-for="2"] .title')!
      new MutationObserver(() => {
        if (target.querySelector(".grow .ui-entrance__visual")) log.push("flap")
      }).observe(target, { childList: true, subtree: true })
      Object.assign(window, { flaps: log })
      return true
    })
    expect(seen).toBe(true)
    await restAt(page, "tokens")
    await expect.poll(() => said(page)).toBe(states[2].text)
    await page.waitForTimeout(1200)
    expect(await page.evaluate(() => (window as unknown as { flaps: string[] }).flaps)).toEqual([])
    // And back up to the first state, at once.
    await restAt(page, "structure")
    await expect.poll(() => said(page)).toBe(states[0].text)
    // From scene 3 by the rail to components: the right state, from the corner.
    await restAt(page, "tiles")
    await expect(page.locator(".guide")).toHaveAttribute("data-step", "3")
    await restAt(page, "components")
    await expect(page.locator(".guide")).toHaveAttribute("data-step", "2")
    await expect.poll(() => said(page)).toBe(states[1].text)
    await expect(title(page)).toHaveText(states[1].text, { timeout: 5000 })
  })

  test("scene 3's title is Let's take a look.", async ({ page }) => {
    await ready(page)
    await restAt(page, "tiles")
    await expect(page.locator(".guide")).toHaveAttribute("data-step", "3")
    await expect(page.locator('.guide .step[data-for="3"] .title')).toHaveText("Let's take a look.")
  })

  test("a moment frozen by the URL shows its state at once", async ({ page }) => {
    for (const [t, state] of [
      [0.12, states[0]],
      [0.6, states[1]],
      [0.82, states[2]],
    ] as const) {
      await page.goto(`/?stage=2&t=${t}`)
      await expect(title(page)).toHaveText(state.text)
      await expect(title(page).locator(".ui-entrance__visual")).toHaveCount(0)
      await expect(title(page).locator(".is-new")).toHaveCount(0)
    }
  })

  test("reduced motion chosen in the tour: the right text at once, no flap, no accent", async ({
    page,
  }) => {
    await ready(page)
    await restAt(page, "structure")
    await page.evaluate(() => document.documentElement.setAttribute("data-motion", "reduced"))
    await page.keyboard.press("ArrowDown")
    await expect(title(page)).toHaveText(states[1].text)
    await expect(title(page).locator(".ui-entrance__visual")).toHaveCount(0)
    await expect(title(page).locator(".is-new")).toHaveCount(0)
    await page.keyboard.press("ArrowUp")
    await expect(title(page)).toHaveText(states[0].text)
  })
})

test.describe("390×664, PL", () => {
  test.use({ viewport: { width: 390, height: 664 } })

  test("the Polish drafts grow the same way", async ({ page }) => {
    await page.goto(withoutIntro("/pl/"))
    await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
    await scrollTo(page, "structure")
    await expect.poll(() => said(page)).toBe("Te same słowa, na swoich miejscach.")
    await scrollTo(page, "components")
    await expect.poll(() => said(page)).toBe("Te same słowa, na swoich miejscach i z zasadami.")
    await scrollTo(page, "tokens")
    await expect
      .poll(() => said(page))
      .toBe("Te same słowa, na swoich miejscach, z zasadami i z wyglądem.")
  })
})

test("reduced motion keeps the still page: the titles are in the HTML, the first sentence of scene 2", async ({
  browser,
}) => {
  const context = await browser.newContext({ reducedMotion: "reduce" })
  const page = await context.newPage()
  await page.goto(withoutIntro("/"))
  await expect(title(page)).toHaveText(states[0].text)
  await expect(page.locator('.guide .step[data-for="3"] .title')).toHaveText("Let's take a look.")
  await context.close()
})

/** The corner title and the top of the scene's content, in screen pixels. */
async function corner(page: Page) {
  return page.evaluate(() => {
    const box = (element: Element) => element.getBoundingClientRect()
    const guide = document.querySelector<HTMLElement>(".guide")!
    const lines = [...guide.querySelectorAll(".how, .step[data-for='2'] .title")]
    const bottom = Math.max(...lines.map((element) => box(element).bottom))
    const blocks = [...document.querySelectorAll<HTMLElement>(".message .blk")].filter(
      (block) => Number(getComputedStyle(block).opacity) > 0.5 && box(block).height > 0
    )
    const top = Math.min(...blocks.map((block) => box(block).top))
    return { bottom, top, width: box(guide).width, right: box(guide).right }
  })
}

for (const viewport of [
  { width: 360, height: 640 },
  { width: 390, height: 664 },
  { width: 1280, height: 800 },
] as const) {
  for (const path of ["/", "/pl/"] as const) {
    test(`the grown title stays above the content at ${viewport.width}×${viewport.height} (${path})`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport)
      await page.goto(withoutIntro(path))
      await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
      for (const id of ["structure", "components", "tokens"]) {
        await scrollTo(page, id)
        await expect(page.locator(`.ui-rail__stop[data-id="${id}"]`)).toHaveClass(/is-landed/)
        await expect(page.locator(".guide")).toHaveAttribute("data-step", "2")
        // The grown state is on show and at rest (the flap has landed).
        await expect(page.locator(".guide .ui-entrance__visual")).toHaveCount(0, {
          timeout: 6000,
        })
        const read = await corner(page)
        expect(read.bottom, `${id}: the title ends above the content`).toBeLessThanOrEqual(read.top)
        expect(read.right, `${id}: inside the screen`).toBeLessThanOrEqual(viewport.width)
      }
    })
  }
}

test("a ?copy= variant's title does not grow", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 })
  await page.goto(withoutIntro("/?copy=b"))
  await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
  await expect(title(page)).not.toHaveAttribute("data-grows", /.+/)
  const before = await title(page).textContent()
  await restAt(page, "structure")
  await expect.poll(() => said(page)).toBe(before)
  await page.keyboard.press("ArrowDown")
  await restAt(page, "tokens")
  await page.waitForTimeout(800)
  expect(await said(page)).toBe(before)
  await expect(title(page).locator(".grow")).toHaveCount(0)
})

test("the added words never start a line with a space", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await page.goto(withoutIntro("/pl/"))
  await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
  await scrollTo(page, "components")
  await expect(page.locator(".guide")).toHaveAttribute("data-step", "2")
  await expect(title(page).locator(".ui-entrance__visual")).toHaveCount(0, { timeout: 6000 })
  expect(await title(page).locator(".grow").textContent()).toBe("i z zasadami")
})

/** Waits for the page to draw `count` frames: what a scroll needs to be painted by the engine. */
async function frames(page: Page, count: number) {
  await page.evaluate(
    (n) =>
      new Promise<void>((done) => {
        const tick = (left: number) =>
          left === 0 ? done() : requestAnimationFrame(() => tick(left - 1))
        tick(n)
      }),
    count
  )
}

/**
 * The page has caught up with where it was scrolled: a frame has painted the new place, the glide
 * of a cut (`data-jump`, a CSS transition) is over, and no animation is running. It stands for the
 * fixed wait this replaced, which was the glide's length and a margin.
 */
async function settled(page: Page) {
  await frames(page, 2)
  await expect(page.locator("html")).not.toHaveAttribute("data-jump", /.*/)
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => null)))
  )
}

// The flight of each title between the middle and its corner keeps the box it has always had: it
// never goes left of the corner slot or off the screen, and it does not reflow on the way.
for (const viewport of [
  { width: 360, height: 640 },
  { width: 390, height: 664 },
  { width: 1280, height: 800 },
] as const) {
  for (const path of ["/", "/pl/"] as const) {
    test(`a title's flight keeps to the screen and does not reflow at ${viewport.width}×${viewport.height} (${path})`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport)
      await page.goto(withoutIntro(path))
      await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
      await page.mouse.move(viewport.width / 2, viewport.height / 2)
      const stops = await page.evaluate(() => {
        const data = JSON.parse(document.querySelector<HTMLElement>(".track")!.dataset.track!) as {
          stops: { id: string; travel: number; hold: number }[]
        }
        let end = 0
        return Object.fromEntries(
          data.stops.map((stop) => {
            const from = end + stop.travel
            end = from + stop.hold
            return [stop.id, { to: end, travel: stop.travel }]
          })
        )
      })
      const sample = () =>
        page.evaluate(() => {
          const guide = document.querySelector<HTMLElement>(".guide")!
          const box = guide.getBoundingClientRect()
          const visible =
            [...guide.querySelectorAll<HTMLElement>(".step .title")].find(
              (element) => element.getBoundingClientRect().height > 0
            ) ?? guide
          const line = parseFloat(getComputedStyle(visible).lineHeight) || 1
          const height = visible.getBoundingClientRect().height
          return {
            left: box.left,
            right: box.right,
            lines: Math.round(height / (line * (box.height / guide.offsetHeight))),
            arrive: Number(document.documentElement.style.getPropertyValue("--arrive")),
          }
        })
      const goto = (position: number) =>
        page.evaluate((screens) => {
          window.dispatchEvent(new Event("touchstart"))
          const track = document.querySelector<HTMLElement>(".track")!
          const top = track.getBoundingClientRect().top + window.scrollY
          window.scrollTo(
            0,
            top + screens * document.querySelector<HTMLElement>(".stage")!.offsetHeight
          )
        }, position)

      for (const [title, next] of [
        ["words-title", "words"],
        ["structure-title", "structure"],
        ["look-title", "tiles"],
      ] as const) {
        const from = stops[title]!.to
        const over = stops[next]!.travel * 0.4
        for (const direction of ["in", "out"] as const) {
          const steps = Array.from({ length: 21 }, (_, index) => index / 20)
          const order = direction === "in" ? steps : [...steps].reverse()
          await goto(from + (direction === "in" ? 0 : over))
          await settled(page)
          const rows: Awaited<ReturnType<typeof sample>>[] = []
          for (const f of order) {
            await goto(from + over * f)
            await frames(page, 2)
            rows.push(await sample())
          }
          const rest = rows.find((row) => row.arrive === 0)
          expect(rest, `${title} ${direction}: reaches the corner`).toBeDefined()
          for (const row of rows) {
            expect(
              row.left,
              `${title} ${direction}: not left of the corner slot`
            ).toBeGreaterThanOrEqual(Math.min(rest!.left, 20) - 0.5)
            expect(row.right, `${title} ${direction}: on the screen`).toBeLessThanOrEqual(
              viewport.width + 0.5
            )
          }
          // In flight (not at rest) the number of lines is the same throughout: no reflow.
          const flying = rows.filter((row) => row.arrive > 0.002)
          expect(
            new Set(flying.map((row) => row.lines)).size,
            `${title} ${direction}: one line count in flight`
          ).toBe(1)
        }
      }
    })
  }
}
