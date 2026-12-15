import { expect, test, type Page } from "@playwright/test"
import { withoutIntro } from "../intro.ts"

// The arrow keys in the corner, the rail's axis and the tldr double arrow (#235). The tour is
// what shows them, so motion is allowed here.
test.use({ contextOptions: { reducedMotion: "no-preference" } })

async function tourOn(page: Page, path = "/") {
  await page.goto(withoutIntro(path))
  await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
  await expect(page.locator(".ui-keys")).toBeVisible()
}

// A key stays lit for a fifth of a second, shorter than the polling of an assertion. So a
// watcher records every time the class goes on, and the test asks it afterwards.
async function watchLit(page: Page) {
  await page.evaluate(() => {
    const seen: Record<string, number> = { up: 0, down: 0 }
    ;(window as unknown as { lit: typeof seen }).lit = seen
    for (const name of ["up", "down"]) {
      const key = document.querySelector(`.ui-keys__key--${name}`)!
      new MutationObserver(() => {
        if (key.classList.contains("is-pressed")) seen[name]!++
      }).observe(key, { attributes: true, attributeFilter: ["class"] })
    }
  })
}
const lit = (page: Page, name: "up" | "down") =>
  page.evaluate((n) => (window as unknown as { lit: Record<string, number> }).lit[n]!, name)

const scrollY = (page: Page) => page.evaluate(() => window.scrollY)

test.describe("the arrow keys at 1280", () => {
  test.use({ viewport: { width: 1280, height: 820 } })

  test("stand in the bottom right corner, level with the blob, bright and a fixed size", async ({
    page,
  }) => {
    await tourOn(page)
    const keys = page.locator(".ui-keys")
    const at = async () =>
      page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
        const keys = box(".ui-keys")
        const blob = box(".ui-blob")
        return {
          keysBottom: keys.bottom,
          blobBottom: blob.bottom,
          keysRight: keys.right,
          keysWidth: keys.width,
          keysHeight: keys.height,
          width: innerWidth,
          opacity: getComputedStyle(document.querySelector(".ui-keys")!).opacity,
          blobRight: blob.right,
        }
      })
    const before = await at()
    expect(Math.abs(before.keysBottom - before.blobBottom)).toBeLessThan(0.5)
    expect(before.width - before.keysRight).toBe(40)
    expect(before.blobRight).toBeLessThan(before.keysRight - before.keysWidth)
    expect(before.opacity).toBe("1")
    // The blob opens to its menu and grows; the keys do not take their size from it.
    await page.locator(".ui-blob__title").click()
    await expect(page.locator(".ui-blob")).toHaveClass(/is-open/)
    const open = await at()
    expect(open.keysWidth).toBe(before.keysWidth)
    expect(open.keysHeight).toBe(before.keysHeight)
    expect(open.opacity).toBe("1")
    await expect(keys.locator("button")).toHaveCount(2)
  })

  test("a click steps the tour, and lights the key", async ({ page }) => {
    await tourOn(page)
    expect(await scrollY(page)).toBe(0)
    await watchLit(page)
    const down = page.locator(".ui-keys__key--down")
    await down.click()
    expect(await lit(page, "down")).toBeGreaterThan(0)
    await expect.poll(() => scrollY(page)).toBeGreaterThan(50)
    const first = await scrollY(page)
    await expect(page.locator(".ui-keys__key--up")).toBeEnabled()
    await page.locator(".ui-keys__key--up").click()
    await expect.poll(() => scrollY(page)).toBeLessThan(first)
  })

  test("pressing a key on the keyboard lights the matching key, and a wheel turn does too", async ({
    page,
  }) => {
    await tourOn(page)
    await watchLit(page)
    await page.keyboard.press("ArrowDown")
    expect(await lit(page, "down")).toBe(1)
    expect(await lit(page, "up")).toBe(0)
    await expect.poll(() => scrollY(page)).toBeGreaterThan(50)
    // The step has landed before the next key: the first stop is the title card (#237), a shorter
    // travel than the question it used to be, and a key pressed mid-glide is another gesture.
    await page.waitForTimeout(1200)
    await page.keyboard.press("ArrowUp")
    expect(await lit(page, "up")).toBeGreaterThan(0)
    await page.mouse.move(640, 400)
    const before = await lit(page, "down")
    await page.waitForTimeout(1200)
    // 60, not a full notch: a notch from the first hold now ends exactly inside the title card's
    // hold, where the page has nothing left to move, and the key lights only if it moved after
    // the notch (keycaps.ts). A shorter turn ends in a travel, and the settle carries it on.
    await page.mouse.wheel(0, 60)
    await expect.poll(() => lit(page, "down")).toBeGreaterThan(before)
  })

  test("typing in a field lights nothing, and does not step the tour", async ({ page }) => {
    await tourOn(page)
    await page.evaluate(() => {
      const field = document.createElement("textarea")
      field.id = "probe"
      field.style.cssText = "position:fixed;top:10px;left:10px;z-index:9"
      document.body.append(field)
    })
    await watchLit(page)
    await page.locator("#probe").focus()
    await page.keyboard.type("a b c")
    expect(await scrollY(page)).toBe(0)
    // The browser may scroll the page for these in a field; the tour does not, and no key lights.
    await page.keyboard.press("ArrowDown")
    await page.keyboard.press("PageDown")
    expect(await lit(page, "down")).toBe(0)
    expect(await lit(page, "up")).toBe(0)
    // Out of the field, the same key steps and lights.
    await page.locator("#probe").evaluate((el) => (el as HTMLElement).blur())
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.keyboard.press("ArrowDown")
    expect(await lit(page, "down")).toBe(1)
  })

  test("a wheel turn that moves nothing lights nothing (over a scroller of its own)", async ({
    page,
  }) => {
    await tourOn(page)
    await page.evaluate(() => {
      const box = document.createElement("div")
      box.id = "scroller"
      box.style.cssText =
        "position:fixed;top:10px;left:10px;width:200px;height:100px;overflow:auto;z-index:9"
      box.innerHTML = "<div style='height:600px'>x</div>"
      document.body.append(box)
    })
    await watchLit(page)
    await page.locator("#scroller").hover()
    await page.mouse.wheel(0, 40)
    await page.waitForTimeout(300)
    expect(await lit(page, "down")).toBe(0)
  })

  test("a still first frame calls the down key after 1.8 s, and the call stops for good after a use", async ({
    page,
  }) => {
    await tourOn(page)
    const keys = page.locator(".ui-keys")
    const down = page.locator(".ui-keys__key--down")
    await expect(keys).toHaveClass(/is-calling/)
    await expect(down).toHaveCSS("animation-name", "ui-keys-call")
    // The lab's pause: 1.8 s before the first breath.
    await expect(down).toHaveCSS("animation-delay", "1.8s")
    await page.keyboard.press("ArrowDown")
    await expect(keys).not.toHaveClass(/is-calling/)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(500)
    await expect(keys).not.toHaveClass(/is-calling/)
  })

  test("the disabled up key is not a pointer", async ({ page }) => {
    await tourOn(page)
    await expect(page.locator(".ui-keys__key--up")).toBeDisabled()
    await expect(page.locator(".ui-keys__key--up")).toHaveCSS("cursor", "default")
    await expect(page.locator(".ui-keys__key--down")).toHaveCSS("cursor", "pointer")
  })

  test("a lit key is in the accent, and goes back to rest", async ({ page }) => {
    await tourOn(page)
    const down = page.locator(".ui-keys__key--down")
    const rest = await down.evaluate((el) => getComputedStyle(el).backgroundColor)
    await down.evaluate((el) => el.classList.add("is-pressed"))
    await expect
      .poll(() => down.evaluate((el) => getComputedStyle(el).backgroundColor))
      .not.toBe(rest)
    await down.evaluate((el) => el.classList.remove("is-pressed"))
    await expect.poll(() => down.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(rest)
  })

  test("fade out while the blob is folded to one row, and return when it unfolds", async ({
    page,
  }) => {
    await tourOn(page)
    const keys = page.locator(".ui-keys")
    const blob = page.locator(".ui-blob")
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(blob).toHaveClass(/is-slim/)
    await expect(keys).toBeHidden()
    await expect(keys).toHaveClass(/is-away/)
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(blob).not.toHaveClass(/is-slim/)
    await expect(keys).toBeVisible()
    await expect(keys).not.toHaveClass(/is-away/)
    await expect.poll(() => keys.evaluate((el) => getComputedStyle(el).opacity)).toBe("1")
  })

  test("a feedback bar moved into the bottom right corner stops clear of the keys", async ({
    page,
  }) => {
    // A later visit: welcomed and unlocked, so the page starts on the bar.
    await page.addInitScript(() => {
      localStorage.setItem("strm.testing.on", "1")
      localStorage.setItem("strm.testing.welcomed", "1")
      localStorage.setItem("strm.testing.unlocked", "1")
    })
    await page.goto(withoutIntro("/?test"))
    await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
    await expect(page.locator(".ui-keys")).toBeVisible()
    const bar = page.locator("[data-testing='bar']")
    await expect(bar).toBeVisible()
    const start = await bar.boundingBox()
    await bar.getByRole("button", { name: "Move" }).focus()
    for (let i = 0; i < 12; i += 1) await page.keyboard.press("Shift+ArrowRight")
    for (let i = 0; i < 12; i += 1) await page.keyboard.press("Shift+ArrowDown")
    const [moved, keys] = await Promise.all([
      bar.boundingBox(),
      page.locator(".ui-keys").boundingBox(),
    ])
    if (!moved || !keys || !start) throw new Error("no box")
    // It moved towards the corner, and it does not touch the keys.
    expect(moved.x).toBeGreaterThan(start.x + 40)
    const apart =
      moved.x + moved.width <= keys.x ||
      moved.x >= keys.x + keys.width ||
      moved.y + moved.height <= keys.y ||
      moved.y >= keys.y + keys.height
    expect(apart, JSON.stringify({ moved, keys })).toBe(true)
  })

  test("the blob keeps its corners: 22px closed, the panel radius open", async ({ page }) => {
    await tourOn(page)
    const radius = () =>
      page.locator(".ui-blob").evaluate((el) => {
        const style = getComputedStyle(el)
        return [
          style.borderTopLeftRadius,
          style.borderTopRightRadius,
          style.borderBottomLeftRadius,
          style.borderBottomRightRadius,
        ]
      })
    expect(await radius()).toEqual(["22px", "22px", "22px", "22px"])
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(page.locator(".ui-blob")).toHaveClass(/is-slim/)
    expect(await radius()).toEqual(["22px", "22px", "22px", "22px"])
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.locator(".ui-blob__title").click()
    await expect(page.locator(".ui-blob")).toHaveClass(/is-open/)
    const panel = await page.evaluate(() => {
      const probe = document.createElement("i")
      probe.style.borderTopLeftRadius = "var(--radius-panel)"
      document.body.append(probe)
      const value = getComputedStyle(probe).borderTopLeftRadius
      probe.remove()
      return value
    })
    await expect.poll(async () => (await radius())[0]).toBe(panel)
  })

  test("the page has no mouse hint", async ({ page }) => {
    await tourOn(page)
    await expect(page.locator(".ui-hint")).toHaveCount(0)
  })
})

test.describe("the rail's axis and the tldr double arrow", () => {
  test.use({ viewport: { width: 1280, height: 820 } })

  test("the arrows' points and the dots are on one axis within 0.5px", async ({ page }) => {
    await tourOn(page)
    await expect(page.locator(".ui-rail")).toBeVisible()
    const axes = await page.evaluate(() => {
      const centre = (el: Element) => {
        const r = el.getBoundingClientRect()
        return r.left + r.width / 2
      }
      // The arrow is a box inside the button, ending `padding-right` from its edge. The skip
      // link draws its two chevrons as pseudo-elements, `right` from its edge.
      const arrow = (button: Element) => {
        const box = button.getBoundingClientRect()
        const pad = Number.parseFloat(getComputedStyle(button).paddingRight)
        const size = Number.parseFloat(getComputedStyle(button, "::before").width)
        return box.right - pad - size / 2
      }
      const skip = document.querySelector(".ui-rail__skip")!
      const skipBox = skip.getBoundingClientRect()
      const skipStyle = getComputedStyle(skip, "::before")
      return {
        dots: [...document.querySelectorAll(".ui-rail__dot")].map(centre),
        arrows: [...document.querySelectorAll("button.ui-rail__arrow")].map(arrow),
        skip: [
          skipBox.right -
            Number.parseFloat(skipStyle.right) -
            Number.parseFloat(skipStyle.width) / 2,
        ],
      }
    })
    expect(axes.dots.length).toBeGreaterThanOrEqual(8)
    expect(axes.arrows.length).toBe(2)
    for (const x of [...axes.arrows, ...axes.skip]) {
      expect(Math.abs(x - axes.dots[0]!)).toBeLessThanOrEqual(0.5)
    }
    for (const x of axes.dots) expect(Math.abs(x - axes.dots[0]!)).toBeLessThanOrEqual(0.5)
  })

  test("tldr sits under the rail, goes to the card, and says so on hover and focus", async ({
    page,
  }) => {
    await tourOn(page)
    const skip = page.locator(".ui-rail__skip")
    const next = page.locator('.ui-rail__arrow[data-dir="1"]')
    await expect(skip).toBeVisible()
    await expect(skip).toHaveAttribute("href", "#jan")
    // WCAG 2.5.3: the name contains the visible label.
    await expect(skip).toHaveAccessibleName("tldr · about me & contact")
    const [skipBox, nextBox] = await Promise.all([skip.boundingBox(), next.boundingBox()])
    expect(skipBox!.y).toBeGreaterThanOrEqual(nextBox!.y + nextBox!.height - 1)
    const label = skip.locator(".ui-rail__label")
    await expect(label).toHaveText("tldr · about me & contact")
    await expect(label).toHaveCSS("opacity", "0")
    await skip.hover()
    await expect(label).toHaveCSS("opacity", "1")
    await page.mouse.move(10, 10)
    await expect(label).toHaveCSS("opacity", "0")
    await skip.focus()
    await page.keyboard.press("Tab")
    await page.keyboard.press("Shift+Tab")
    await expect(label).toHaveCSS("opacity", "1")
    await skip.click()
    await expect(page.locator("#jan")).toBeInViewport()
  })

  test("the keys use the rail's words, in a group and not a second landmark", async ({ page }) => {
    await tourOn(page)
    const keys = page.locator(".ui-keys")
    await expect(keys).toHaveAttribute("role", "group")
    await expect(keys).toHaveAccessibleName("Tour steps")
    await expect(page.locator(".ui-keys__key--up")).toHaveAccessibleName("previous stop")
    await expect(page.locator(".ui-keys__key--down")).toHaveAccessibleName("next stop")
    await expect(page.locator("nav.ui-keys")).toHaveCount(0)
  })

  test("the Polish page keeps the English label until Jan writes the Polish", async ({ page }) => {
    await tourOn(page, "/pl/")
    const skip = page.locator(".ui-rail__skip")
    await expect(skip.locator(".ui-rail__label")).toHaveText("tldr · about me & contact")
    await expect(skip).toHaveAccessibleName("tldr · about me & contact")
  })
})

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true })

  test("the keys stand right of the blob, which moved left; tldr is not there", async ({
    page,
  }) => {
    await tourOn(page)
    const placed = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
      const keys = box(".ui-keys")
      const blob = box(".ui-blob")
      return {
        keysLeft: keys.left,
        keysRight: keys.right,
        keysBottom: keys.bottom,
        blobRight: blob.right,
        blobLeft: blob.left,
        blobBottom: blob.bottom,
        width: innerWidth,
      }
    })
    expect(placed.blobRight).toBeLessThan(placed.keysLeft)
    expect(placed.keysRight).toBeLessThanOrEqual(placed.width)
    expect(Math.abs(placed.keysBottom - placed.blobBottom)).toBeLessThan(0.5)
    expect(placed.blobLeft).toBeGreaterThanOrEqual(0)
    await expect(page.locator(".ui-rail__skip")).toBeHidden()
  })

  test("the touch areas of the two keys do not overlap", async ({ page }) => {
    await tourOn(page)
    const areas = await page.evaluate(() =>
      [...document.querySelectorAll(".ui-keys__key")].map((key) => {
        const box = key.getBoundingClientRect()
        const after = getComputedStyle(key, "::after")
        const grow = (Number.parseFloat(after.height) - box.height) / 2
        return { top: box.top - grow, bottom: box.bottom + grow }
      })
    )
    expect(areas[0]!.bottom).toBeLessThanOrEqual(areas[1]!.top + 0.01)
  })

  test("a tap steps the tour", async ({ page }) => {
    await tourOn(page)
    expect(await scrollY(page)).toBe(0)
    await page.locator(".ui-keys__key--down").tap()
    await expect.poll(() => scrollY(page)).toBeGreaterThan(50)
  })

  test("the keys fade out while the blob is folded, and come back", async ({ page }) => {
    await tourOn(page)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(page.locator(".ui-blob")).toHaveClass(/is-slim/)
    await expect(page.locator(".ui-keys")).toBeHidden()
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(page.locator(".ui-keys")).toBeVisible()
  })
})

test.describe("without the tour", () => {
  test("the keys are not on the finished page, and the blob does not move", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" })
    const page = await context.newPage()
    await page.goto(withoutIntro("/"))
    await expect(page.locator(".ui-keys")).toBeHidden()
    await expect(page.locator("html")).not.toHaveAttribute("data-keys", /.*/)
    await context.close()
  })
})

// Jan's phone (#262): the blob and the column are one group. Its edges and its centre are checked
// within half a pixel, the width of a hairline on a 2x screen.
const PX = 0.5

async function group(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
    const blob = box(".ui-blob")
    const keys = box(".ui-keys")
    const root = getComputedStyle(document.documentElement)
    return {
      blob: { left: blob.left, right: blob.right, top: blob.top, bottom: blob.bottom },
      keys: { left: keys.left, right: keys.right, top: keys.top, bottom: keys.bottom },
      width: innerWidth,
      snug: Number.parseFloat(root.getPropertyValue("--space-snug")),
    }
  })
}

/** How far the group is from lined up: the worst of its four checks, in px. */
function offLine(placed: Awaited<ReturnType<typeof group>>) {
  const { blob, keys, width, snug } = placed
  return Math.max(
    Math.abs(keys.top - blob.top),
    Math.abs(keys.bottom - blob.bottom),
    Math.abs(keys.left - blob.right - snug),
    Math.abs(blob.left - (width - keys.right))
  )
}

const blobCentreOff = (page: Page) =>
  page.evaluate(() => {
    const blob = document.querySelector(".ui-blob")!.getBoundingClientRect()
    return Math.abs(blob.left + blob.width / 2 - innerWidth / 2)
  })

for (const viewport of [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
]) {
  test.describe(`on a ${viewport.width}×${viewport.height} phone, the blob and the keys`, () => {
    test.use({ viewport, hasTouch: true })

    for (const path of ["/", "/pl/"]) {
      test(`${path}: line up at rest, the blob goes to the centre when the keys go, and back`, async ({
        page,
      }) => {
        await tourOn(page, path)
        const keys = page.locator(".ui-keys")
        // Tops and bottoms level, a snug gap, the same margin either side.
        await expect.poll(async () => offLine(await group(page))).toBeLessThanOrEqual(PX)

        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
        await expect(keys).toHaveClass(/is-away/)
        await expect.poll(() => blobCentreOff(page)).toBeLessThanOrEqual(PX)

        await page.evaluate(() => window.scrollTo(0, 0))
        await expect(keys).not.toHaveClass(/is-away/)
        await expect(keys).toBeVisible()
        await expect.poll(async () => offLine(await group(page))).toBeLessThanOrEqual(PX)
      })
    }

    test("the glide is timed like the keys' exit, and reduced motion swaps at once", async ({
      page,
    }) => {
      await tourOn(page)
      const timing = () =>
        page.evaluate(() => {
          const of = (selector: string) => {
            const style = getComputedStyle(document.querySelector(selector)!)
            const index = style.transitionProperty.split(", ").indexOf("translate")
            const pick = (list: string) => {
              const all = list.split(/,\s*(?![^()]*\))/)
              return all[Math.min(index, all.length - 1)]
            }
            return {
              duration: pick(style.transitionDuration),
              easing: pick(style.transitionTimingFunction),
            }
          }
          return { blob: of(".ui-blob"), keys: of(".ui-keys") }
        })
      const full = await timing()
      expect(full.blob).toEqual(full.keys)
      expect(full.blob.duration).not.toBe("0s")

      await page.evaluate(() => document.documentElement.setAttribute("data-motion", "reduced"))
      expect((await timing()).blob.duration).toBe("0s")
      // With no time to travel, the blob is at the centre on the frame the keys go.
      const off = await page.evaluate(() => {
        document.querySelector(".ui-keys")!.classList.add("is-away")
        const blob = document.querySelector(".ui-blob")!.getBoundingClientRect()
        return Math.abs(blob.left + blob.width / 2 - innerWidth / 2)
      })
      expect(off).toBeLessThanOrEqual(PX)
    })
  })
}
