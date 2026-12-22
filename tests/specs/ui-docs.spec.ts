import { expect, test } from "@playwright/test"
import { UI_ENTRIES, UI_PAGES } from "../../apps/site/src/lib/ui-catalogue.ts"

// The design system's pages (/ui): one room of tabs drawn from the catalogue, every primitive in
// a section of one anatomy, a rail of sections on the right, and the system's own primitives
// doing the work (segments for the switches, the rail, the stats, the tabs in one row).

test("the Overview indexes every primitive of the catalogue, linked to its section", async ({
  page,
}) => {
  await page.goto("/ui/")
  for (const entry of UI_ENTRIES) {
    const page_ = UI_PAGES.find((each) => each.id === entry.page)!
    await expect(page.locator(`#ui-index a[href="${page_.path}#ui-${entry.id}"]`)).toHaveText(
      entry.name
    )
  }
})

for (const ui of UI_PAGES.filter((each) => each.id !== "overview" && each.id !== "tokens")) {
  test(`${ui.path}: each primitive has its section, head, stage and what it reads`, async ({
    page,
  }) => {
    await page.goto(ui.path)
    const entries = UI_ENTRIES.filter((entry) => entry.page === ui.id)
    await expect(page.locator("[data-ui-section]")).toHaveCount(entries.length)
    for (const entry of entries) {
      const section = page.locator(`#ui-${entry.id}`)
      await expect(section.locator(`#h-${entry.id}`)).toHaveText(entry.name)
      await expect(section.locator(".ui-spec__classes code").first()).toHaveText(entry.classes[0]!)
      await expect(section.locator(".ui-spec__lead").first()).not.toBeEmpty()
      // Code in a lead is set as code, never left as markdown.
      await expect(section.locator(".ui-spec__lead").first()).not.toContainText("`")
      await expect(section.locator(".ui-spec__reads summary")).toContainText(
        `${entry.files.length} file`
      )
    }
    await expect(page.locator("[data-ui-rail] .ui-rail__stop")).toHaveCount(entries.length)
  })
}

test("the rail of sections follows the scroll, and its arrows step", async ({ page }) => {
  await page.goto("/ui/controls/")
  const rail = page.locator("[data-ui-rail]")
  await expect(rail.locator('[aria-current="true"]')).toHaveAttribute("data-target", "ui-pill")
  await expect(rail.locator('.ui-rail__arrow[data-dir="-1"]')).toBeDisabled()
  await rail.locator('.ui-rail__arrow[data-dir="1"]').click()
  await expect(rail.locator('[aria-current="true"]')).toHaveAttribute("data-target", "ui-segs")
  await page.locator("#ui-keys").scrollIntoViewIfNeeded()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(rail.locator('[aria-current="true"]')).toHaveAttribute("data-target", "ui-keys")
  await expect(rail.locator('.ui-rail__arrow[data-dir="1"]')).toBeDisabled()
})

test("quick clicks on the rail's arrow keep every step, while the page still scrolls", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto("/ui/surfaces/")
  const rail = page.locator("[data-ui-rail]")
  const next = rail.locator('.ui-rail__arrow[data-dir="1"]')
  await expect(rail.locator('[aria-current="true"]')).toHaveAttribute("data-target", "ui-nest")
  await next.click()
  await next.click()
  await next.click()
  await expect(rail.locator('[aria-current="true"]')).toHaveAttribute("data-target", "ui-work")
})

test("code samples are coloured by ui-code roles only, and follow the theme", async ({ page }) => {
  await page.goto("/ui/surfaces/")
  const sample = page.locator("#ui-code .ui-code").first()
  await expect(sample).toHaveAttribute("tabindex", "0")
  const styles = await page
    .locator(".ui-code [style]")
    .evaluateAll((spans) => [...new Set(spans.map((span) => span.getAttribute("style")))])
  expect(styles.length).toBeGreaterThan(0)
  for (const style of styles)
    expect(style).toMatch(/^(color:var\(--code-[a-z]+\);?|font-[a-z]+:[a-z]+;?)+$/)
  const nameIn = async () =>
    sample
      .locator("span", { hasText: "ui-stat__room" })
      .first()
      .evaluate((span) => getComputedStyle(span).color)
  const light = await nameIn()
  await page.locator(".ui-segs[data-switch='theme'] button[data-value='dark']").click()
  expect(await nameIn()).not.toBe(light)
})

test("the theme switch is a segment group, and its choice moves the thumb", async ({ page }) => {
  await page.goto("/ui/tokens/")
  const group = page.locator(".ui-segs[data-switch='theme']")
  await group.locator("button[data-value='dark']").click()
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark")
  await expect(group.locator("button[data-value='dark']")).toHaveAttribute("aria-pressed", "true")
  await expect(group.locator(".ui-segs__thumb")).toHaveCount(1)
})

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("the room's tabs keep one row, the current one in view, and nothing overflows", async ({
    page,
  }) => {
    await page.goto("/ui/navigation/")
    const row = page.locator(".pf-tabs ul")
    const tops = await row
      .locator("a")
      .evaluateAll((links) => links.map((link) => Math.round(link.getBoundingClientRect().top)))
    expect(new Set(tops).size).toBe(1)
    const visible = await row.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const here = el.querySelector('[aria-current="page"]')!.getBoundingClientRect()
      return here.left >= box.left - 1 && here.right <= box.right + 1
    })
    expect(visible).toBe(true)
    await expect(row).toHaveAttribute("data-more", /start|both/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })

  test("a section opened from the index lands with its name below the frame's bar", async ({
    page,
  }) => {
    await page.goto("/ui/")
    await page
      .locator('#ui-index a[href$="#ui-rules"], .ui-rail__stop[data-target="ui-rules"]')
      .first()
      .click()
    await expect(page).toHaveURL(/#ui-rules$/)
    await expect(async () => {
      const bar = await page.locator(".pf-bar").evaluate((el) => el.getBoundingClientRect().bottom)
      const head = await page.locator("#h-rules").evaluate((el) => el.getBoundingClientRect().top)
      expect(head).toBeGreaterThanOrEqual(bar)
    }).toPass()
  })

  test("what a primitive reads wraps inside its fold, and the tiles' labels keep one line", async ({
    page,
  }) => {
    await page.goto("/ui/surfaces/")
    for (const fold of await page.locator(".ui-spec__reads").all()) {
      await fold.locator("summary").click()
      const outside = await fold.evaluate((el) => {
        const edge = el.getBoundingClientRect().right
        return [...el.querySelectorAll(".spec code")].filter(
          (code) => code.getBoundingClientRect().right > edge + 1
        ).length
      })
      expect(outside).toBe(0)
    }
    await page.goto("/ui/")
    // One line: the label keeps its row's height (a wrapped arrow would grow it).
    const grown = await page
      .locator(".pf-tiles .ui-stat__room")
      .evaluateAll((labels) =>
        labels.filter(
          (label) =>
            label.getBoundingClientRect().height >
            parseFloat(getComputedStyle(label).minBlockSize) + 1
        )
      )
    expect(grown.length).toBe(0)
  })
})
