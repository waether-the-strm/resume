import { inflateSync } from "node:zlib"
import { expect, test, type Page } from "@playwright/test"
import { withoutIntro } from "../intro.ts"

// Real input: clicks, typing, and keys. The preview serves POST /api/telemetry.
// The layer is on for a testing address (`?test`, `?tester=`, `?fl=`, …), and on
// later visits once that address has been remembered.

/** The form's questions, as the config words them in English. */
const Q = {
  clarity: "Do you know what I do, and what you'd come to me for?",
  level: "How senior does this feel?",
  conviction: "Would you want to work with me?",
  friction: "What was least clear, or where did your attention drop?",
}

/** A later visit: welcomed and unlocked, so the button is there without the ceremony. */
async function rememberVisit(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("strm.testing.on", "1")
    localStorage.setItem("strm.testing.welcomed", "1")
    localStorage.setItem("strm.testing.unlocked", "1")
  })
}

/** Scroll to the bottom. On the still page that is the unlock. The card is clicked away. */
async function finishReading(page: Page) {
  const bar = page.locator("[data-testing='bar']")
  if (!(await bar.isVisible())) {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(bar).toBeVisible()
  }
  const card = page.locator("[data-testing='achievement']")
  if ((await card.count()) > 0) {
    await card.evaluate((node) => {
      if (node instanceof HTMLElement) node.click()
    })
  }
}

test.describe("the guide with the testing layer", () => {
  // The tour needs motion allowed; the rest of this file runs reduced.
  test.use({ contextOptions: { reducedMotion: "no-preference" } })

  test("the guide's titles show with the testing layer and a copy variant (welcome closed)", async ({
    page,
  }) => {
    // A copy variant rewrote the equation's answers and dropped the nodes the fold needs, so the
    // guide threw on its first paint and never left its first step. Scene titles stayed hidden.
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.setViewportSize({ width: 1280, height: 820 })
    await page.goto("/?tester=Ada&copy=b#start")
    await page.locator("[data-testing='start']").click()
    await expect(page.locator("[data-testing='modal']")).toHaveCount(0)
    await page.mouse.move(640, 400)
    const guide = page.locator(".guide")
    for (const [step, selector] of [
      ["zero", '.guide .step[data-for="zero"] .title'],
      ["1", '.guide .step[data-for="1"] .title'],
    ] as const) {
      await expect
        .poll(
          async () => {
            await page.mouse.wheel(0, 700)
            return guide.getAttribute("data-step")
          },
          { timeout: 30_000, intervals: [2000] }
        )
        .toBe(step)
      await expect(page.locator(selector)).toBeVisible()
    }
    expect(errors).toEqual([])
  })
})

test.describe("a visitor without a testing address", () => {
  test("sees no layer, sends nothing, and has no copy select", async ({ page }) => {
    const posts: string[] = []
    page.on("request", (request) => {
      if (request.url().includes("/api/telemetry")) posts.push(request.url())
    })
    await page.goto("/")
    await expect(page.locator(".message .headline")).toContainText("clear at a glance")
    await page.waitForLoadState("networkidle")
    await expect(page.locator("[data-testing]")).toHaveCount(0)
    await expect(page.locator("style[data-testing-styles]")).toHaveCount(0)
    await expect(page.locator("[data-blob='copy']")).toBeHidden()
    expect(posts).toEqual([])
  })

  test("a frozen tour moment is not a tester name", async ({ page }) => {
    await page.goto("/?stage=2&t=0.5")
    await page.waitForLoadState("networkidle")
    await expect(page.locator("[data-testing]")).toHaveCount(0)
  })

  test("?copy= alone shows the copy select, and keeps it after a switch back to the default", async ({
    page,
  }) => {
    await page.goto("/?copy=a")
    await expect(page.locator("[data-testing]")).toHaveCount(0)
    await expect(page.locator("[data-blob='copy']")).toBeAttached()
    expect(await page.locator("[data-blob='copy']").getAttribute("hidden")).toBeNull()
    await page.goto("/")
    expect(await page.locator("[data-blob='copy']").getAttribute("hidden")).toBeNull()
  })
})

test.describe("the testing layer", () => {
  test("a testing address keeps the layer on for the session", async ({ page }) => {
    await page.goto("/?test")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal).toContainText("are used only to improve this site.")
    await modal.getByRole("button", { name: "Start reading" }).click()
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)
    await page.goto("/")
    await expect(page.locator("[data-testing='modal']")).toHaveCount(0)
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)
    expect(await page.locator("[data-blob='copy']").getAttribute("hidden")).toBeNull()
  })

  test("the bar moves from the keyboard, and hiding it leaves the way back", async ({ page }) => {
    await rememberVisit(page)
    await page.goto("/?test")
    const bar = page.locator("[data-testing='bar']")
    const before = await bar.boundingBox()
    await bar.getByRole("button", { name: "Move" }).focus()
    await page.keyboard.press("ArrowLeft")
    await page.keyboard.press("ArrowUp")
    const after = await bar.boundingBox()
    if (!before || !after) throw new Error("the widget has no box")
    expect(after.x).toBeLessThan(before.x - 10)
    expect(after.y).toBeLessThan(before.y - 10)
    await bar.getByRole("button", { name: "Hide until the next visit" }).click()
    await expect(bar).toHaveCount(0)
    const note = page.locator("[data-testing='hidden']")
    await expect(note).toBeVisible()
    await expect(note).toBeFocused()
    await expect(note).toContainText("Reload the page")
    await expect(note).toContainText("next visit")
  })

  test("the first visit opens the modal, and dismiss leaves no button", async ({ page }) => {
    await page.goto("/?test")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal).toBeVisible()
    await expect(modal).toContainText("strm.dev redesign")
    await expect(modal).toContainText("Thanks for testing.")
    await expect(modal).toContainText("Before you start")
    await expect(modal).toContainText(/not looking for praise/)
    await expect(modal).toContainText("Two ways to test")
    await expect(modal).toContainText("Quick")
    await expect(modal).toContainText("2–3 min")
    await expect(modal).toContainText("Comparative")
    await expect(modal).toContainText("5–7 min")
    await expect(modal).toContainText("menu at the bottom")
    await expect(modal).not.toContainText("shrink this feedback bar")
    await expect(modal).not.toContainText("in the corner")
    await expect(modal).toContainText("Once you've viewed the page")
    await expect(modal).toContainText("a feedback button will appear")
    await expect(modal).toContainText("are used only to improve this site.")
    await expect(modal).not.toContainText("how you move through the page")
    const tiles = await modal.locator(".testing-tiles").evaluate((node) => {
      return getComputedStyle(node).gridTemplateColumns.split(" ").length
    })
    expect(tiles).toBe(2)
    await expect(modal.locator(".testing-lock")).toBeVisible()
    await expect(page.locator("#testing-modal-title")).toBeFocused()
    const ring = await modal.evaluate((node) => getComputedStyle(node).outlineStyle)
    expect(ring).toBe("none")
    const dim = await page
      .locator("[data-testing='modal-backdrop']")
      .evaluate((node) => getComputedStyle(node).backgroundColor)
    expect(dim).not.toBe("rgba(0, 0, 0, 0)")
    const box = await modal.boundingBox()
    const view = page.viewportSize()
    if (!box || !view) throw new Error("the welcome has no box")
    expect(Math.abs(box.x + box.width / 2 - view.width / 2)).toBeLessThan(8)
    expect(Math.abs(box.y + box.height / 2 - view.height / 2)).toBeLessThan(8)
    const face = await modal
      .getByRole("button", { name: "Start reading" })
      .evaluate((node) => getComputedStyle(node).fontFamily)
    expect(face).toContain("Recursive")
    expect(face).not.toContain("Arial")
    await modal.getByRole("button", { name: "Start reading" }).click()
    await expect(modal).toHaveCount(0)
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)
    await expect(page.locator("[data-testing='achievement']")).toHaveCount(0)
    await expect(page.locator("main")).toBeFocused()
  })

  test("Escape folds one level, and focus lands on what remains", async ({ page }) => {
    await page.goto("/?test")
    await expect(page.locator("[data-testing='modal']")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)
    await expect(page.locator("main")).toBeFocused()
    await finishReading(page)
    const bar = page.locator("[data-testing='bar']")
    await expect(bar).toBeVisible()

    await bar.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await expect(panel).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(panel).toHaveCount(0)
    await expect(bar.getByRole("button", { name: "Leave feedback" })).toBeFocused()

    await page.keyboard.press("Escape")
    await expect(bar.getByRole("button", { name: "Leave feedback" })).toBeVisible()
    await expect(page.locator("[data-testing='hidden']")).toHaveCount(0)
    await expect(bar.getByRole("button", { name: "Hide until the next visit" })).toBeVisible()
  })

  test("the feedback language does not change the page language", async ({ page }) => {
    await page.goto("/?test")
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    await expect(page.locator(".message .headline")).toContainText("clear at a glance")
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "PL", exact: true })
      .click()
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    await expect(page.locator(".message .headline")).toContainText("clear at a glance")
    await expect(page.locator("[data-testing='modal']")).toContainText("Redesign strm.dev")
    await expect(page.locator("[data-testing='modal']")).toContainText("Zanim zaczniesz")
    await expect(page.locator("[data-testing='modal']")).toContainText("Formularz")
    await expect(page.locator("[data-testing='modal']")).toContainText("menu na dole")
    await expect(page).toHaveURL(/feedbackLang=pl/)
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "EN", exact: true })
      .click()
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    await expect(page.locator("[data-testing='modal']")).toContainText("strm.dev redesign")
  })

  test("a Polish page stays Polish when the testing layer is English", async ({ page }) => {
    await page.goto("/pl/?fl=en")
    await expect(page.locator("html")).toHaveAttribute("lang", "pl")
    await expect(page.locator(".message .headline")).toContainText("zrozumiały")
    await expect(page.locator("[data-testing='modal']")).toContainText("strm.dev redesign")
    await page.keyboard.press("Escape")
    await expect(page.locator("html")).toHaveAttribute("lang", "pl")
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)
    await finishReading(page)
    await expect(page.locator("[data-testing='bar']")).toContainText("Leave feedback")
  })

  test("?copy= still switches copy while the notes are in Polish", async ({ page }) => {
    await page.goto("/?copy=a&feedbackLang=pl&stage=2&t=0.5")
    await expect(page.locator(".message .headline")).toContainText("understood in seconds")
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal).toContainText("Ołkidołki")
    await modal.getByRole("button", { name: "Ołkidołki" }).click()
    await finishReading(page)

    await page.locator(".ui-blob__title").focus()
    await page.keyboard.press("Enter")
    await page.locator("[data-blob='settings']").click()
    await page.locator("[data-blob='copy'] select").selectOption("b")

    await expect(page).toHaveURL(/[?&]copy=b(&|$)/)
    await expect(page).toHaveURL(/[?&]stage=2(&|$)/)
    await expect(page).toHaveURL(/[?&]t=0\.5(&|$)/)
    await expect(page).toHaveURL(/feedbackLang=pl/)
    await expect(page.locator(".message .headline")).toContainText("Clarity, built in.")
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    const bar = page.locator("[data-testing='bar']")
    await expect(bar).not.toContainText("Tekst")
    await bar.getByRole("button", { name: "Oceń stronę" }).click()
    await expect(page.locator("[data-testing='variant']")).toContainText(
      "Czytasz teraz wersję B tekstu."
    )
  })

  test("a name from the address greets them, and the welcome does not ask again", async ({
    page,
  }) => {
    await page.goto("/?tester=Ada")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal).toContainText("Hi Ada, thanks for testing.")
    await expect(modal.getByLabel("Your name or nickname")).toHaveCount(0)
    await modal.getByRole("button", { name: "Start reading" }).click()
    await expect(modal).toHaveCount(0)
    await page.reload()
    await expect(page.locator("[data-testing='modal']")).toHaveCount(0)
  })

  test("about is another view of the panel and returns to the form", async ({ page }) => {
    await rememberVisit(page)
    await page.goto("/?tester=Ada")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await panel.getByRole("button", { name: "About this test" }).click()
    await expect(panel).toHaveAttribute("data-panel", "about")
    await expect(panel.getByRole("heading", { name: "About this test" })).toBeVisible()
    await expect(panel).toContainText("How to test")
    await expect(panel).toContainText("Quick")
    await expect(panel).toContainText("Comparative")
    await expect(panel).toContainText("What happens with your notes")
    await expect(panel).toContainText("how you move through the page")
    await expect(panel).toContainText("Other ways to reach me")
    await expect(panel).toContainText("A message on Messenger")
    await expect(panel).toContainText("jan@strm.dev")
    await expect(panel).toContainText("A voice note, if that is easier")
    const sizes = await panel.evaluate(() => {
      const sentence = document.querySelector("[data-panel='about'] .testing-quiet")
      const item = document.querySelector("[data-panel='about'] .testing-list li")
      if (!(sentence instanceof HTMLElement) || !(item instanceof HTMLElement)) return null
      return {
        sentence: getComputedStyle(sentence).fontSize,
        item: getComputedStyle(item).fontSize,
      }
    })
    expect(sizes?.sentence).toBe(sizes?.item)
    const backFace = await panel
      .locator("[data-testing='back-form']")
      .evaluate((node) => getComputedStyle(node).fontFamily)
    expect(backFace).toContain("Recursive")
    expect(backFace).not.toContain("Arial")
    await expect(panel.locator(".testing-lock")).toHaveCount(0)
    await panel.locator("[data-testing='back-form']").click()
    await expect(panel).not.toHaveAttribute("data-panel", "about")
    await expect(panel.getByRole("button", { name: "Send the note" })).toBeVisible()
    await expect(panel.getByRole("button", { name: "About this test" })).toBeFocused()
  })

  test("a phone welcome is a bottom sheet with tiles side by side", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/?test")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal).toBeVisible()
    const columns = await modal.locator(".testing-tiles").evaluate((node) => {
      return getComputedStyle(node).gridTemplateColumns.split(" ").length
    })
    expect(columns).toBe(2)
    await expect(modal).toContainText("a feedback button will appear")
    const overlap = await page.evaluate(() => {
      const note = document.querySelector(".testing-end")
      const body = document.querySelector("[data-testing='modal'] .testing-body")
      const foot = document.querySelector("[data-testing='modal'] .testing-foot")
      if (
        !(note instanceof HTMLElement) ||
        !(body instanceof HTMLElement) ||
        !(foot instanceof HTMLElement)
      ) {
        return "missing"
      }
      // The content may scroll inside the sheet; the note must be reachable and clear of the foot.
      note.scrollIntoView({ block: "end" })
      const words = note.getBoundingClientRect()
      const scroll = body.getBoundingClientRect()
      const bar = foot.getBoundingClientRect()
      const noteInside = words.top >= scroll.top - 1 && words.bottom <= scroll.bottom + 1
      const footClear = bar.top >= scroll.bottom - 1
      return noteInside && footClear ? "" : "clipped"
    })
    expect(overlap).toBe("")
    const before = await modal.boundingBox()
    const view = page.viewportSize()
    if (!before || !view) throw new Error("the welcome has no box")
    expect(before.x).toBeLessThan(2)
    expect(before.width).toBeGreaterThan(view.width - 4)
    const gapBelow = view.height - (before.y + before.height)
    expect(gapBelow).toBeLessThan(2)
    // The sheet may grow almost to the full screen: top >= max(24px, safe area + 16px).
    // The test browser has no safe area, so the margin is 24px.
    expect(before.y).toBeGreaterThanOrEqual(24 - 1)
    expect(before.height).toBeLessThanOrEqual(view.height - 24 + 1)
    const sheet = await modal.evaluate((node) => {
      const style = getComputedStyle(node)
      return {
        top: style.borderTopLeftRadius,
        bottom: style.borderBottomLeftRadius,
        edge: style.borderBottomWidth,
      }
    })
    expect(Number.parseFloat(sheet.top)).toBeGreaterThan(0)
    expect(sheet.bottom).toBe("0px")
    expect(sheet.edge).toBe("0px")
    const title = await modal.locator(".testing-titlebar").boundingBox()
    if (!title) throw new Error("the welcome has no title")
    const x = title.x + 40
    const y = title.y + title.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 40, y - 80, { steps: 6 })
    await page.mouse.up()
    const after = await modal.boundingBox()
    if (!after) throw new Error("the welcome has no box")
    expect(Math.abs(after.x - before.x)).toBeLessThan(2)
    expect(Math.abs(after.y - before.y)).toBeLessThan(2)
    await page.setViewportSize({ width: 340, height: 700 })
    const stacked = await modal.locator(".testing-tiles").evaluate((node) => {
      return getComputedStyle(node).gridTemplateColumns.split(" ").length
    })
    expect(stacked).toBe(1)
  })

  for (const [width, height] of [
    [390, 844],
    [360, 640],
  ] as const) {
    for (const [route, lang] of [
      ["/?test", "en"],
      ["/pl/?test", "pl"],
    ] as const) {
      test(`a phone welcome keeps its top margin, scrolls inside and pins Start (${width}x${height} ${lang})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height })
        await page.goto(route)
        const modal = page.locator("[data-testing='modal']")
        await expect(modal).toBeVisible()
        await expect(page.locator("html")).toHaveAttribute("lang", lang)
        const box = await modal.boundingBox()
        if (!box) throw new Error("the welcome has no box")
        // Top >= max(24px, safe area + 16px); the test browser has no safe area.
        expect(box.y).toBeGreaterThanOrEqual(24 - 1)
        expect(box.y + box.height).toBeLessThanOrEqual(height + 1)
        // Start is visible without scrolling anything.
        await expect(modal.locator("[data-testing='start']")).toBeInViewport({ ratio: 1 })
        // The content scrolls inside the sheet; the foot does not move with it.
        const body = modal.locator(".testing-body")
        const scrolls = await body.evaluate((node) => getComputedStyle(node).overflowY)
        expect(scrolls).toBe("auto")
        const footBefore = await modal.locator(".testing-foot").boundingBox()
        await body.evaluate((node) => {
          node.scrollTop = node.scrollHeight
        })
        const footAfter = await modal.locator(".testing-foot").boundingBox()
        expect(footAfter?.y).toBe(footBefore?.y)
        await expect(modal.locator("[data-testing='start']")).toBeInViewport({ ratio: 1 })
        if (height === 640) {
          const overflow = await body.evaluate((node) => node.scrollHeight - node.clientHeight)
          expect(overflow).toBeGreaterThan(0)
        }
      })
    }
  }

  test("submitting a note shows thanks, then the bar carries a sent mark", async ({ page }) => {
    await rememberVisit(page)
    await page.goto("/?tester=Ada&copy=b")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await expect(panel).toBeVisible()
    await expect(panel.locator("[data-testing='variant']")).toContainText(
      "You are reading version B of the text."
    )
    await expect(panel.getByRole("group", { name: "Which version do you prefer?" })).toHaveCount(0)
    await expect(panel.getByRole("button", { name: "Change the signature" })).toBeVisible()
    await expect(panel).toContainText("Signed: Ada")
    await expect(panel.getByRole("textbox", { name: "Your name or nickname" })).toHaveCount(0)
    const send = panel.getByRole("button", { name: "Send the note" })
    await expect(send).toBeInViewport()

    await pick(panel, Q.clarity, "4")
    await pick(panel, Q.level, "5")
    await pick(panel, Q.conviction, "3")
    await panel.getByRole("textbox", { name: Q.friction }).fill("The hierarchy is calm.")

    const sent = page.waitForResponse(async (response) => {
      if (!response.url().endsWith("/api/telemetry") || response.request().method() !== "POST")
        return false
      return (response.request().postData() ?? "").includes("feedback_submitted")
    })
    await send.click()
    const response = await sent
    expect(response.ok()).toBe(true)
    expect(response.request().postData() ?? "").toContain('"favorite":"one"')
    await expect(panel.locator("[data-testing='thanks']")).toContainText("Thanks, Ada.")
    await expect(panel.locator("[data-testing='thanks']")).toContainText("another note")
    await expect(panel.getByRole("button", { name: "Leave another note" })).toBeVisible()
    await panel.getByRole("button", { name: "Fold into the button" }).click()
    const bar = page.locator("[data-testing='bar']")
    await expect(bar).toBeVisible()
    await expect(bar.locator("[data-testing='sent-mark']")).toHaveText("Sent")
    await expect(page.locator(".message .headline")).toContainText("Clarity, built in.")

    await bar.getByRole("button", { name: "Leave feedback" }).click()
    await expect(panel.locator("[data-testing='thanks']")).toHaveCount(0)
    await expect(panel.getByRole("button", { name: "Send the note" })).toBeVisible()
  })

  test("which version appears only after a second variant, with nothing selected", async ({
    page,
  }) => {
    await page.goto("/?test&copy=a")
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "Start reading" })
      .click()
    await finishReading(page)
    await page.goto("/?copy=b")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    const group = panel.getByRole("group", { name: "Which version do you prefer?" })
    await expect(group).toBeVisible()
    const radios = group.getByRole("radio")
    await expect(radios).toHaveCount(2)
    await expect(radios.nth(0)).not.toBeChecked()
    await expect(radios.nth(1)).not.toBeChecked()
    await expect(panel.getByText("Oglądałem/am")).toHaveCount(0)

    let posts = 0
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/telemetry")) {
        if ((request.postData() ?? "").includes("feedback_submitted")) posts += 1
      }
    })
    await pick(panel, Q.clarity, "2")
    await pick(panel, Q.level, "2")
    await pick(panel, Q.conviction, "2")
    await panel.getByRole("button", { name: "Send the note" }).click()
    await expect(panel).toContainText("Choose which version you prefer.")
    expect(posts).toBe(0)
  })

  test("a missing score is said in the feedback language and is not sent", async ({ page }) => {
    await rememberVisit(page)
    await page.goto("/?fl=pl")
    await page.getByRole("button", { name: "Oceń stronę" }).click()
    const panel = page.locator("[data-testing='panel']")
    let posts = 0
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/api/telemetry")) {
        if ((request.postData() ?? "").includes("feedback_submitted")) posts += 1
      }
    })
    await panel.getByRole("button", { name: "Wyślij opinię" }).click()
    await expect(panel).toContainText("Zaznacz ocenę na wszystkich trzech skalach.")
    await expect(panel).not.toContainText("Dzięki.")
    expect(posts).toBe(0)
  })

  test("the send button stays on screen on a phone", async ({ page }) => {
    await rememberVisit(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/?test")
    await expect(page.locator("[data-testing='bar'] .testing-lang")).toHaveCount(0)
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    const box = await panel.boundingBox()
    const viewport = page.viewportSize()
    if (!box || !viewport) throw new Error("the panel has no box")
    expect(box.x).toBeLessThan(2)
    expect(box.x + box.width).toBeGreaterThan(viewport.width - 20)
    await expect(panel.getByRole("button", { name: "Send the note" })).toBeInViewport()
    await expect(
      panel.locator("[data-testing='panel-backdrop'], [data-testing='modal']")
    ).toHaveCount(0)
    await expect(page.locator("[data-testing='panel-backdrop']")).toBeVisible()
    expect(await endsFit(panel)).toBe("")
  })

  test("scale ends stay inside the control", async ({ page }) => {
    await rememberVisit(page)
    await page.setViewportSize({ width: 1280, height: 820 })
    await page.goto("/?test")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    expect(await endsFit(page.locator("[data-testing='panel']"))).toBe("")
  })

  test("a sent note can start another, and folds itself when nothing is focused", async ({
    page,
  }) => {
    await rememberVisit(page)
    await page.goto("/?tester=Ada")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await pick(panel, Q.clarity, "4")
    await pick(panel, Q.level, "5")
    await pick(panel, Q.conviction, "3")
    await panel.getByRole("button", { name: "Send the note" }).click()
    const another = panel.getByRole("button", { name: "Leave another note" })
    await expect(another).toBeVisible()
    const box = await panel.boundingBox()
    const anotherBox = await another.boundingBox()
    const viewport = page.viewportSize()
    if (!box || !anotherBox || !viewport) throw new Error("the panel has no box")
    expect(box.height).toBeLessThan(viewport.height * 0.6)
    expect(anotherBox.width).toBeLessThan(box.width - 80)
    await panel.getByRole("button", { name: "Leave another note" }).click()
    await expect(panel.locator("[data-testing='thanks']")).toHaveCount(0)
    await expect(panel.getByRole("button", { name: "Send the note" })).toBeVisible()

    await pick(panel, Q.clarity, "4")
    await pick(panel, Q.level, "5")
    await pick(panel, Q.conviction, "3")
    await panel.getByRole("button", { name: "Send the note" }).click()
    await expect(panel.getByRole("button", { name: "Leave another note" })).toBeVisible()
    await expect(page.locator("[data-testing='bar'] [data-testing='sent-mark']")).toHaveText(
      "Sent",
      {
        timeout: 4000,
      }
    )
    await expect(panel).toHaveCount(0)
  })

  test("the hidden note fades, on a click or after a moment", async ({ page }) => {
    await rememberVisit(page)
    await page.goto("/?test")
    await page.getByRole("button", { name: "Hide until the next visit" }).click()
    const note = page.locator("[data-testing='hidden']")
    await expect(note).toBeVisible()
    await page.locator(".message .headline").click()
    await expect(note).toHaveCount(0)
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)

    await page.reload()
    await page.getByRole("button", { name: "Hide until the next visit" }).click()
    await expect(page.locator("[data-testing='hidden']")).toBeVisible()
    await expect(page.locator("[data-testing='hidden']")).toHaveCount(0, { timeout: 6000 })
    await expect(page.locator("[data-testing]")).toHaveCount(0)
  })

  test("the grip is a grab handle", async ({ page }) => {
    await rememberVisit(page)
    await page.goto("/?test")
    const grip = page.locator("[data-testing='bar'] [data-testing='move']")
    await expect(grip).toHaveCSS("cursor", "grab")
    await expect(grip).toHaveAttribute("data-tip", "Move")
  })

  test("a wide panel leaves the page usable", async ({ page }) => {
    await rememberVisit(page)
    await page.setViewportSize({ width: 1280, height: 820 })
    await page.goto("/?test")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    await expect(page.locator("[data-testing='panel-backdrop']")).toHaveCount(0)
    const blocked = await page.evaluate(() => {
      const message = document.querySelector(".message")
      let node = message instanceof HTMLElement ? message : null
      while (node && node.parentElement !== document.body) node = node.parentElement
      return node?.hasAttribute("inert") ?? false
    })
    expect(blocked).toBe(false)
    await page.locator(".message .headline").click()
    await expect(page.locator("[data-testing='panel']")).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-testing='bar']")).toBeVisible()
  })

  test("the button and the panel remember where they were dropped", async ({ page }) => {
    await rememberVisit(page)
    await page.setViewportSize({ width: 1280, height: 820 })
    await page.goto("/?test")
    const bar = page.locator("[data-testing='bar']")
    await expect(bar.getByRole("button", { name: "Shrink to an icon" })).toHaveCount(0)
    await expect(bar.locator(".ui-nest__mid")).toHaveCSS("white-space", "nowrap")
    await expect(bar.locator(".ui-nest__mid")).toHaveCSS("border-top-left-radius", "7px")
    const shape = await bar.evaluate((node) => {
      const style = getComputedStyle(node)
      return {
        pad: parseFloat(style.paddingTop),
        radius: parseFloat(style.borderTopLeftRadius),
        height: node.getBoundingClientRect().height,
      }
    })
    expect(shape.pad).toBe(8)
    expect(shape.radius).toBeGreaterThanOrEqual(shape.height / 2 - 0.6)
    await expect(bar.locator(".ui-nest__mid")).toHaveCSS("font-weight", "600")

    const before = await bar.boundingBox()
    const grip = await bar.getByRole("button", { name: "Move" }).boundingBox()
    if (!before || !grip) throw new Error("the widget has no box")
    const startX = grip.x + grip.width / 2
    const startY = grip.y + grip.height / 2
    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.mouse.move(startX - 180, startY - 80, { steps: 12 })
    await page.mouse.up()

    const moved = await bar.boundingBox()
    if (!moved) throw new Error("the widget has no box")
    expect(moved.x).toBeLessThan(before.x - 100)
    expect(moved.y).toBeLessThan(before.y - 40)
    const stored = await page.evaluate(() => localStorage.getItem("strm.testing.place"))
    expect(stored).toMatch(/^\d+,\d+$/)
    expect(await page.evaluate(() => sessionStorage.getItem("strm.testing.place"))).toBeNull()

    await page.reload()
    const restored = await bar.boundingBox()
    if (!restored) throw new Error("the widget has no box")
    expect(Math.abs(restored.x - moved.x)).toBeLessThan(2)
    expect(Math.abs(restored.y - moved.y)).toBeLessThan(2)
    await expect(bar.getByRole("button", { name: "Leave feedback" })).toBeVisible()

    await bar.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await expect(panel.locator(".testing-lang-name")).toHaveText("Form")
    await expect(panel.getByRole("button", { name: "About this test" })).toHaveCount(1)
    const pressed = panel.locator(".testing-segment button[aria-pressed='true']")
    await expect(pressed).toHaveText("EN")
    const pressedBox = await pressed.boundingBox()
    if (!pressedBox) throw new Error("the segment has no box")
    expect(pressedBox.width).toBeGreaterThanOrEqual(32)
    const pressedLook = await pressed.evaluate((node) => {
      const style = getComputedStyle(node)
      return {
        fill: style.backgroundColor,
        radius: parseFloat(style.borderTopLeftRadius),
        height: node.getBoundingClientRect().height,
      }
    })
    expect(pressedLook.fill).not.toBe("rgba(0, 0, 0, 0)")
    expect(pressedLook.radius).toBeLessThan(pressedLook.height / 2)
    const title = await panel.getByRole("heading", { name: "Leave feedback" }).boundingBox()
    const open = await panel.boundingBox()
    if (!title || !open) throw new Error("the panel has no box")
    const titleX = title.x + title.width / 2
    const titleY = title.y + title.height / 2
    await page.mouse.move(titleX, titleY)
    await page.mouse.down()
    await page.mouse.move(titleX - 140, titleY + 80, { steps: 10 })
    await page.mouse.up()
    const dropped = await panel.boundingBox()
    if (!dropped) throw new Error("the panel has no box")
    expect(dropped.x).toBeLessThan(open.x - 80)
    const panelStored = await page.evaluate(() => localStorage.getItem("strm.testing.panel"))
    expect(panelStored).toMatch(/^\d+,\d+$/)

    await page.reload()
    await bar.getByRole("button", { name: "Leave feedback" }).click()
    const again = await panel.boundingBox()
    if (!again) throw new Error("the panel has no box")
    expect(Math.abs(again.x - dropped.x)).toBeLessThan(2)
    expect(Math.abs(again.y - dropped.y)).toBeLessThan(2)

    await page.keyboard.press("Escape")
    await bar.getByRole("button", { name: "Hide until the next visit" }).click()
    await expect(bar).toHaveCount(0)
    await expect(page.locator("[data-testing='hidden']")).toContainText("next visit")
    await page.reload()
    await expect(bar).toBeVisible()
    await expect(bar.getByRole("button", { name: "Leave feedback" })).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem("strm.testing.place"))).toBe(stored)
  })

  test("a phone drags the button by the grip and does not drag the sheet", async ({ page }) => {
    await rememberVisit(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/?test")
    const bar = page.locator("[data-testing='bar']")
    await expect(bar.locator(".ui-nest__mid")).toHaveCSS("white-space", "nowrap")
    await expect(bar.locator(".ui-nest__mid")).toHaveCSS("border-top-left-radius", "7px")
    const phoneShape = await bar.evaluate((node) => {
      const style = getComputedStyle(node)
      return {
        pad: parseFloat(style.paddingTop),
        radius: parseFloat(style.borderTopLeftRadius),
        height: node.getBoundingClientRect().height,
      }
    })
    expect(phoneShape.pad).toBe(8)
    expect(phoneShape.radius).toBeGreaterThanOrEqual(phoneShape.height / 2 - 0.6)
    await expect(bar.locator(".ui-nest__mid")).toHaveCSS("font-weight", "600")
    await expect(bar.getByRole("button", { name: "Move" })).toHaveCSS("width", "44px")
    await expect(bar.getByRole("button", { name: "Hide until the next visit" })).toHaveCSS(
      "width",
      "44px"
    )

    const before = await bar.boundingBox()
    const grip = await bar.getByRole("button", { name: "Move" }).boundingBox()
    if (!before || !grip) throw new Error("the widget has no box")
    const startX = grip.x + grip.width / 2
    const startY = grip.y + grip.height / 2
    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.mouse.move(startX - 30, startY - 140, { steps: 8 })
    await page.mouse.up()
    const moved = await bar.boundingBox()
    if (!moved) throw new Error("the widget has no box")
    expect(moved.x).toBeLessThan(before.x - 16)
    expect(moved.y).toBeLessThan(before.y - 80)

    await page.reload()
    const restored = await bar.boundingBox()
    if (!restored) throw new Error("the widget has no box")
    expect(Math.abs(restored.x - moved.x)).toBeLessThan(2)
    expect(Math.abs(restored.y - moved.y)).toBeLessThan(2)

    await bar.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await expect(panel.locator("[data-testing='move']")).toHaveCount(0)
    await expect(panel.locator("[data-testing='about']")).toHaveCount(1)
    await expect(panel.locator(".testing-lang-name")).toBeHidden()
    const cursor = await panel
      .locator(".testing-titlebar")
      .evaluate((node) => getComputedStyle(node).cursor)
    expect(cursor === "default" || cursor === "auto").toBe(true)
    expect(cursor).not.toBe("grab")
    const sheet = await panel.boundingBox()
    const title = await panel.getByRole("heading", { name: "Leave feedback" }).boundingBox()
    if (!sheet || !title) throw new Error("the sheet has no box")
    const titleX = title.x + 24
    const titleY = title.y + title.height / 2
    await page.mouse.move(titleX, titleY)
    await page.mouse.down()
    await page.mouse.move(titleX - 80, titleY - 120, { steps: 8 })
    await page.mouse.up()
    const after = await panel.boundingBox()
    if (!after) throw new Error("the sheet has no box")
    expect(Math.abs(after.x - sheet.x)).toBeLessThan(2)
    expect(Math.abs(after.y - sheet.y)).toBeLessThan(2)
    expect(Math.abs(after.width - sheet.width)).toBeLessThan(2)
  })

  test("Polish names the fold, and the panel has no Zamknij", async ({ page }) => {
    await page.goto("/?feedbackLang=pl")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal).not.toContainText("zwinąć do ikony, przesunąć albo zamknąć")
    await modal.getByRole("button", { name: "Ołkidołki" }).click()
    await finishReading(page)
    const bar = page.locator("[data-testing='bar']")
    await expect(bar.getByRole("button", { name: "Zwiń do ikony" })).toHaveCount(0)
    await expect(bar.getByRole("button", { name: "Przesuń" })).toBeVisible()
    await expect(bar.getByRole("button", { name: "Ukryj do następnej wizyty" })).toBeVisible()
    await bar.getByRole("button", { name: "Oceń stronę" }).click()
    const panel = page.locator("[data-testing='panel']")
    await expect(panel.getByRole("button", { name: "Zwiń do przycisku" })).toBeVisible()
    await expect(panel.getByRole("button", { name: "O tym teście" })).toBeVisible()
    await expect(panel.getByRole("button", { name: "Zamknij" })).toHaveCount(0)
    await expect(panel).not.toContainText("Zamknij")
  })
})

test.describe("feedback unlocks at the end", () => {
  test("no button before the end, then once, then straight away without a link", async ({
    page,
  }) => {
    const posts: string[] = []
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/api/telemetry")) {
        posts.push(request.postData() ?? "")
      }
    })
    await page.goto("/?tester=Ada")
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "Start reading" })
      .click()
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)
    await page.evaluate(() => document.getElementById("jan")?.scrollIntoView({ block: "start" }))
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const card = page.locator("[data-testing='achievement']")
    await expect(card).toBeVisible()
    await expect(card).toContainText("Achievement unlocked")
    await expect(card).toContainText("You made it to the very end!")
    await expect(card).toContainText("Feedback is open. Tell me everything.")
    await expect(card).toHaveClass(/is-open/)
    await expect(page.locator("[data-testing='confetti']")).toHaveCount(0)
    await expect(page.locator("[data-testing='bar']")).toBeVisible()
    await expect(page.locator("[data-testing='arrow']")).toBeAttached()
    const gap = await page.evaluate(() => {
      const bar = document.querySelector("[data-testing='bar']")
      const path = document.querySelector("[data-testing='arrow'] path")
      if (!(bar instanceof HTMLElement) || !(path instanceof SVGPathElement)) return null
      const match = (path.getAttribute("d") ?? "").match(/Q[\d.-]+,[\d.-]+ ([\d.-]+),([\d.-]+)/)
      if (!match?.[2]) return null
      return bar.getBoundingClientRect().top - Number(match[2])
    })
    expect(gap).toBeGreaterThan(8)
    expect(gap).toBeLessThan(14)
    await expect
      .poll(() => posts.some((body) => body.includes('"type":"feedback_unlocked"')))
      .toBe(true)
    const event = posts.find((body) => body.includes("feedback_unlocked")) ?? ""
    expect(event).toMatch(/"elapsedMs":\d+/)

    await card.click()
    await expect(card).toHaveCount(0)
    await expect(page.locator("[data-testing='bar']")).toBeVisible()

    await page.evaluate(() => sessionStorage.clear())
    await page.goto("/")
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator("[data-testing='modal']")).toHaveCount(0)
    await expect(page.locator("[data-testing='achievement']")).toHaveCount(0)
    await expect(page.locator("[data-testing='bar']")).toBeVisible()
    await expect(page.locator("[data-testing='bar']")).toContainText("Leave feedback")
  })

  test("a variant switch before the end does not open the button", async ({ page }) => {
    await page.goto("/?test&copy=a")
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "Start reading" })
      .click()
    await page.goto("/?copy=b")
    await expect(page.locator("[data-testing='modal']")).toHaveCount(0)
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)
  })
})

test.describe("with motion", () => {
  test.use({
    viewport: { width: 1280, height: 820 },
    contextOptions: { reducedMotion: "no-preference" },
  })

  test("a move clips the words and does not scale the shell", async ({ page }) => {
    await rememberVisit(page)
    await page.goto(withoutIntro("/?test"))
    await expect(page.locator("[data-testing='bar']")).toBeVisible()
    const during = await page.evaluate(() => {
      const button = document.querySelector("[data-testing='feedback']")
      if (!(button instanceof HTMLElement)) return null
      button.click()
      const surface = document.querySelector("[data-testing='panel']")
      const content = document.querySelector("[data-testing='panel'] .testing-content")
      const shell = document.querySelector("[data-testing='panel'] .testing-shell")
      return {
        content: content instanceof HTMLElement ? content.style.transform : "",
        shell: shell instanceof HTMLElement ? shell.style.transform : "",
        clip: surface instanceof HTMLElement ? surface.style.clipPath : "",
        shellWidth: shell instanceof HTMLElement ? shell.style.width : "",
      }
    })
    expect(during?.content ?? "").not.toMatch(/scale\(/)
    expect(during?.shell ?? "").not.toMatch(/scale\(/)
    expect(during?.clip ?? "").toContain("inset")
    expect(during?.shellWidth ?? "").not.toBe("")
  })

  test("the sheet stays opaque while the page changes", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __openTransitions: number }
      w.__openTransitions = 0
      const start = document.startViewTransition?.bind(document)
      if (!start) return
      document.startViewTransition = (...args: Parameters<typeof start>) => {
        w.__openTransitions += 1
        const transition = start(...args)
        const close = () => {
          w.__openTransitions -= 1
        }
        transition.finished.then(close, close)
        return transition
      }
    })
    await rememberVisit(page)
    await page.setViewportSize({ width: 1280, height: 820 })
    await page.goto(withoutIntro("/?test"))
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await expect(panel).toBeVisible()
    // The open morph clips the sheet down to the button. Sampling during that
    // clip lands on the title, or on the page showing through. The claim here
    // is the arrived sheet, once the page underneath changes.
    await expect(panel).not.toHaveClass(/is-moving/)
    await page.mouse.move(160, 420)
    const before = await page.evaluate(() => window.scrollY)
    await page.mouse.wheel(0, 1400)
    // The page underneath has changed. The point is taken then: the titlebar's
    // hairline sits one pixel under its box, and a 3×3 shot centred a pixel off
    // the padding lands on that line whenever the panel rests on a half pixel.
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 200)
    // A scene change is a view transition. While one runs, the page is drawn from its
    // snapshots and the hit test lands on the root, not the sheet. The animations of a
    // transition only exist after its update callback and its first frame, which a loaded
    // machine can put well after the scroll, so "no animation is running" is true both
    // before a transition starts and after it ends. The wrapper installed above counts
    // each transition from the moment it is requested to the moment it finishes. The sheet
    // is read once none is open and the scroll has stopped. One pixel, in the padding: a
    // 3×3 centred a pixel off the point lands on the titlebar hairline.
    const read = await page.evaluate(async () => {
      const open = () => (window as unknown as { __openTransitions: number }).__openTransitions
      const deadline = performance.now() + 4000
      let last = -1
      let same = 0
      while (performance.now() < deadline && (same < 4 || open() > 0)) {
        await new Promise((resolve) => setTimeout(resolve, 50))
        const y = Math.round(window.scrollY)
        same = y === last ? same + 1 : 0
        last = y
      }
      const node = document.querySelector("[data-testing='panel']")
      const body = node?.querySelector(".testing-scroll, .testing-body")
      if (!(node instanceof HTMLElement) || !(body instanceof HTMLElement)) return null
      const bg = getComputedStyle(node).backgroundColor
      const pad = body.getBoundingClientRect()
      const box = node.getBoundingClientRect()
      const ink = "p, span, legend, label, button, h2, h3, h4, a, input, textarea"
      const x = Math.round(pad.left + 48)
      const y = Math.round(pad.top + 8)
      const clear = [-2, 0, 2].every((dx) =>
        [-2, 0, 2].every((dy) => {
          const near = document.elementFromPoint(x + dx, y + dy)
          return near instanceof HTMLElement && node.contains(near) && !near.matches(ink)
        })
      )
      if (!clear) return null
      return { x, y, bg, top: box.top }
    })
    if (!read) throw new Error("the panel has no fill")
    expect(read.bg).not.toBe("transparent")
    expect(read.bg).not.toBe("rgba(0, 0, 0, 0)")
    const shot = await page.screenshot({
      clip: { x: read.x, y: read.y, width: 1, height: 1 },
    })
    const still = await page.evaluate(() => {
      const node = document.querySelector("[data-testing='panel']")
      return node instanceof HTMLElement ? node.getBoundingClientRect().top : null
    })
    expect(
      Math.abs((still ?? 0) - read.top),
      "the sheet moved between the sample and the shot"
    ).toBeLessThan(1)
    const pixel = centerPixel(shot)
    const fill = parseColor(read.bg)
    expect(Math.abs(pixel.r - fill.r)).toBeLessThan(28)
    expect(Math.abs(pixel.g - fill.g)).toBeLessThan(28)
    expect(Math.abs(pixel.b - fill.b)).toBeLessThan(28)
  })

  test("the tour unlocks at the last stop and the card, not before", async ({ page }) => {
    await page.goto(withoutIntro("/?test"))
    await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "Start reading" })
      .click()
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)
    await page.locator(".ui-rail__stop[data-id='look']").click()
    await expect(page.locator(".ui-rail__stop[data-id='look']")).toHaveClass(/is-nearest/, {
      timeout: 8000,
    })
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)
    await page.evaluate(() => document.getElementById("jan")?.scrollIntoView({ block: "center" }))
    const card = page.locator("[data-testing='achievement']")
    await expect(card).toBeVisible()
    await expect(page.locator("[data-testing='confetti']").first()).toBeAttached()
    await expect(card).toHaveClass(/is-open/, { timeout: 4000 })
    await expect(page.locator("[data-testing='bar']")).toBeVisible()
    await expect(page.locator("[data-testing='arrow'].is-drawn")).toBeAttached()
    const gap = await page.evaluate(() => {
      const bar = document.querySelector("[data-testing='bar']")
      const path = document.querySelector("[data-testing='arrow'] path")
      if (!(bar instanceof HTMLElement) || !(path instanceof SVGPathElement)) return null
      const match = (path.getAttribute("d") ?? "").match(/Q[\d.-]+,[\d.-]+ ([\d.-]+),([\d.-]+)/)
      if (!match?.[2]) return null
      return bar.getBoundingClientRect().top - Number(match[2])
    })
    expect(gap).toBeGreaterThan(8)
    expect(gap).toBeLessThan(14)
  })

  test("the modal and the panel clear the rail labels", async ({ page }) => {
    await page.goto(withoutIntro("/?test"))
    await expect(page.locator("html")).toHaveAttribute("data-tour", /.+/)
    await expect(page.locator(".ui-rail__label").first()).toBeVisible()
    await expect.poll(() => clearOfLabels(page, "[data-testing='modal']")).toBe("")
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "Start reading" })
      .click()
    await finishReading(page)
    await page.getByRole("button", { name: "Leave feedback" }).click()
    await expect(page.locator("[data-testing='panel']")).toBeVisible()
    await expect.poll(() => clearOfLabels(page, "[data-testing='panel']")).toBe("")
  })
})

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("the testing layer is absent and the page is the current draft", async ({ page }) => {
    await page.goto("/?copy=a&tester=Ada&feedbackLang=pl")
    await expect(page.locator("[data-testing]")).toHaveCount(0)
    await expect(page.locator(".message .headline")).toContainText("clear at a glance")
    await expect(page.locator(".message .headline")).not.toContainText("understood in seconds")
  })
})

function clearOfLabels(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const node = document.querySelector(sel)
    if (!(node instanceof HTMLElement)) return "missing"
    const box = node.getBoundingClientRect()
    for (const label of document.querySelectorAll(".ui-rail__label")) {
      if (!(label instanceof HTMLElement)) continue
      const style = getComputedStyle(label)
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0)
        continue
      const rect = label.getBoundingClientRect()
      if (rect.width < 2 || rect.height < 2) continue
      const clear =
        box.right <= rect.left ||
        box.left >= rect.right ||
        box.bottom <= rect.top ||
        box.top >= rect.bottom
      if (!clear) return `${Math.round(box.right)} overlaps ${Math.round(rect.left)}`
    }
    return ""
  }, selector)
}

async function endsFit(panel: ReturnType<Page["locator"]>) {
  return panel.locator(".testing-scale").evaluateAll((scales) => {
    for (const scale of scales) {
      const choices = scale.querySelector(".testing-choices")
      const ends = scale.querySelector(".testing-ends")
      if (!(choices instanceof HTMLElement) || !(ends instanceof HTMLElement)) return "missing"
      const row = choices.getBoundingClientRect()
      const spans = [...ends.querySelectorAll("span")]
      const first = spans[0]
      const second = spans[1]
      if (!(first instanceof HTMLElement) || !(second instanceof HTMLElement)) return "spans"
      const a = first.getBoundingClientRect()
      const b = second.getBoundingClientRect()
      if (a.left < row.left - 1 || b.right > row.right + 1 || a.right > row.right + 1) return "past"
      if (a.width > row.width * 0.5 + 1 || b.width > row.width * 0.5 + 1) return "half"
      if (b.left - a.right < 16) return "gap"
    }
    return ""
  })
}

function parseColor(value: string) {
  const match = value.match(/rgba?\(([^)]+)\)/)
  const parts = (match?.[1] ?? "").split(",").map((part) => Number.parseFloat(part.trim()))
  return { r: parts[0] ?? 0, g: parts[1] ?? 0, b: parts[2] ?? 0 }
}

function centerPixel(png: Buffer) {
  let offset = 8
  let width = 0
  let height = 0
  let colorType = 6
  const idat: Buffer[] = []
  while (offset + 8 <= png.length) {
    const length = png.readUInt32BE(offset)
    const type = png.toString("ascii", offset + 4, offset + 8)
    const data = png.subarray(offset + 8, offset + 8 + length)
    if (type === "IHDR") {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      colorType = data[9] ?? 6
    } else if (type === "IDAT") idat.push(data)
    else if (type === "IEND") break
    offset += 12 + length
  }
  const channels = colorType === 6 ? 4 : 3
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * channels
  const out = Buffer.alloc(height * stride)
  let src = 0
  for (let row = 0; row < height; row += 1) {
    const filter = raw[src] ?? 0
    src += 1
    const start = row * stride
    const prev = start - stride
    for (let i = 0; i < stride; i += 1) {
      const sample = raw[src] ?? 0
      src += 1
      const left = i >= channels ? (out[start + i - channels] ?? 0) : 0
      const up = row > 0 ? (out[prev + i] ?? 0) : 0
      const upLeft = row > 0 && i >= channels ? (out[prev + i - channels] ?? 0) : 0
      let value = sample
      if (filter === 1) value = (sample + left) & 255
      else if (filter === 2) value = (sample + up) & 255
      else if (filter === 3) value = (sample + Math.floor((left + up) / 2)) & 255
      else if (filter === 4) {
        const guess = left + up - upLeft
        const pa = Math.abs(guess - left)
        const pb = Math.abs(guess - up)
        const pc = Math.abs(guess - upLeft)
        const nearest = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft
        value = (sample + nearest) & 255
      }
      out[start + i] = value
    }
  }
  const x = Math.min(width - 1, Math.max(0, Math.floor(width / 2)))
  const y = Math.min(height - 1, Math.max(0, Math.floor(height / 2)))
  const index = (y * width + x) * channels
  return { r: out[index] ?? 0, g: out[index + 1] ?? 0, b: out[index + 2] ?? 0 }
}

async function pick(panel: ReturnType<Page["locator"]>, legend: string, value: string) {
  await panel
    .getByRole("group", { name: legend })
    .getByRole("radio", { name: value, exact: true })
    .click()
}

/** The JSON bodies posted to the telemetry endpoint, in order. */
function collectPosts(page: Page): Record<string, unknown>[] {
  const bodies: Record<string, unknown>[] = []
  page.on("request", (request) => {
    if (request.method() !== "POST" || !request.url().endsWith("/api/telemetry")) return
    bodies.push(JSON.parse(request.postData() ?? "{}") as Record<string, unknown>)
  })
  return bodies
}

test.describe("the welcome says what is recorded, with a switch (#330)", () => {
  test("What I record is closed, opens on a click, and the switch off keeps the device back", async ({
    page,
  }) => {
    const posts = collectPosts(page)
    await page.goto("/?test")
    const modal = page.locator("[data-testing='modal']")
    const more = modal.getByRole("button", { name: "What I record" })
    await expect(more).toHaveAttribute("aria-expanded", "false")
    await expect(modal.locator("#testing-environment")).toHaveAttribute("inert", "")
    await more.click()
    await expect(modal.locator("#testing-environment")).not.toHaveAttribute("inert", "")
    await expect(more).toHaveAttribute("aria-expanded", "true")
    const toggle = modal.getByRole("switch", { name: "Record my device and place" })
    await expect(toggle).toBeChecked()
    await expect(modal.locator("[data-testing='environment-off']")).not.toBeVisible()
    await toggle.setChecked(false, { force: true })
    await expect(modal.locator("[data-testing='environment-off']")).toBeVisible()
    await modal.getByRole("button", { name: "Start reading" }).click()
    await expect.poll(() => posts.filter((post) => post.type === "session_start").length).toBe(1)
    const start = posts.find((post) => post.type === "session_start")
    expect(start?.shareEnvironment).toBe(false)
    expect(start).not.toHaveProperty("device")
  })

  test("left on, the start carries the device with its screen", async ({ page }) => {
    const posts = collectPosts(page)
    await page.goto("/?test")
    const modal = page.locator("[data-testing='modal']")
    await modal.getByRole("button", { name: "Start reading" }).click()
    await expect.poll(() => posts.filter((post) => post.type === "session_start").length).toBe(1)
    const start = posts.find((post) => post.type === "session_start")
    expect(start?.shareEnvironment).toBe(true)
    expect(start).toHaveProperty("device.screen")
  })
})

test.describe("the welcome asks for no praise and for one tap (feedback v2, F1)", () => {
  test("the first line asks for what did not work, and the persona is optional", async ({
    page,
  }) => {
    await page.goto("/?tester=Ada")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal.locator("[data-testing='anti-praise']")).toHaveText(
      "Imagine you don't know me and just landed here for the first time. I'm not looking for praise – honest notes on anything that feels unclear, dull, or wouldn't convince you to reach out are what help most."
    )
    // The note about which language is being worked on.
    await expect(modal).toContainText("focusing on the EN copy")
    const group = modal.getByRole("radiogroup", { name: /Who you are/ })
    await expect(group.getByRole("radio")).toHaveCount(6)
    await expect(modal.locator("#testing-persona-label")).toHaveText("Who you are (Optional)")
    for (const name of [
      "Hiring / leading a team",
      "Founder / business",
      "Design / product",
      "Tech / dev",
      "Outside tech",
      "I do something else…",
    ]) {
      await expect(group.getByRole("radio", { name })).not.toBeChecked()
    }
    await modal.getByRole("button", { name: "Start reading" }).click()
    await expect(modal).toHaveCount(0)
  })

  test("the persona is kept for the session and sent with session_start", async ({ page }) => {
    const posts = collectPosts(page)
    await page.goto("/?tester=Ada&copy=c")
    const modal = page.locator("[data-testing='modal']")
    await modal.getByRole("radio", { name: "Design / product" }).check({ force: true })
    expect(await page.evaluate(() => sessionStorage.getItem("strm.testing.persona"))).toBe("design")
    // Nothing is sent while the welcome is open: the start carries what was tapped.
    expect(posts.filter((post) => post.type === "session_start")).toEqual([])
    await modal.getByRole("button", { name: "Start reading" }).click()
    await expect.poll(() => posts.filter((post) => post.type === "session_start").length).toBe(1)
    const start = posts.find((post) => post.type === "session_start")
    expect(start).toMatchObject({
      schemaVersion: 2,
      type: "session_start",
      persona: "design",
      variantRated: "c",
      testerName: "Ada",
    })
    await page.reload()
    expect(await page.evaluate(() => sessionStorage.getItem("strm.testing.persona"))).toBe("design")
    await page.waitForLoadState("networkidle")
    expect(posts.filter((post) => post.type === "session_start")).toHaveLength(1)
  })

  test("a tester who taps nothing is still counted, with no persona", async ({ page }) => {
    const posts = collectPosts(page)
    await page.goto("/?tester=Ada")
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "Start reading" })
      .click()
    await expect.poll(() => posts.filter((post) => post.type === "session_start").length).toBe(1)
    expect(posts.find((post) => post.type === "session_start")).toMatchObject({
      schemaVersion: 2,
      persona: "",
      variantRated: "",
    })
  })

  test("leaving with the welcome still open sends the start once", async ({ page }) => {
    const posts = collectPosts(page)
    await page.goto("/?tester=Ada&copy=a")
    await page
      .locator("[data-testing='modal']")
      .getByRole("radio", { name: "Tech / dev" })
      .check({ force: true })
    await page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"))
      window.dispatchEvent(new Event("pagehide"))
    })
    await expect.poll(() => posts.filter((post) => post.type === "session_start").length).toBe(1)
    expect(posts.find((post) => post.type === "session_start")).toMatchObject({
      persona: "tech",
      variantRated: "a",
    })
  })

  test("the rated variant is the link's, and survives switching and a reload", async ({ page }) => {
    const posts = collectPosts(page)
    await page.goto("/?tester=Ada&copy=b")
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "Start reading" })
      .click()
    await finishReading(page)
    await page.locator(".ui-blob__title").focus()
    await page.keyboard.press("Enter")
    await page.locator("[data-blob='settings']").click()
    await page.locator("[data-blob='copy'] select").selectOption("a")
    await expect(page).toHaveURL(/[?&]copy=a(&|$)/)
    await page.reload()

    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await expect(panel.locator("[data-testing='variant']")).toContainText("version A")
    await expect(panel.locator("[data-testing='rated']")).toHaveText(
      "The scores are about version B, the one you started with."
    )
    await pick(panel, Q.clarity, "4")
    await pick(panel, Q.level, "5")
    await pick(panel, Q.conviction, "3")
    // Two variants were on screen, so the favourite is asked; it is not the rating.
    await panel.getByRole("radio", { name: "Version A" }).check({ force: true })
    await panel.getByRole("button", { name: "Send the note" }).click()
    await expect(panel.locator("[data-testing='thanks']")).toBeVisible()
    const note = posts.find((post) => post.type === "feedback_submitted")
    expect(note).toMatchObject({ schemaVersion: 2, variantRated: "b", favorite: "a" })
    const start = posts.find((post) => post.type === "session_start")
    expect(start).toMatchObject({ variantRated: "b" })
  })

  test("the rated line is absent while the reader is on the rated variant", async ({ page }) => {
    await rememberVisit(page)
    await page.goto("/?tester=Ada&copy=b")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await expect(panel.locator("[data-testing='variant']")).toContainText("version B")
    await expect(panel.locator("[data-testing='rated']")).toHaveCount(0)
  })

  test("Polish has the line and the persona, and no slash-gendered forms", async ({ page }) => {
    await page.goto("/?tester=Ada&fl=pl")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal.locator("[data-testing='anti-praise']")).toContainText(
      "Nie szukam pochwał – "
    )
    const group = modal.getByRole("radiogroup", { name: /Kim jesteś/ })
    await expect(group.getByRole("radio")).toHaveCount(6)
    await expect(modal.locator("#testing-persona-label")).toHaveText("Kim jesteś (Opcjonalnie)")
    await expect(group.getByRole("radio", { name: "Spoza branży IT" })).toBeAttached()
    await expect(group.getByRole("radio", { name: "Robię coś innego…" })).toBeAttached()
    await expect(modal.getByRole("button", { name: "Ołkidołki" })).toBeVisible()
    const tiles = modal.locator(".testing-tile__title")
    await expect(tiles).toHaveCount(2)
    for (const title of await tiles.all()) {
      const text = await title
        .locator("span")
        .nth(1)
        .evaluate((node) => node.textContent ?? "")
      expect(text.charCodeAt(0), text).toBe(160)
      expect(text).toContain("\u00A0min")
      const tops = await title.evaluate((node) =>
        [...node.querySelectorAll("span")].map((span) => span.getBoundingClientRect().top)
      )
      expect(Math.abs((tops[0] ?? 0) - (tops[1] ?? 1))).toBeLessThan(2)
    }
  })

  test("something else becomes the chip, and the chips show a hover", async ({ page }) => {
    const posts = collectPosts(page)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto("/?tester=Ada")
    const modal = page.locator("[data-testing='modal']")
    const other = modal.locator("[data-testing='persona-other']")
    const field = modal.getByRole("textbox", { name: "I do something else…" })
    await expect(other).not.toHaveClass(/is-open/)
    await expect(field).toBeHidden()
    const chip = modal.locator(".testing-persona .testing-choice", { hasText: "Design / product" })
    const span = chip.locator("span")
    const before = await span.evaluate((node) => getComputedStyle(node).backgroundColor)
    await chip.hover()
    const after = await span.evaluate((node) => getComputedStyle(node).backgroundColor)
    expect(after).not.toBe(before)
    await modal.getByRole("radio", { name: "I do something else…" }).click()
    await expect(other).toHaveClass(/is-open/)
    await expect(field).toBeFocused()
    await expect(field).toHaveAttribute("placeholder", "What I do…")
    const chipBox = await other.locator(".testing-choice span").boundingBox()
    const fieldBox = await field.boundingBox()
    if (!chipBox || !fieldBox) throw new Error("no boxes")
    expect(Math.abs(fieldBox.height - chipBox.height)).toBeLessThan(2)
    await field.fill("product analyst")
    await field.blur()
    await expect(other).toHaveClass(/is-open/)
    await field.fill("")
    await field.blur()
    await expect(other).not.toHaveClass(/is-open/)
    await modal.getByRole("radio", { name: "I do something else…" }).click()
    await field.fill("product analyst")
    await modal.getByRole("radio", { name: "Design / product" }).click()
    await expect(other).not.toHaveClass(/is-open/)
    await modal.getByRole("radio", { name: "I do something else…" }).click()
    await expect(field).toHaveValue("product analyst")
    await modal.getByRole("button", { name: "Start reading" }).click()
    await expect
      .poll(() => posts.find((post) => post.type === "session_start"))
      .toMatchObject({
        persona: "other",
        personaNote: "product analyst",
      })
  })

  for (const lang of ["en", "pl"] as const) {
    for (const width of [390, 1280]) {
      test(`the other field's focus ring is not clipped (${lang} ${width})`, async ({ page }) => {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
        const path = lang === "pl" ? "/?tester=Ada&fl=pl" : "/?tester=Ada"
        await page.goto(path)
        const name = lang === "pl" ? "Robię coś innego…" : "I do something else…"
        const modal = page.locator("[data-testing='modal']")
        await modal.getByRole("radio", { name }).click()
        const field = modal.getByRole("textbox", { name })
        await expect(field).toBeFocused()
        const clipped = await field.evaluate((node) => {
          const ring = 2 + 2
          const box = node.getBoundingClientRect()
          const outline = {
            left: box.left - ring,
            right: box.right + ring,
            top: box.top - ring,
            bottom: box.bottom + ring,
          }
          const clippedBy: string[] = []
          let parent = node.parentElement
          while (parent) {
            const style = getComputedStyle(parent)
            const clips = [style.overflow, style.overflowX, style.overflowY].some(
              (value) => value !== "visible"
            )
            if (clips) {
              const edge = parent.getBoundingClientRect()
              if (
                outline.left < edge.left - 0.5 ||
                outline.right > edge.right + 0.5 ||
                outline.top < edge.top - 0.5 ||
                outline.bottom > edge.bottom + 0.5
              ) {
                clippedBy.push(parent.className || parent.tagName)
              }
            }
            parent = parent.parentElement
          }
          return clippedBy
        })
        expect(clipped, clipped.join(", ")).toEqual([])
      })
    }
  }
})

/** Contrast ratio of two rgb() strings (WCAG relative luminance). */
function contrast(a: string, b: string): number {
  const light = (value: string) => {
    const { r, g, b: blue } = parseColor(value)
    const lin = (channel: number) => {
      const c = channel / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(blue)
  }
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

test.describe("the form (feedback v2, F2)", () => {
  test("asks the three questions in the config's words, with their anchors", async ({ page }) => {
    await rememberVisit(page)
    await page.goto("/?tester=Ada&copy=b")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    const scales: [string, string, string][] = [
      [Q.clarity, "Still guessing", "Crystal clear"],
      [Q.level, "Someone who executes", "Someone who shapes the product"],
      [Q.conviction, "Keep looking", "I'd reach out now"],
    ]
    for (const [question, low, high] of scales) {
      const group = panel.getByRole("group", { name: question })
      await expect(group.getByRole("radio")).toHaveCount(5)
      await expect(group).toContainText(low)
      await expect(group).toContainText(high)
      // A screen reader hears both ends with the group, not only 1 to 5.
      await expect(group).toHaveAccessibleDescription(new RegExp(low))
      await expect(group).toHaveAccessibleDescription(new RegExp(high))
    }
    const friction = panel.getByRole("textbox", { name: Q.friction })
    await expect(friction).toHaveAttribute(
      "placeholder",
      "A sentence, or a quote from the page that felt off…"
    )
    // The old form's questions are gone.
    await expect(panel).not.toContainText("Visuals & flow")
    await expect(panel).not.toContainText("How do the texts read?")
    expect(await endsFit(panel)).toBe("")
    // One variant seen: nothing to compare, so no favourite and no reasons.
    await expect(panel.getByRole("group", { name: "Which version do you prefer?" })).toHaveCount(0)
    await expect(panel.locator("[data-testing='reasons']")).toHaveCount(0)
  })

  test("a keyboard user answers the scale with arrows and gets sent to the first gap", async ({
    page,
  }) => {
    await rememberVisit(page)
    await page.goto("/?tester=Ada")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    const group = panel.getByRole("group", { name: Q.level })
    await group.getByRole("radio").first().focus()
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await expect(group.getByRole("radio", { name: "3", exact: true })).toBeChecked()
    await panel.getByRole("button", { name: "Send the note" }).click()
    await expect(panel.getByRole("alert")).toContainText("Choose a score")
    // Focus lands on the first unanswered scale, not on the page behind.
    await expect(
      panel.getByRole("group", { name: Q.clarity }).getByRole("radio").first()
    ).toBeFocused()
  })

  test("sending posts one v2 note and no v1 one", async ({ page }) => {
    const posts = collectPosts(page)
    await page.goto("/?tester=Ada&copy=c")
    await page
      .locator("[data-testing='modal']")
      .getByRole("radio", { name: "Hiring / leading a team" })
      .check({ force: true })
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "Start reading" })
      .click()
    await finishReading(page)
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await pick(panel, Q.clarity, "4")
    await pick(panel, Q.level, "2")
    await pick(panel, Q.conviction, "5")
    await panel.getByRole("textbox", { name: Q.friction }).fill("  The second screen lost me.  ")
    const sent = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/telemetry") &&
        (response.request().postData() ?? "").includes("feedback_submitted")
    )
    await panel.getByRole("button", { name: "Send the note" }).click()
    expect((await sent).ok()).toBe(true)
    await expect(panel.locator("[data-testing='thanks']")).toContainText("Thanks, Ada.")
    const notes = posts.filter((post) => post.type === "feedback_submitted")
    expect(notes).toHaveLength(1)
    expect(notes[0]).toMatchObject({
      schemaVersion: 2,
      variantRated: "c",
      persona: "hiring",
      scores: { clarity: 4, level: 2, conviction: 5 },
      favorite: "one",
      favoriteReasons: [],
      friction: "The second screen lost me.",
      signature: "Ada",
      testerName: "Ada",
      feedbackLang: "en",
    })
    expect(String(notes[0]?.submissionId)).toMatch(/^[A-Za-z0-9._:-]{8,80}$/)
    for (const key of ["comment", "copy"]) expect(notes[0]).not.toHaveProperty(key)
    expect((notes[0]?.scores as Record<string, number>).visuals).toBeUndefined()

    // A second note from the same session is its own submission.
    await panel.getByRole("button", { name: "Leave another note" }).click()
    await pick(panel, Q.clarity, "5")
    await pick(panel, Q.level, "5")
    await pick(panel, Q.conviction, "5")
    await panel.getByRole("button", { name: "Send the note" }).click()
    await expect(panel.locator("[data-testing='thanks']")).toBeVisible()
    const again = posts.filter((post) => post.type === "feedback_submitted")
    expect(again).toHaveLength(2)
    expect(again[1]?.submissionId).not.toBe(again[0]?.submissionId)
    expect(again[1]).toMatchObject({ friction: "" })
  })

  test("the favourite and its reasons are sent when two variants were seen", async ({ page }) => {
    await rememberVisit(page)
    const posts = collectPosts(page)
    await page.goto("/?tester=Ada&copy=a")
    await page.goto("/?copy=b")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    const reasons = panel.getByRole("group", { name: /Why that one\?/ })
    await expect(reasons.getByRole("checkbox")).toHaveCount(4)
    for (const name of [
      "Concrete, no fluff",
      "Human, light tone",
      "Sounds most senior",
      "Explains the process best",
    ]) {
      await expect(reasons.getByRole("checkbox", { name })).not.toBeChecked()
    }
    await pick(panel, Q.clarity, "3")
    await pick(panel, Q.level, "3")
    await pick(panel, Q.conviction, "3")
    // The favourite is required once two variants were seen; the reasons are not.
    await panel.getByRole("button", { name: "Send the note" }).click()
    await expect(panel).toContainText("Choose which version you prefer.")
    await panel.getByRole("radio", { name: "Version B" }).check({ force: true })
    await reasons.getByRole("checkbox", { name: "Sounds most senior" }).check({ force: true })
    await reasons.getByRole("checkbox", { name: "Concrete, no fluff" }).check({ force: true })
    await panel.getByRole("button", { name: "Send the note" }).click()
    await expect(panel.locator("[data-testing='thanks']")).toBeVisible()
    const note = posts.find((post) => post.type === "feedback_submitted")
    expect(note).toMatchObject({
      schemaVersion: 2,
      variantRated: "a",
      favorite: "b",
      favoriteReasons: ["concrete", "senior"],
    })
  })

  test("Polish asks the same questions in its own words", async ({ page }) => {
    await rememberVisit(page)
    await page.goto("/?tester=Ada&fl=pl")
    await page.getByRole("button", { name: "Oceń stronę" }).click()
    const panel = page.locator("[data-testing='panel']")
    const group = panel.getByRole("group", {
      name: "Jak odbierasz skalę i poziom tego, co oferuję?",
    })
    await expect(group).toContainText("Zwykły wykonawca")
    await expect(group).toContainText("Partner produktowy")
    await expect(
      panel.getByRole("group", { name: /z jakim problemem warto się do mnie zgłosić/ })
    ).toBeVisible()
    await expect(panel.getByRole("group", { name: /Gdybyś szukał\(a\) teraz kogoś/ })).toBeVisible()
    await expect(panel.getByRole("textbox", { name: /Co było najmniej jasne/ })).toBeVisible()
    expect(await endsFit(panel)).toBe("")
  })

  test("the signature is the welcome's name, and a change reaches the note", async ({ page }) => {
    await rememberVisit(page)
    const posts = collectPosts(page)
    await page.goto("/?tester=Ada")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await expect(panel).toContainText("Signed: Ada")
    await panel.getByRole("button", { name: "Change the signature" }).click()
    const input = panel.getByRole("textbox", { name: "Your name or nickname" })
    await input.fill("Ada L.")
    await input.press("Enter")
    await expect(panel).toContainText("Signed: Ada L.")
    await pick(panel, Q.clarity, "3")
    await pick(panel, Q.level, "3")
    await pick(panel, Q.conviction, "3")
    await panel.getByRole("button", { name: "Send the note" }).click()
    await expect(panel.locator("[data-testing='thanks']")).toBeVisible()
    expect(posts.find((post) => post.type === "feedback_submitted")).toMatchObject({
      signature: "Ada L.",
      testerName: "Ada L.",
    })
  })

  test("on a phone the keyboard does not cover Send", async ({ page }) => {
    // Chromium here has no on-screen keyboard. The layer reads the visual viewport, so the
    // test shrinks that, the way a phone does when the keyboard opens.
    await page.addInitScript(() => {
      const fake = Object.assign(new EventTarget(), {
        height: window.innerHeight,
        width: window.innerWidth,
        offsetTop: 0,
        offsetLeft: 0,
        scale: 1,
      })
      Object.defineProperty(window, "visualViewport", { value: fake, configurable: true })
      Object.defineProperty(window, "__keyboard", {
        value: (covered: number) => {
          fake.height = window.innerHeight - covered
          fake.dispatchEvent(new Event("resize"))
        },
      })
    })
    await rememberVisit(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/?tester=Ada")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    const send = panel.getByRole("button", { name: "Send the note" })
    await expect(send).toBeInViewport()
    await panel.getByRole("textbox", { name: Q.friction }).focus()
    await page.evaluate(() =>
      (window as unknown as { __keyboard(px: number): void }).__keyboard(340)
    )
    await expect(page.locator("[data-testing-root]")).toHaveAttribute("data-keyboard", "")
    const visible = 844 - 340
    const sendBox = await send.boundingBox()
    const panelBox = await panel.boundingBox()
    if (!sendBox || !panelBox) throw new Error("no boxes")
    expect(sendBox.y + sendBox.height).toBeLessThanOrEqual(visible)
    expect(panelBox.y).toBeGreaterThanOrEqual(0)
    expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(visible)
    // The field being typed in is on the visible part of the sheet too.
    const area = await panel.getByRole("textbox", { name: Q.friction }).boundingBox()
    if (!area) throw new Error("no field")
    expect(area.y).toBeGreaterThanOrEqual(panelBox.y)
    await expect
      .poll(
        async () =>
          ((await panel.getByRole("textbox", { name: Q.friction }).boundingBox())?.y ?? 0) +
          ((await panel.getByRole("textbox", { name: Q.friction }).boundingBox())?.height ?? 0)
      )
      .toBeLessThanOrEqual(sendBox.y)
    await page.evaluate(() => (window as unknown as { __keyboard(px: number): void }).__keyboard(0))
    await expect(page.locator("[data-testing-root]")).not.toHaveAttribute("data-keyboard", "")
  })

  test("the submit button sits on the right", async ({ page }) => {
    await rememberVisit(page)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto("/?tester=Ada")
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    const foot = panel.locator(".testing-form > .testing-foot")
    const send = panel.getByRole("button", { name: "Send the note" })
    const footBox = await foot.boundingBox()
    const sendBox = await send.boundingBox()
    if (!footBox || !sendBox) throw new Error("no boxes")
    expect(sendBox.x).toBeGreaterThan(footBox.x + footBox.width / 2)
    expect(sendBox.x + sendBox.width).toBeGreaterThan(footBox.x + footBox.width - 48)
    await panel.getByRole("button", { name: "PL", exact: true }).click()
    const sendPl = panel.getByRole("button", { name: "Wyślij opinię" })
    const placed = await sendPl.boundingBox()
    const footPl = await foot.boundingBox()
    if (!placed || !footPl) throw new Error("no boxes")
    expect(placed.x).toBeGreaterThan(footPl.x + footPl.width / 2)
  })
})

test.describe("the hidden notice (#252)", () => {
  test.use({ colorScheme: "dark", viewport: { width: 1280, height: 800 } })

  test("keeps its padding, reads on its fill, and stays off the card's links", async ({ page }) => {
    await rememberVisit(page)
    await page.goto("/")
    await page.locator("[data-testing='bar']").waitFor()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await page.locator("[data-testing='hide']").click()
    const note = page.locator("[data-testing='hidden']")
    await expect(note).toBeVisible()
    // Past its entrance, so the box is the settled one.
    await expect(note).toHaveCSS("opacity", "1")
    const measured = await note.evaluate((node) => {
      const style = getComputedStyle(node)
      const rect = node.getBoundingClientRect()
      const links = [...document.querySelectorAll("#jan a, #work a")]
        .map((link) => link.getBoundingClientRect())
        .filter((box) => box.width > 0 && box.height > 0)
      const hits = links.filter(
        (box) =>
          box.left < rect.right &&
          box.right > rect.left &&
          box.top < rect.bottom &&
          box.bottom > rect.top
      )
      return {
        padding: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft],
        fill: style.backgroundColor,
        ink: style.color,
        border: style.borderTopWidth,
        links: links.length,
        hits: hits.length,
        rect: [rect.left, rect.top, rect.width, rect.height],
      }
    })
    expect(measured.padding.map((value) => Number.parseFloat(value))).toEqual([12, 16, 12, 16])
    expect(measured.border).toBe("1px")
    expect(contrast(measured.ink, measured.fill)).toBeGreaterThan(4.5)
    expect(measured.links, "the card's links were found").toBeGreaterThan(0)
    expect(measured.hits, `the note ${measured.rect} covers a card link`).toBe(0)
  })

  test("sits where the button was, and in the viewport on a phone too", async ({ page }) => {
    await rememberVisit(page)
    await page.goto("/")
    const bar = page.locator("[data-testing='bar']")
    const was = await bar.boundingBox()
    await page.locator("[data-testing='hide']").click()
    const note = page.locator("[data-testing='hidden']")
    await expect(note).toBeVisible()
    const now = await note.boundingBox()
    if (!was || !now) throw new Error("no boxes")
    expect(Math.abs(now.x + now.width - (was.x + was.width))).toBeLessThan(2)
    expect(Math.abs(now.y + now.height - (was.y + was.height))).toBeLessThan(2)
    await page.setViewportSize({ width: 390, height: 844 })
    const phone = await note.boundingBox()
    if (!phone) throw new Error("no box")
    expect(phone.x).toBeGreaterThanOrEqual(0)
    expect(phone.x + phone.width).toBeLessThanOrEqual(390)
  })
})
