import { expect, test } from "@playwright/test"

// Recursive has no U+2011. The font build maps it to a glyph, and the glyph decides how the
// "staff-level" on the card looks: U+2010 sits on a full 600-unit cell (a visible gap after the
// hyphen), the hyphen-minus is 450. The two must measure the same.
test("the non-breaking hyphen is as wide as the hyphen-minus", async ({ page }) => {
  await page.goto("/")
  await page.evaluate(() => document.fonts.ready)
  const widths = await page.evaluate(async () => {
    await document.fonts.load('800 44px "Recursive Variable"', "-‑")
    const probe = document.createElement("span")
    probe.style.cssText =
      'position:absolute;white-space:nowrap;font:800 44px "Recursive Variable",monospace;letter-spacing:0'
    document.body.append(probe)
    const measure = (text: string) => {
      probe.textContent = text
      return probe.getBoundingClientRect().width
    }
    return { plain: measure("a-a"), nonBreaking: measure("a‑a") }
  })
  expect(widths.nonBreaking).toBeCloseTo(widths.plain, 1)
})
