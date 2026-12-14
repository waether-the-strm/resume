import { expect, test, type Page } from "@playwright/test"
import { withoutIntro } from "../intro.ts"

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
  { stage: 3, id: "look-title", next: "tiles", title: "Let's take a look." },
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
      // The left edge, not the centre: the box is wider at rest in the corner (the dot after the
      // number adds to it), so on a phone, where the title nearly fills the width, its centre can
      // sit a fraction of a pixel right of where it was in flight while its edge has moved left.
      const x = rows.map((row) => row.look.guide.x - row.look.guide.width / 2)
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

/** Records, once a frame, which title the guide says and where it stands, until `stop()` is called. */
async function record(page: Page) {
  await page.evaluate(() => {
    const frames: {
      t: number
      step: string
      leaving: boolean
      scroll: number
      visuals: number
      x: number
      y: number
      width: number
    }[] = []
    let on = true
    const guide = document.querySelector<HTMLElement>(".guide")!
    const tick = () => {
      const box = guide.getBoundingClientRect()
      frames.push({
        t: performance.now(),
        step: guide.dataset["step"] ?? "",
        leaving: guide.hasAttribute("data-leaving"),
        scroll: window.scrollY,
        visuals: document.querySelectorAll(".ui-entrance__visual").length,
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
        width: box.width,
      })
      if (on) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    Object.assign(window, {
      stopRecording: () => {
        on = false
        return frames
      },
    })
  })
  return async () =>
    page.evaluate(() =>
      (window as unknown as { stopRecording(): unknown[] }).stopRecording()
    ) as Promise<
      {
        t: number
        step: string
        leaving: boolean
        scroll: number
        visuals: number
        x: number
        y: number
        width: number
      }[]
    >
}

/** Waits until the page has stopped scrolling. */
async function rested(page: Page) {
  let last = -1
  let same = 0
  while (same < 8) {
    await page.waitForTimeout(50)
    const now = await page.evaluate(() => window.scrollY)
    same = now === last ? same + 1 : 0
    last = now
  }
}

test.describe("1280×820, the hand-over in time and the titles on a jump", () => {
  test.use({ viewport: { width: 1280, height: 820 } })

  test("H5: a wheel notch moves the title over several frames, not in one", async ({ page }) => {
    await page.goto("/")
    await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
    // At the end of the structure title's hold: the next 100 px of wheel are the hand-over.
    await at(page, (await stops(page))["structure-title"]!.to)
    await expect.poll(async () => (await look(page)).arrive).toBe(1)
    await page.mouse.move(640, 400)
    const stop = await record(page)
    const start = await look(page)
    await page.mouse.wheel(0, 100)
    await page.waitForTimeout(1500)
    const frames = await stop()
    const end = await look(page)
    expect(end.arrive, "the notch is most of the hand-over").toBeLessThan(0.2)
    const total = Math.hypot(end.guide.x - start.guide.x, end.guide.y - start.guide.y)
    expect(total, "the title left the middle").toBeGreaterThan(150)
    // Time, not frames: a slow runner drops frames, and a glide still takes as long.
    const from = (frame: { x: number; y: number }) =>
      Math.hypot(frame.x - start.guide.x, frame.y - start.guide.y)
    const first = frames.find((frame) => from(frame) > 1)!
    const almost = frames.find((frame) => from(frame) >= total * 0.95)!
    expect(first, "the title moved").toBeDefined()
    expect(almost, "and arrived").toBeDefined()
    expect(
      almost.t - first.t,
      "it takes a good while to get there (a cut would be one frame)"
    ).toBeGreaterThan(150)
    // Its speed never carries a quarter of the way in a frame's time (16.7 ms).
    const speeds = frames.map((frame, index) =>
      index === 0
        ? 0
        : (Math.hypot(frame.x - frames[index - 1]!.x, frame.y - frames[index - 1]!.y) /
            Math.max(1, frame.t - frames[index - 1]!.t)) *
          16.7
    )
    expect(Math.max(...speeds), "no frame carries a quarter of the way").toBeLessThan(total * 0.25)
  })

  test("H5: a finger or a trackpad stays scroll-linked, with no glide on top", async ({ page }) => {
    await page.goto("/")
    await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
    await at(page, (await stops(page))["structure-title"]!.to)
    await expect.poll(async () => (await look(page)).arrive).toBe(1)
    await page.mouse.move(640, 400)
    for (let step = 0; step < 5; step++) {
      await page.mouse.wheel(0, 12)
      await page.waitForTimeout(40)
      await expect(page.locator("html")).not.toHaveAttribute("data-jump")
    }
    expect((await look(page)).arrive).toBeLessThan(1)
  })

  for (const to of [
    { id: "look-title", step: "3", title: "Let's take a look." },
    { id: "structure-title", step: "2", title: "Same words, given places." },
  ]) {
    test(`H6: a rail jump from the equation to ${to.id} says only its title`, async ({ page }) => {
      await page.goto(withoutIntro("/"))
      await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
      await page.locator('.ui-rail__stop[data-id="equation"]').click()
      await rested(page)
      const stop = await record(page)
      await page.locator(`.ui-rail__stop[data-id="${to.id}"]`).click()
      await rested(page)
      await page.waitForTimeout(200)
      const frames = await stop()
      const said = new Set(frames.map((frame) => frame.step))
      // The rail's click lands on `equation`, where title 0 stands in the corner (`zero`), then none
      // (`0`) while it crosses the scenes; only the destination's title is said.
      expect(
        [...said].filter((step) => step !== "0" && step !== "zero"),
        "no title of a scene on the way"
      ).toEqual([to.step])
      // Where the page comes to rest, the title is already there: said, not leaving, not empty.
      const final = frames.at(-1)!.scroll
      const landed = frames.findIndex((frame, index) =>
        frames.slice(index, index + 8).every((next) => next.scroll === final)
      )
      expect(landed).toBeGreaterThan(0)
      expect(frames[landed]!.step, "the title is said when the page lands").toBe(to.step)
      expect(frames[landed]!.leaving).toBe(false)
      const title = page.locator(`.guide .step[data-for="${to.step}"] .title`)
      await expect(title).toContainText(to.title)
      await expect(title).toBeVisible()
    })
  }

  test("H6: from a title in the corner, the jump says the destination's alone", async ({
    page,
  }) => {
    await page.goto(withoutIntro("/"))
    await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
    await page.locator('.ui-rail__stop[data-id="words-title"]').click()
    await rested(page)
    await expect(page.locator(".guide")).toHaveAttribute("data-step", "1")
    const stop = await record(page)
    await page.locator('.ui-rail__stop[data-id="look-title"]').click()
    await rested(page)
    await page.waitForTimeout(200)
    const frames = await stop()
    const said = new Set(frames.map((frame) => frame.step))
    expect(said.has("2"), "no title of a scene on the way").toBe(false)
    expect(frames.at(-1)!.step).toBe("3")
  })

  test("H7: reduced motion chosen during the tour does not flap", async ({ page }) => {
    await page.goto(withoutIntro("/"))
    await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
    await page.evaluate(() => document.documentElement.setAttribute("data-motion", "reduced"))
    const stop = await record(page)
    await page.locator('.ui-rail__stop[data-id="structure-title"]').click()
    await expect(page.locator(".guide")).toHaveAttribute("data-step", "2")
    await rested(page)
    const frames = await stop()
    expect(Math.max(...frames.map((frame) => frame.visuals)), "nothing flipped").toBe(0)
    await expect(page.locator('.guide .step[data-for="2"] .title')).toHaveText(
      "Same words, given places."
    )
  })
})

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
      "Let's take a look.",
      "Before I start, I like to ask myself a few questions:",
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
  await expect(page.locator(".guide .title")).toHaveCount(4)
  await context.close()
})
