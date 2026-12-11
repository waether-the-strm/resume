import { expect, test, type Page } from "@playwright/test"

// Real input: clicks, typing, and keys. The preview serves POST /api/telemetry.
// The layer is on only for a testing address (`?test`, `?tester=`, `?fl=`, …).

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
    await expect(modal).toContainText("is used only to improve this site.")
    await modal.getByRole("button", { name: "Got it" }).click()
    await page.goto("/")
    await expect(page.locator("[data-testing='bar']")).toBeVisible()
    expect(await page.locator("[data-blob='copy']").getAttribute("hidden")).toBeNull()
  })

  test("the bar moves from the keyboard, and hiding it leaves the way back", async ({ page }) => {
    await page.goto("/?test")
    await page.locator("[data-testing='modal']").getByRole("button", { name: "Got it" }).click()
    const bar = page.locator("[data-testing='bar']")
    const before = await bar.boundingBox()
    await bar.getByRole("button", { name: "Move" }).focus()
    await page.keyboard.press("ArrowLeft")
    await page.keyboard.press("ArrowDown")
    const after = await bar.boundingBox()
    if (!before || !after) throw new Error("the widget has no box")
    expect(after.x).toBeLessThan(before.x - 10)
    expect(after.y).toBeGreaterThan(before.y + 10)
    await bar.getByRole("button", { name: "Hide the bar" }).click()
    await expect(bar).toHaveCount(0)
    const note = page.locator("[data-testing='hidden']")
    await expect(note).toBeVisible()
    await expect(note).toBeFocused()
    await expect(note).toContainText("Reload the page")
    await expect(note).toContainText("testing link")
  })

  test("the first visit opens the modal, and dismiss leaves the bar", async ({ page }) => {
    await page.goto("/?test")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal).toBeVisible()
    await expect(modal).toContainText("This is a draft of the new site.")
    await expect(modal).toContainText("An honest first impression matters")
    await expect(modal).toContainText("menu at the bottom")
    await expect(modal).not.toContainText("shrink this feedback bar")
    await expect(modal).not.toContainText("in the corner")
    await modal.getByRole("button", { name: "Got it" }).click()
    await expect(modal).toHaveCount(0)
    const bar = page.locator("[data-testing='bar']")
    await expect(bar).toBeVisible()
    await expect(bar.getByRole("button", { name: "Leave feedback" })).toBeFocused()
    await expect(bar).not.toContainText("Copy ·")
  })

  test("Escape folds one level, and focus lands on what remains", async ({ page }) => {
    await page.goto("/?test")
    await expect(page.locator("[data-testing='modal']")).toBeVisible()
    await page.keyboard.press("Escape")
    const bar = page.locator("[data-testing='bar']")
    await expect(bar).toBeVisible()
    await expect(bar.getByRole("button", { name: "Leave feedback" })).toBeFocused()

    await bar.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await expect(panel).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(panel).toHaveCount(0)
    await expect(bar.getByRole("button", { name: "Leave feedback" })).toBeFocused()

    await page.keyboard.press("Escape")
    await expect(bar.getByRole("button", { name: "Expand" })).toBeFocused()
    await expect(bar.getByRole("button", { name: "Leave feedback" })).toHaveCount(0)
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-testing='hidden']")).toHaveCount(0)
    await expect(bar.getByRole("button", { name: "Expand" })).toBeVisible()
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
    await expect(page.locator("[data-testing='modal']")).toContainText(
      "To szkic mojej nowej strony."
    )
    await expect(page.locator("[data-testing='modal']")).toContainText("Formularz")
    await expect(page.locator("[data-testing='modal']")).toContainText("menu na dole")
    await expect(page).toHaveURL(/feedbackLang=pl/)
    await page
      .locator("[data-testing='modal']")
      .getByRole("button", { name: "EN", exact: true })
      .click()
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    await expect(page.locator("[data-testing='modal']")).toContainText(
      "This is a draft of the new site."
    )
  })

  test("a Polish page stays Polish when the testing layer is English", async ({ page }) => {
    await page.goto("/pl/?fl=en")
    await expect(page.locator("html")).toHaveAttribute("lang", "pl")
    await expect(page.locator(".message .headline")).toContainText("zrozumiały")
    await expect(page.locator("[data-testing='modal']")).toContainText(
      "This is a draft of the new site."
    )
    await page.keyboard.press("Escape")
    await expect(page.locator("html")).toHaveAttribute("lang", "pl")
    await expect(page.locator("[data-testing='bar']")).toContainText("Leave feedback")
  })

  test("?copy= still switches copy while the notes are in Polish", async ({ page }) => {
    await page.goto("/?copy=a&feedbackLang=pl&stage=2&t=0.5")
    await expect(page.locator(".message .headline")).toContainText("understood in seconds")
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal).toContainText("Jasne")
    await modal.getByRole("button", { name: "Jasne" }).click()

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
    await expect(page.locator("[data-testing='variant']")).toContainText("Czytasz wersję B tekstu.")
  })

  test("a name from the address greets them, and they can change it", async ({ page }) => {
    await page.goto("/?tester=Ada")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal).toContainText("Hi Ada! Thanks for being here.")
    await modal.getByRole("button", { name: "Not you? Change name" }).click()
    const field = modal.getByLabel("Your name or nickname")
    await field.fill("Bea")
    await field.press("Enter")
    await expect(modal).toContainText("Hi Bea! Thanks for being here.")
    await expect(page).toHaveURL(/tester=Bea/)
  })

  test("submitting a note shows thanks, then the bar carries a sent mark", async ({ page }) => {
    await page.goto("/?tester=Ada&copy=b")
    await page.locator("[data-testing='modal']").getByRole("button", { name: "Got it" }).click()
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

    await pick(panel, "Visuals & flow", "4")
    await pick(panel, "After scrolling, is it clear what I do?", "5")
    await pick(panel, "How do the texts read?", "3")
    await panel
      .getByRole("textbox", { name: "A few words from you" })
      .fill("The hierarchy is calm.")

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
    await panel.getByRole("button", { name: "Fold into the bar" }).click()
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
    await page.locator("[data-testing='modal']").getByRole("button", { name: "Got it" }).click()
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
    await pick(panel, "Visuals & flow", "2")
    await pick(panel, "After scrolling, is it clear what I do?", "2")
    await pick(panel, "How do the texts read?", "2")
    await panel.getByRole("button", { name: "Send the note" }).click()
    await expect(panel).toContainText("Choose which version you prefer.")
    expect(posts).toBe(0)
  })

  test("a missing score is said in the feedback language and is not sent", async ({ page }) => {
    await page.goto("/?fl=pl")
    await page.locator("[data-testing='modal']").getByRole("button", { name: "Jasne" }).click()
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
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto("/?test")
    await page.locator("[data-testing='modal']").getByRole("button", { name: "Got it" }).click()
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
    for (const phrase of ["Hard to look at", "I still don't know"]) {
      const lines = await panel
        .locator(".testing-ends span", { hasText: phrase })
        .evaluate((node) => node.getClientRects().length)
      expect(lines).toBe(1)
    }
  })

  test("a sent note can start another, and folds itself when nothing is focused", async ({
    page,
  }) => {
    await page.goto("/?tester=Ada")
    await page.locator("[data-testing='modal']").getByRole("button", { name: "Got it" }).click()
    await page.getByRole("button", { name: "Leave feedback" }).click()
    const panel = page.locator("[data-testing='panel']")
    await pick(panel, "Visuals & flow", "4")
    await pick(panel, "After scrolling, is it clear what I do?", "5")
    await pick(panel, "How do the texts read?", "3")
    await panel.getByRole("button", { name: "Send the note" }).click()
    await expect(panel.getByRole("button", { name: "Leave another note" })).toBeVisible()
    const box = await panel.boundingBox()
    const viewport = page.viewportSize()
    if (!box || !viewport) throw new Error("the panel has no box")
    expect(box.height).toBeLessThan(viewport.height * 0.6)
    await panel.getByRole("button", { name: "Leave another note" }).click()
    await expect(panel.locator("[data-testing='thanks']")).toHaveCount(0)
    await expect(panel.getByRole("button", { name: "Send the note" })).toBeVisible()

    await pick(panel, "Visuals & flow", "4")
    await pick(panel, "After scrolling, is it clear what I do?", "5")
    await pick(panel, "How do the texts read?", "3")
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
    await page.goto("/?test")
    await page.locator("[data-testing='modal']").getByRole("button", { name: "Got it" }).click()
    await page.getByRole("button", { name: "Hide the bar" }).click()
    const note = page.locator("[data-testing='hidden']")
    await expect(note).toBeVisible()
    await page.locator(".message .headline").click()
    await expect(note).toHaveCount(0)
    await expect(page.locator("[data-testing='bar']")).toHaveCount(0)

    await page.reload()
    await page.getByRole("button", { name: "Hide the bar" }).click()
    await expect(page.locator("[data-testing='hidden']")).toBeVisible()
    await expect(page.locator("[data-testing='hidden']")).toHaveCount(0, { timeout: 6000 })
    await expect(page.locator("[data-testing]")).toHaveCount(0)
  })

  test("the grip is a grab handle", async ({ page }) => {
    await page.goto("/?test")
    await page.locator("[data-testing='modal']").getByRole("button", { name: "Got it" }).click()
    const grip = page.locator("[data-testing='bar'] [data-testing='move']")
    await expect(grip).toHaveCSS("cursor", "grab")
    await expect(grip).toHaveAttribute("data-tip", "Move")
  })

  test("a wide panel leaves the page usable", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 820 })
    await page.goto("/?test")
    await page.locator("[data-testing='modal']").getByRole("button", { name: "Got it" }).click()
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

  test("the widget can shrink, move, and hide, and a reload brings the bar back", async ({
    page,
  }) => {
    await page.goto("/?test")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal).not.toContainText("shrink this feedback bar")
    await modal.getByRole("button", { name: "Got it" }).click()
    const bar = page.locator("[data-testing='bar']")

    await bar.getByRole("button", { name: "Leave feedback" }).click()
    await page
      .locator("[data-testing='panel']")
      .getByRole("button", { name: "Fold into the bar" })
      .click()
    await expect(bar.getByRole("button", { name: "Shrink to an icon" })).toBeVisible()

    await bar.getByRole("button", { name: "Shrink to an icon" }).click()
    await expect(bar.getByRole("button", { name: "Expand" })).toBeVisible()
    await expect(bar.getByRole("button", { name: "Leave feedback" })).toHaveCount(0)

    const before = await bar.boundingBox()
    const grip = await bar.getByRole("button", { name: "Move" }).boundingBox()
    if (!before || !grip) throw new Error("the widget has no box")
    const startX = grip.x + grip.width / 2
    const startY = grip.y + grip.height / 2
    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.mouse.move(startX - 180, startY + 160, { steps: 12 })
    await page.mouse.up()

    const moved = await bar.boundingBox()
    if (!moved) throw new Error("the widget has no box")
    expect(moved.x).toBeLessThan(before.x - 100)
    expect(moved.y).toBeGreaterThan(before.y + 100)

    await page.reload()
    await expect(bar.getByRole("button", { name: "Expand" })).toBeVisible()
    const restored = await bar.boundingBox()
    if (!restored) throw new Error("the widget has no box")
    expect(Math.abs(restored.x - moved.x)).toBeLessThan(2)
    expect(Math.abs(restored.y - moved.y)).toBeLessThan(2)

    await bar.getByRole("button", { name: "Expand" }).click()
    await expect(bar.getByRole("button", { name: "Leave feedback" })).toBeVisible()
    const expanded = await bar.boundingBox()
    await page.reload()
    await expect(bar.getByRole("button", { name: "Shrink to an icon" })).toBeVisible()
    const expandedAgain = await bar.boundingBox()
    if (!expanded || !expandedAgain) throw new Error("the widget has no box")
    expect(Math.abs(expandedAgain.x - expanded.x)).toBeLessThan(2)
    expect(Math.abs(expandedAgain.y - expanded.y)).toBeLessThan(2)

    await bar.getByRole("button", { name: "Hide the bar" }).click()
    await expect(bar).toHaveCount(0)
    await expect(page.locator("[data-testing='hidden']")).toContainText("testing link")
    const stored = await page.evaluate(() => sessionStorage.getItem("strm.testing.place"))
    await page.reload()
    await expect(bar).toBeVisible()
    await expect(bar.getByRole("button", { name: "Leave feedback" })).toBeVisible()
    expect(await page.evaluate(() => sessionStorage.getItem("strm.testing.place"))).toBe(stored)
  })

  test("Polish names the fold, and the panel has no Zamknij", async ({ page }) => {
    await page.goto("/?feedbackLang=pl")
    const modal = page.locator("[data-testing='modal']")
    await expect(modal).not.toContainText("zwinąć do ikony, przesunąć albo zamknąć")
    await modal.getByRole("button", { name: "Jasne" }).click()
    const bar = page.locator("[data-testing='bar']")
    await expect(bar.getByRole("button", { name: "Zwiń do ikony" })).toBeVisible()
    await expect(bar.getByRole("button", { name: "Przesuń" })).toBeVisible()
    await expect(bar.getByRole("button", { name: "Ukryj pasek" })).toBeVisible()
    await bar.getByRole("button", { name: "Oceń stronę" }).click()
    const panel = page.locator("[data-testing='panel']")
    await expect(panel.getByRole("button", { name: "Zwiń do paska" })).toBeVisible()
    await expect(panel.getByRole("button", { name: "Zamknij" })).toHaveCount(0)
    await expect(panel).not.toContainText("Zamknij")
  })
})

test.describe("with motion", () => {
  test.use({
    viewport: { width: 1280, height: 820 },
    contextOptions: { reducedMotion: "no-preference" },
  })

  test("a move scales the shell and leaves the words alone", async ({ page }) => {
    await page.goto("/?test")
    await expect(page.locator("[data-testing='modal']")).toBeVisible()
    const during = await page.evaluate(() => {
      const button = document.querySelector("[data-testing='modal'] button.ui-pill")
      if (!(button instanceof HTMLElement)) return null
      button.click()
      const content = document.querySelector("[data-testing='bar'] .testing-content")
      const shell = document.querySelector("[data-testing='bar'] .testing-shell")
      return {
        content: content instanceof HTMLElement ? content.style.transform : "",
        shell: shell instanceof HTMLElement ? shell.style.transform : "",
      }
    })
    expect(during?.content ?? "").not.toMatch(/scale\(/)
    expect(during?.shell ?? "").toMatch(/scale\(/)
  })

  test("the modal and the panel clear the rail labels", async ({ page }) => {
    await page.goto("/?test")
    await expect(page.locator("html")).toHaveAttribute("data-tour", /.+/)
    await expect(page.locator(".ui-rail__label").first()).toBeVisible()
    await expect.poll(() => clearOfLabels(page, "[data-testing='modal']")).toBe("")
    await page.locator("[data-testing='modal']").getByRole("button", { name: "Got it" }).click()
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

async function pick(panel: ReturnType<Page["locator"]>, legend: string, value: string) {
  await panel
    .getByRole("group", { name: legend })
    .getByRole("radio", { name: value, exact: true })
    .click()
}
