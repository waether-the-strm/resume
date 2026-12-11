import { expect, test, type Page } from "@playwright/test"

// Scenarios H (docs/spec/TEST-SCENARIOS.md): the guide leads (#207). Each of scenes 1 to 3 opens
// with an arrival, the scene's title alone in the middle; scrolling on hands it over to its
// corner and brings the content in. Where the reader rests on the arrivals and the other stops is
// scenarios G (scenarios-g.spec.ts); this file is what the arrival and the hand-over look like.
test.use({ contextOptions: { reducedMotion: "no-preference" } })

const viewports = [
  { width: 1280, height: 820 },
  { width: 390, height: 664 },
] as const

const scenes = [
  { stage: 1, id: "words-title", next: "words", title: "First, only words." },
  { stage: 2, id: "structure-title", next: "structure", title: "Same words, given places." },
  { stage: 3, id: "look-title", next: "tiles", title: "Now the look." },
] as const

interface Look {
  arrive: number
  messageOpacity: number
  veil: number
  rail: number
  blob: number
  guide: { x: number; y: number; width: number }
  t: string
}

async function look(page: Page): Promise<Look> {
  return page.evaluate(() => {
    const root = document.documentElement
    const box = document.querySelector(".guide")!.getBoundingClientRect()
    const opacity = (selector: string) => {
      const element = document.querySelector(selector)
      return element ? Number(getComputedStyle(element).opacity) : -1
    }
    return {
      arrive: Number(root.style.getPropertyValue("--arrive")),
      messageOpacity: opacity(".message"),
      veil: Number(getComputedStyle(document.querySelector(".stage")!, "::after").opacity),
      rail: opacity(".ui-rail"),
      blob: opacity(".blob"),
      guide: { x: box.left + box.width / 2, y: box.top + box.height / 2, width: box.width },
      t: (
        document.querySelector<HTMLElement>(".message")?.style.getPropertyValue("--t") ?? ""
      ).trim(),
    }
  })
}

/** Rests the page at a place in the track, in screens, and holds the settle off (a finger is down). */
async function at(page: Page, screens: number) {
  await page.evaluate((position) => {
    window.dispatchEvent(new Event("touchstart"))
    const track = document.querySelector<HTMLElement>(".track")!
    const top = track.getBoundingClientRect().top + window.scrollY
    window.scrollTo(0, top + position * document.querySelector<HTMLElement>(".stage")!.offsetHeight)
  }, screens)
  // The change of scene glides (700 ms); the reading is taken when it has.
  await page.waitForTimeout(900)
}

async function stops(page: Page) {
  return page.evaluate(() => {
    const data = JSON.parse(document.querySelector<HTMLElement>(".track")!.dataset.track!) as {
      stops: { id: string; travel: number; hold: number }[]
    }
    let end = 0
    return Object.fromEntries(
      data.stops.map((stop) => {
        const from = end + stop.travel
        end = from + stop.hold
        return [stop.id, { from, to: end, travel: stop.travel }]
      })
    )
  })
}

for (const viewport of viewports) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport })

    for (const scene of scenes) {
      test(`H1: ${scene.id}, the title alone, large and in the middle`, async ({ page }) => {
        await page.goto(`/?stage=${scene.stage}&t=0`)
        await expect(page.locator("html")).toHaveAttribute("data-tour", "moment")
        await expect(page.locator(".guide .step").nth(scene.stage - 1)).toContainText(scene.title)
        // The guide's module is fetched when the page starts on a moment, so the reading waits for it.
        await expect.poll(async () => (await look(page)).arrive).toBe(1)
        const arrival = await look(page)
        expect(arrival.messageOpacity, "the message waits").toBeLessThan(0.02)
        expect(arrival.veil, "the stage is veiled").toBeGreaterThan(0.5)
        // The rail and the blob follow with a short fade, so they are read when it has run.
        await expect
          .poll(async () => (await look(page)).rail, { message: "the rail is quiet" })
          .toBeLessThan(0.2)
        await expect
          .poll(async () => (await look(page)).blob, { message: "the blob is quiet" })
          .toBeLessThan(0.2)
        expect(Math.abs(arrival.guide.x - viewport.width / 2), "centred across").toBeLessThan(6)
        expect(Math.abs(arrival.guide.y - viewport.height / 2), "centred down").toBeLessThan(
          viewport.height * 0.12
        )
        // Large: the title is rendered big, and wider than the corner's label would be.
        expect(arrival.guide.width).toBeGreaterThan(viewport.width * 0.3)
        // The payoff is not part of an arrival: it hangs under the title in the corner, at the end.
        await expect(page.locator(".guide .pay")).toHaveCSS("opacity", "0")
      })

      test(`H1: the same scene a moment later is read, not an arrival (${scene.id})`, async ({
        page,
      }) => {
        await page.goto(`/?stage=${scene.stage}&t=0.1`)
        await expect(page.locator(".guide")).toHaveAttribute("data-step", String(scene.stage))
        const read = await look(page)
        expect(read.arrive).toBe(0)
        expect(read.messageOpacity).toBe(1)
        expect(read.veil).toBe(0)
        await expect.poll(async () => (await look(page)).rail).toBe(1)
        await expect.poll(async () => (await look(page)).blob).toBe(1)
        // The title is in its corner, small.
        expect(read.guide.x).toBeLessThan(viewport.width * 0.5)
        expect(read.guide.y).toBeLessThan(80)
      })
    }

    test("H2: the first 40 % of the travel hands the title over, and the scene's t waits", async ({
      page,
    }) => {
      await page.goto("/")
      await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
      const stop = await stops(page)
      const title = stop["structure-title"]!
      const next = stop["structure"]!
      const over = next.travel * 0.4
      const rows: { f: number; look: Look }[] = []
      for (const f of [0, 0.25, 0.5, 0.75, 1]) {
        await at(page, title.to + over * f)
        rows.push({ f, look: await look(page) })
      }
      const arrive = rows.map((row) => row.look.arrive)
      expect(arrive[0]).toBe(1)
      expect(arrive.at(-1)).toBe(0)
      for (let index = 1; index < arrive.length; index++) {
        expect(arrive[index]!, `arrive keeps falling at ${rows[index]!.f}`).toBeLessThan(
          arrive[index - 1]!
        )
      }
      // The title travels from the middle to the corner and the content comes in as it goes.
      const x = rows.map((row) => row.look.guide.x)
      expect(x[0]!).toBeGreaterThan(x[2]!)
      expect(x[2]!).toBeGreaterThan(x[4]!)
      const opacity = rows.map((row) => row.look.messageOpacity)
      expect(opacity[0]).toBeLessThan(0.02)
      expect(opacity.at(-1)).toBe(1)
      expect(opacity[2]!).toBeGreaterThanOrEqual(opacity[1]!)
      // `t` stays at 0 through the hand-over, and moves after it.
      for (const row of rows) expect(Number(row.look.t), `t at ${row.f}`).toBe(0)
      await at(page, title.to + over + next.travel * 0.3)
      expect(Number((await look(page)).t)).toBeGreaterThan(0)
      // Back up, it is the same function the other way.
      await at(page, title.to + over * 0.5)
      expect((await look(page)).arrive).toBeCloseTo(rows[2]!.look.arrive, 2)
    })

    test("H3: the title enters with a split-flap, announced as its final text, once", async ({
      page,
    }) => {
      await page.goto("/")
      await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
      const stop = await stops(page)
      const mid = (stop["structure-title"]!.from + stop["structure-title"]!.to) / 2
      await page.evaluate(() => window.dispatchEvent(new Event("touchstart")))
      // Jump to the arrival and watch the title as it flips.
      await page.evaluate((position) => {
        const track = document.querySelector<HTMLElement>(".track")!
        const top = track.getBoundingClientRect().top + window.scrollY
        window.scrollTo(
          0,
          top + position * document.querySelector<HTMLElement>(".stage")!.offsetHeight
        )
      }, mid)
      const title = page.locator('.guide .step[data-for="2"] .title')
      const visual = title.locator(".ui-entrance__visual")
      await expect(visual).toHaveCount(1)
      await expect(visual).toHaveAttribute("aria-hidden", "true")
      // The final text is there for assistive technology while it flips.
      await expect(title.locator(".ui-entrance__text")).toHaveText("Same words, given places.")
      // It lands, and the element is plain text again: no second entrance on its own.
      await expect(visual).toHaveCount(0, { timeout: 5000 })
      await expect(title).toHaveText("Same words, given places.")
      await page.waitForTimeout(600)
      await expect(visual).toHaveCount(0)
    })
  })
}

test("H4: reduced motion keeps the still page: no guide, no veil, no flap", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" })
  const page = await context.newPage()
  for (const url of ["/", "/?stage=2&t=0"]) {
    await page.goto(url)
    await expect(page.locator("html")).not.toHaveAttribute("data-tour")
    await expect(page.locator(".guide")).toBeHidden()
    expect(
      await page.evaluate(
        () => getComputedStyle(document.querySelector(".stage")!, "::after").content
      )
    ).toBe("none")
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).opacity)).toBe("1")
    await expect(page.locator(".message")).toHaveCSS("opacity", "1")
    await expect(page.locator(".ui-entrance__visual")).toHaveCount(0)
    // The titles are in the HTML, in place, for the reader who has no guide.
    await expect(page.locator(".guide .title")).toHaveText([
      "First, only words.",
      "Same words, given places.",
      "Now the look.",
    ])
  }
  await context.close()
})

test("H4: without JavaScript the titles are in the page and nothing of the arrival applies", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto("/")
  await expect(page.locator(".guide")).toBeHidden()
  await expect(page.locator(".message")).toHaveCSS("opacity", "1")
  await expect(page.locator(".guide .title")).toHaveCount(3)
  await context.close()
})
