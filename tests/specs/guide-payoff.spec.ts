import { expect, test, type Page } from "@playwright/test"
import { withoutIntro } from "../intro.ts"

// #247, Jan 14 Dec 2026: the line under the look title is gone in both languages. It restated
// the picture. The corner title still ends above the scene.
test.use({ contextOptions: { reducedMotion: "no-preference" } })

const viewports = [
  { width: 360, height: 640 },
  { width: 390, height: 664 },
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
] as const

const paths = ["/", "/pl/"] as const

const gone = ["Same words, read twice", "Te same słowa, czytane dwa razy"]

/** The corner title and the top of the scene's visible content, in screen pixels. */
async function stack(page: Page) {
  return page.evaluate(() => {
    const box = (element: Element) => element.getBoundingClientRect()
    const guide = document.querySelector<HTMLElement>(".guide")!
    const title = guide.querySelector(".step[data-for='3'] .title")!
    const blocks = [...document.querySelectorAll<HTMLElement>(".message .blk")].filter(
      (block) => Number(getComputedStyle(block).opacity) > 0.5 && box(block).height > 0
    )
    return {
      titleBottom: box(title).bottom,
      top: Math.min(...blocks.map((block) => box(block).top)),
    }
  })
}

for (const viewport of viewports) {
  for (const path of paths) {
    test(`the look title has no caption and stays above the scene at ${viewport.width}×${viewport.height} (${path})`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport)
      await page.goto(withoutIntro(path))
      await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate(() => {
        const track = document.querySelector<HTMLElement>(".track")!
        const data = JSON.parse(track.dataset.track!) as {
          stops: { id: string; travel: number; hold: number }[]
        }
        let end = 0
        let at = 0
        for (const item of data.stops) {
          const from = end + item.travel
          end = from + item.hold
          if (item.id === "look") at = (from + end) / 2
        }
        const top = track.getBoundingClientRect().top + window.scrollY
        window.scrollTo(0, top + at * document.querySelector<HTMLElement>(".stage")!.offsetHeight)
      })
      await expect(page.locator(".guide")).toHaveAttribute("data-step", "3")
      await expect(page.locator(".guide")).toHaveAttribute("data-pay", "")
      await expect(page.locator(".message")).toHaveAttribute("data-skin", "look")
      await expect(page.locator(".guide .pay")).toHaveCount(0)
      const said = await page.locator(".guide").innerText()
      for (const caption of gone) {
        expect(said, "the caption is not under the title").not.toContain(caption)
      }
      const read = await stack(page)
      expect(read.titleBottom, "the corner title ends above the content").toBeLessThanOrEqual(
        read.top + 0.5
      )
    })
  }
}
