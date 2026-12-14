import { expect, test, type Page } from "@playwright/test"
import { touchSwipe } from "../rest.ts"

// The opening question (#236): the page starts with it, the first input lands it, the next one
// lets it go and the tour takes its first step, and a full scroll back to the top brings it back.
// Motion is allowed here: it is the tour that shows the intro. Under reduced motion (the other
// specs' default) and without JavaScript there is no intro, only the finished page.
test.use({ contextOptions: { reducedMotion: "no-preference" } })

const html = (page: Page) => page.locator("html")
const intro = (page: Page) => page.locator(".intro")
const keys = (page: Page) => page.locator(".ui-keys")
const scrollY = (page: Page) => page.evaluate(() => window.scrollY)

/** Collects console errors and uncaught exceptions; the test asks for them at its end. */
function watchErrors(page: Page) {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })
  return errors
}

async function open(page: Page, path = "/") {
  await page.goto(path)
  await expect(html(page)).toHaveAttribute("data-tour", "on")
  await expect(intro(page)).toBeVisible()
}

/** The first input lands the intro: the whole question, the sky and the keys stand. */
async function land(page: Page) {
  await page.keyboard.press("ArrowDown")
  await expect(html(page)).toHaveAttribute("data-intro", "ready")
}

test.describe("at 1280", () => {
  test.use({ viewport: { width: 1280, height: 820 } })

  test("it is on the first frame, and the page behind waits", async ({ page }) => {
    const errors = watchErrors(page)
    await open(page)
    await expect(html(page)).toHaveAttribute("data-intro", "playing")
    // The blob, the rail, the guide and the keys are not shown while it asks.
    await expect(page.locator(".ui-blob")).toBeHidden()
    await expect(page.locator(".ui-rail")).toBeHidden()
    await expect(page.locator(".guide")).toBeHidden()
    await expect(page.locator(".message")).toBeHidden()
    expect(await keys(page).evaluate((el) => getComputedStyle(el).opacity)).toBe("0")
    // The question is split-flapped in; the entrance keeps its final text for a reader.
    await expect(page.locator(".intro__question")).toHaveText("How to build a website?")
    expect(await scrollY(page)).toBe(0)
    expect(errors).toEqual([])
  })

  test("the sky is the same every time, and one star in 13 is the accent", async ({ page }) => {
    await open(page)
    const sky = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>(".intro__star")].map(
          (star) => `${star.style.cssText}|${star.classList.contains("is-accent")}`
        )
      )
    const first = await sky()
    expect(first.length).toBe(64)
    expect(first.filter((star) => star.endsWith("|true")).length).toBe(Math.ceil(64 / 13))
    expect(first.every((star, i) => star.endsWith("|true") === (i % 13 === 0))).toBe(true)
    await page.reload()
    await expect(intro(page)).toBeVisible()
    expect(await sky()).toEqual(first)
  })

  test("the first input lands it, the next lets it go and the tour steps once", async ({
    page,
  }) => {
    const errors = watchErrors(page)
    await open(page)
    await land(page)
    // Landed at once: all three lines, the sky, the podium centred under the invitation, ▾ calling.
    await expect(page.locator(".intro__line").nth(0)).toHaveText(
      "There may be as many ways as there are stars in the sky."
    )
    await expect(page.locator(".intro__invite")).toHaveText(
      "Scroll to the end, and I'll show you how we could build one together."
    )
    await expect(page.locator(".intro")).toHaveClass(/has-stars/)
    await expect(keys(page)).toHaveClass(/is-podium/)
    await expect(keys(page)).toHaveClass(/is-calling/)
    const [podium, invite] = await Promise.all([
      keys(page).boundingBox(),
      page.locator(".intro__invite").boundingBox(),
    ])
    expect(podium && invite).toBeTruthy()
    expect(podium!.y).toBeGreaterThan(invite!.y + invite!.height)
    // The keys rise into place (a third of a second): centred once they have.
    await expect
      .poll(async () => {
        const box = await keys(page).boundingBox()
        return Math.abs(box!.x + box!.width / 2 - 640)
      })
      .toBeLessThan(2)
    expect(await scrollY(page)).toBe(0)

    // The next input lets it go.
    await page.keyboard.press("ArrowDown")
    await expect(html(page)).toHaveAttribute("data-intro", "leaving")
    await expect(html(page)).not.toHaveAttribute("data-intro", /./, { timeout: 4000 })
    await expect(intro(page)).toBeHidden()
    // The blob and the rail are in, the keys are the column in the corner, and the tour stepped.
    await expect(page.locator(".ui-blob")).toBeVisible()
    await expect(page.locator(".ui-rail")).toBeVisible()
    await expect(keys(page)).not.toHaveClass(/is-podium/)
    await expect(keys(page)).toBeVisible()
    await expect
      .poll(() => keys(page).evaluate((el) => innerWidth - el.getBoundingClientRect().right))
      .toBe(40)
    await expect.poll(() => scrollY(page)).toBeGreaterThan(0)
    expect(errors).toEqual([])
  })

  test("a held key lands it once and does not leave", async ({ page }) => {
    await open(page)
    await page.keyboard.down("ArrowDown")
    for (let i = 0; i < 5; i++) await page.keyboard.down("ArrowDown")
    await page.keyboard.up("ArrowDown")
    await expect(html(page)).toHaveAttribute("data-intro", "ready")
    await page.waitForTimeout(600)
    await expect(html(page)).toHaveAttribute("data-intro", "ready")
  })

  test("the wheel lands it, then lets it go; one wheel's inertia is one gesture", async ({
    page,
  }) => {
    await open(page)
    await page.mouse.move(640, 400)
    await page.mouse.wheel(0, 120)
    await expect(html(page)).toHaveAttribute("data-intro", "ready")
    await page.mouse.wheel(0, 40)
    await page.mouse.wheel(0, 40)
    await expect(html(page)).toHaveAttribute("data-intro", "ready")
    await page.waitForTimeout(600)
    await page.mouse.wheel(0, 120)
    await expect(html(page)).toHaveAttribute("data-intro", "leaving")
    expect(await scrollY(page)).toBe(0)
  })

  test("tapping ▾ twice is the same two gestures; up does not let it go", async ({ page }) => {
    await open(page)
    await keys(page).locator(".ui-keys__key--down").click({ force: true })
    await expect(html(page)).toHaveAttribute("data-intro", "ready")
    await page.keyboard.press("ArrowUp")
    await page.waitForTimeout(600)
    await expect(html(page)).toHaveAttribute("data-intro", "ready")
    await keys(page).locator(".ui-keys__key--down").click()
    await expect(html(page)).toHaveAttribute("data-intro", "leaving")
  })

  test("a full scroll back to the very top brings it back, landed", async ({ page }) => {
    const errors = watchErrors(page)
    await open(page)
    await land(page)
    await page.keyboard.press("ArrowDown")
    await expect(html(page)).not.toHaveAttribute("data-intro", /./, { timeout: 4000 })
    await expect.poll(() => scrollY(page)).toBeGreaterThan(0)
    // Let the first step come to rest, then go home.
    await page.waitForTimeout(1200)
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(html(page)).toHaveAttribute("data-intro", "ready")
    await expect(intro(page)).toBeVisible()
    // Landed: no replay of the flap, the whole question stands, the keys are the podium again.
    await expect(page.locator(".ui-entrance__visual")).toHaveCount(0)
    await expect(page.locator(".intro__question")).toHaveText("How to build a website?")
    await expect(keys(page)).toHaveClass(/is-podium/)
    await expect(page.locator(".ui-blob")).toBeHidden()
    // And it lets go again the same way.
    await page.keyboard.press("ArrowDown")
    await expect(html(page)).not.toHaveAttribute("data-intro", /./, { timeout: 4000 })
    await expect.poll(() => scrollY(page)).toBeGreaterThan(0)
    expect(errors).toEqual([])
  })

  test("one step back up from title 0 lands on the intro, never on an empty page", async ({
    page,
  }) => {
    const errors = watchErrors(page)
    await open(page)
    await land(page)
    await page.keyboard.press("ArrowDown")
    await expect(html(page)).not.toHaveAttribute("data-intro", /./, { timeout: 4000 })
    // Title 0 stands, and the equation has drawn nothing (no seed, no line) beside it.
    await expect(page.locator(".guide")).toHaveAttribute("data-step", "zero", { timeout: 4000 })
    await expect(page.locator(".equation .seed, .equation .glint")).toHaveCount(0)
    await expect(page.locator(".equation")).not.toHaveAttribute("data-line", /.*/)
    await page.waitForTimeout(1200)
    const stepped = await scrollY(page)
    expect(stepped).toBeGreaterThan(0)
    // One step back: the first stop rests a few px down, not at 0, and the intro comes back there.
    await page.keyboard.press("ArrowUp")
    await expect(html(page)).toHaveAttribute("data-intro", "ready", { timeout: 4000 })
    await expect(intro(page)).toBeVisible()
    expect(await scrollY(page)).toBeLessThan(stepped)
    expect(await scrollY(page)).toBeGreaterThan(0)
    await expect(page.locator(".intro__question")).toHaveText("How to build a website?")
    await expect(page.locator(".equation")).toBeHidden()
    // And it lets go again the same way: title 0 follows.
    await page.keyboard.press("ArrowDown")
    await expect(html(page)).not.toHaveAttribute("data-intro", /./, { timeout: 4000 })
    await expect(page.locator(".guide")).toHaveAttribute("data-step", "zero", { timeout: 4000 })
    expect(errors).toEqual([])
  })

  test("a page that moves by other means (a scrollbar, a link) drops it without a word", async ({
    page,
  }) => {
    await open(page)
    await page.evaluate(() => window.scrollTo(0, 600))
    await expect(html(page)).not.toHaveAttribute("data-intro", /./)
    await expect(intro(page)).toBeHidden()
    await expect(page.locator(".ui-blob")).toBeVisible()
  })

  test("no intro on a moment frozen by the address, on a deep link, or in Polish copy it speaks Polish", async ({
    page,
  }) => {
    await page.goto("/?stage=1&t=0.5")
    await expect(html(page)).toHaveAttribute("data-tour", "moment")
    await expect(html(page)).not.toHaveAttribute("data-intro", /./)
    await expect(page.locator(".intro")).toHaveCount(0)
    await page.goto("/#jan")
    await expect(html(page)).not.toHaveAttribute("data-intro", /./)
    await page.goto("/pl/")
    await expect(intro(page)).toBeVisible()
    await expect(page.locator(".intro__question")).toHaveText("Jak zbudować stronę internetową?")
  })

  test("the feedback bar of a later visit waits behind it, then stands clear of the keys, the blob and the rail", async ({
    page,
  }) => {
    // A later visit, with the bar left in the bottom right corner: where the keys and the blob
    // will be once the intro has let go, not where they are while it stands.
    await page.addInitScript(() => {
      localStorage.setItem("strm.testing.on", "1")
      localStorage.setItem("strm.testing.welcomed", "1")
      localStorage.setItem("strm.testing.unlocked", "1")
      localStorage.setItem("strm.testing.place", "1150,740")
    })
    await open(page, "/?test")
    await expect(page.locator("[data-testing='bar']")).toBeHidden()
    await land(page)
    await page.keyboard.press("ArrowDown")
    await expect(html(page)).not.toHaveAttribute("data-intro", /./, { timeout: 4000 })
    await expect(page.locator("[data-testing='bar']")).toBeVisible()
    await page.waitForTimeout(800)
    const apart = await page.evaluate(() => {
      const rect = (el: Element) => el.getBoundingClientRect()
      const bar = rect(document.querySelector("[data-testing='bar']")!)
      return [".ui-keys", ".ui-blob", ".ui-rail"].map((selector) => {
        const other = rect(document.querySelector(selector)!)
        return {
          selector,
          apart:
            bar.right <= other.left ||
            bar.left >= other.right ||
            bar.bottom <= other.top ||
            bar.top >= other.bottom,
        }
      })
    })
    expect(apart.filter((item) => !item.apart)).toEqual([])
  })

  test("the intro's own words are not in the page's document", async ({ request }) => {
    const document = await (await request.get("/")).text()
    expect(document).not.toContain("How to build a website?")
    expect(document).not.toContain("as many ways as there are stars")
  })
})

test.describe("at 390, a touch screen", () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })

  test("it stands with the column, a tap on ▾ lands it and lets it go", async ({ page }) => {
    const errors = watchErrors(page)
    await open(page)
    await expect(page.locator(".intro__star")).toHaveCount(34)
    // The keys come in with the last line: until then a tap on the paper is the first input.
    await page.touchscreen.tap(195, 300)
    await expect(html(page)).toHaveAttribute("data-intro", "ready")
    await expect(keys(page)).not.toHaveClass(/is-podium/)
    await expect(page.locator(".ui-keys__key--left")).toHaveCount(0)
    await expect
      .poll(async () => {
        const [box, line] = await Promise.all([
          keys(page).boundingBox(),
          page.locator(".intro__invite").boundingBox(),
        ])
        return Math.abs(box!.x + box!.width / 2 - 195) < 2 && box!.y > line!.y + line!.height
      })
      .toBe(true)
    await keys(page).locator(".ui-keys__key--down").tap()
    await expect(html(page)).not.toHaveAttribute("data-intro", /./, { timeout: 4000 })
    await expect(page.locator(".ui-blob")).toBeVisible()
    expect(errors).toEqual([])
  })

  test("a swipe up lands it, and the next swipe lets it go", async ({ page }) => {
    await open(page)
    // A trail of touch events, the repo's one real swipe (rest.ts): `Input.synthesizeScrollGesture`
    // stops on a page whose stage does not scroll, and on the Linux runner it never reaches the
    // page's touch handlers at all (it passed on a Mac and failed in CI: "ready" only came from
    // the intro's own 4.9 s timer).
    const swipe = () => touchSwipe(page, 260)
    await swipe()
    // Short on purpose: the intro's own timer lands it by itself at 4.9 s, which must not pass.
    await expect(html(page)).toHaveAttribute("data-intro", "ready", { timeout: 2500 })
    await page.waitForTimeout(600)
    await swipe()
    await expect(html(page)).toHaveAttribute("data-intro", /leaving|^$/)
    await expect(html(page)).not.toHaveAttribute("data-intro", /./, { timeout: 4000 })
  })
})

test.describe("reduced motion, and no JavaScript", () => {
  test.use({
    viewport: { width: 1280, height: 820 },
    contextOptions: { reducedMotion: "reduce" },
  })

  test("reduced motion keeps the finished page: no intro, nothing hidden", async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto("/")
    await expect(html(page)).not.toHaveAttribute("data-intro", /./)
    await expect(html(page)).not.toHaveAttribute("data-tour", /./)
    await expect(page.locator(".intro")).toHaveCount(0)
    await expect(page.locator(".message")).toBeVisible()
    expect(errors).toEqual([])
  })

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false, contextOptions: { reducedMotion: "no-preference" } })

    test("there is no intro: the finished page", async ({ page }) => {
      await page.goto("/")
      await expect(html(page)).not.toHaveAttribute("data-intro", /./)
      await expect(page.locator(".intro")).toHaveCount(0)
      await expect(page.locator(".message")).toBeVisible()
    })
  })
})
