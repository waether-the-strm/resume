import { expect, test, type Page } from "@playwright/test"
import { withoutIntro } from "../intro.ts"

// Round 3 of the opening (#246): the equation's layout and rhythm. The answers stand a little in
// from their questions, each question with its answer is a block set off from the next, an answer
// enters after its question has been read (and leaves with it), and the line begins only after
// title 0 has gone. Reduced motion has no wait.
test.use({ contextOptions: { reducedMotion: "no-preference" } })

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

async function open(page: Page, path: string) {
  await page.goto(withoutIntro(path))
  await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
}

const sizes = [
  { name: "1280", width: 1280, height: 800 },
  { name: "390", width: 390, height: 844 },
] as const

for (const size of sizes) {
  for (const path of ["/", "/pl/"]) {
    test.describe(`the equation's layout at ${size.name}, ${path}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } })

      test("answers stand in under their question; blocks are set off from each other", async ({
        page,
      }) => {
        await open(page, path)
        await rest(page, "who")
        await expect(page.locator(".equation")).toHaveAttribute("data-sentences", "")
        // The answers have come in (they wait for their questions).
        await expect
          .poll(() =>
            page.evaluate(() =>
              [...document.querySelectorAll(".equation .above .a")].map(
                (a) => getComputedStyle(a).opacity
              )
            )
          )
          .toEqual(["1", "1", "1"])
        const blocks = await page.evaluate(() => {
          const ch = (() => {
            const probe = document.createElement("span")
            probe.style.cssText = "position:absolute;width:1ch;height:1px;visibility:hidden"
            document.querySelector(".equation")!.append(probe)
            const width = probe.getBoundingClientRect().width
            probe.remove()
            return width
          })()
          const rows = [...document.querySelectorAll<HTMLElement>(".equation .above .row")]
          return {
            ch,
            rows: rows.map((row) => {
              const q = row.querySelector<HTMLElement>(".q")!.getBoundingClientRect()
              // The text of the answer, past the indent: the visible part of its wrapper.
              const a = row
                .querySelector<HTMLElement>(".a > :not([hidden])")!
                .getBoundingClientRect()
              return {
                qLeft: q.left,
                qBottom: q.bottom,
                qTop: q.top,
                aLeft: a.left,
                aTop: a.top,
                aBottom: a.bottom,
              }
            }),
          }
        })
        expect(blocks.rows).toHaveLength(3)
        blocks.rows.forEach((row, index) => {
          const indent = row.aLeft - row.qLeft
          expect(indent, `answer ${index} is indented under its question`).toBeGreaterThan(0)
          // Two to four characters of the mono voice (a little slack for rounding).
          expect(indent / blocks.ch, `indent ${index} in characters`).toBeGreaterThanOrEqual(1.9)
          expect(indent / blocks.ch, `indent ${index} in characters`).toBeLessThanOrEqual(4.1)
          const within = row.aTop - row.qBottom
          const next = blocks.rows[index + 1]
          if (next) {
            const between = next.qTop - row.aBottom
            expect(between, `block ${index} to ${index + 1}`).toBeGreaterThan(within + 6)
          }
        })

        // The signs: the blocks are still set off from each other.
        await rest(page, "equation")
        await expect(page.locator(".equation")).not.toHaveAttribute("data-sentences", /.*/)
        await page.waitForTimeout(1500)
        const signs = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>(".equation .above .q")].map((q) => ({
            top: q.getBoundingClientRect().top,
            bottom: q.getBoundingClientRect().bottom,
          }))
        )
        expect(signs[1]!.top - signs[0]!.bottom).toBeGreaterThan(6)
        expect(signs[2]!.top - signs[1]!.bottom).toBeGreaterThan(6)
      })
    })
  }
}

test.describe("the line begins after title 0", () => {
  test("title 0 stands alone, the line is closed, and it grows once the title has gone", async ({
    page,
  }) => {
    await open(page, "/")
    await rest(page, "how-title")
    await expect(page.locator(".guide")).toHaveAttribute("data-step", "zero")
    const equation = page.locator(".equation")
    await expect(equation).not.toHaveAttribute("data-line", /.*/)
    expect(await equation.locator(".line").evaluate((l) => getComputedStyle(l).clipPath)).toBe(
      "inset(-30px 50%)"
    )
    await expect(equation.locator(".seed, .glint")).toHaveCount(0)
    await rest(page, "what")
    await expect(equation).toHaveAttribute("data-line", "")
    await expect
      .poll(() => equation.locator(".line").evaluate((l) => getComputedStyle(l).clipPath))
      .toBe("inset(-30px)")
  })
})

/** Opacity of a question and of its answer, sampled every frame with a time. */
async function sample(page: Page, row: number) {
  return page.evaluate(
    (index) =>
      new Promise<{ q: [number, number][]; a: [number, number][] }>((resolve) => {
        const el = document.querySelectorAll<HTMLElement>(".equation .above .row")[index]!
        const q = el.querySelector<HTMLElement>(".q")!
        const a = el.querySelector<HTMLElement>(".a")!
        const start = performance.now()
        const out = { q: [] as [number, number][], a: [] as [number, number][] }
        const tick = () => {
          const now = performance.now() - start
          out.q.push([
            now,
            Number(getComputedStyle(q).opacity) * Number(getComputedStyle(el).opacity),
          ])
          out.a.push([
            now,
            Number(getComputedStyle(a).opacity) * Number(getComputedStyle(el).opacity),
          ])
          if (now < 2200) requestAnimationFrame(tick)
          else resolve(out)
        }
        requestAnimationFrame(tick)
      }),
    row
  )
}
const firstAt = (points: [number, number][], test: (v: number) => boolean) =>
  points.find(([, value]) => test(value))?.[0] ?? Number.POSITIVE_INFINITY

test.describe("the entrance rhythm", () => {
  test("entering: the question first, a pause, then its answer; leaving: together, no wait", async ({
    page,
  }) => {
    await open(page, "/")
    await rest(page, "how-title")
    await page.waitForTimeout(600)

    // Entering the stop `what` scrolling forward.
    const entering = sample(page, 0)
    await rest(page, "what")
    const enter = await entering
    const questionIn = firstAt(enter.q, (v) => v >= 0.9)
    const answerIn = firstAt(enter.a, (v) => v >= 0.05)
    expect(questionIn, "the question appears").toBeLessThan(1000)
    expect(answerIn - questionIn, "the answer waits for the question to be read").toBeGreaterThan(
      200
    )
    expect(answerIn, "the answer does come").toBeLessThan(1800)
    // The wait is a motion token, in the page's own numbers: the question's fade plus a pause.
    const wait = await page.evaluate(() => {
      const probe = document.createElement("span")
      probe.style.animationDelay = "var(--equation-answer-wait)"
      document.body.append(probe)
      const value = getComputedStyle(probe).animationDelay
      probe.remove()
      return value
    })
    expect(parseFloat(wait)).toBeGreaterThan(0)

    // Leaving the stop scrolling back: no delay, everything goes together.
    await page.waitForTimeout(1500)
    expect(
      await page
        .locator(".equation .above .row .a")
        .first()
        .evaluate((a) => getComputedStyle(a).opacity)
    ).toBe("1")
    const leaving = sample(page, 0)
    await rest(page, "how-title")
    const leave = await leaving
    const questionOut = firstAt(leave.q, (v) => v <= 0.5)
    const answerOut = firstAt(leave.a, (v) => v <= 0.5)
    expect(questionOut).toBeLessThan(700)
    expect(answerOut).toBeLessThan(700)
    expect(Math.abs(answerOut - questionOut), "they leave together").toBeLessThan(200)
    const delay = await page
      .locator(".equation .above .row .a")
      .first()
      .evaluate((a) => ({
        name: a.getAttribute("data-melt"),
        delay: getComputedStyle(a).animationDelay,
      }))
    expect(delay).toEqual({ name: "out", delay: "0s" })
  })

  test("landing on a state (no scroll) has no wait", async ({ page }) => {
    await page.goto("/?stage=0&t=0.3")
    const a = page.locator(".equation .above .row .a").first()
    await expect(a).not.toHaveAttribute("data-wait", "1")
    expect(await a.evaluate((el) => getComputedStyle(el).animationDelay)).toBe("0s")
  })

  test.describe("reduced motion", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } })

    test("no tour, no wait: the final state at once", async ({ page }) => {
      await page.goto("/")
      await expect(page.locator("html")).not.toHaveAttribute("data-tour", /.*/)
      const wait = await page.evaluate(() => {
        const probe = document.createElement("span")
        probe.style.animationDelay = "var(--equation-answer-wait)"
        document.body.append(probe)
        const value = getComputedStyle(probe).animationDelay
        probe.remove()
        return value
      })
      expect(wait).toBe("0s")
      await expect(page.locator(".equation .a-n").first()).not.toHaveAttribute("hidden", /.*/)
    })
  })
})
