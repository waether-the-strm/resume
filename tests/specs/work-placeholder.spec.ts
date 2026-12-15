import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { expect, test } from "@playwright/test"
import { withoutIntro } from "../intro.ts"

// Selected work while it is being built (#182): previews hold three wireframe places a tester
// reads as unfinished, not cards that look real and cannot be opened. Production builds no
// section at all; seo.spec.ts checks that build.

const locales = [
  {
    path: "/",
    heading: "Selected work",
    note: "This part is still being built. It will show examples of my work and projects.",
    place: "Example",
    text: "A project goes here, with what I did and why.",
    after: "the card",
  },
  {
    path: "/pl/",
    heading: "Wybrane prace",
    note: "Ta część jest jeszcze w budowie. Pokażę tu przykłady mojej pracy i projektów.",
    place: "Przykład",
    text: "Tu będzie projekt: co zrobiłem i dlaczego.",
    after: "wizytówka",
  },
] as const

// Every project title in the collection, in every language: the section showed the featured
// ones as example cards before, and the home page now shows none of them.
const projects = fileURLToPath(new URL("../../apps/site/src/content/projects/", import.meta.url))
const projectTitles = readdirSync(projects).flatMap((language) =>
  readdirSync(join(projects, language))
    .filter((file) => file.endsWith(".yaml"))
    .map((file) => /^title:\s*(.+)$/m.exec(readFileSync(join(projects, language, file), "utf8")))
    .flatMap((match) => (match?.[1] ? [match[1].trim()] : []))
)

const normalise = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim()

for (const locale of locales) {
  test.describe(`selected work on ${locale.path}`, () => {
    test("renders three places under a note that says the section is being built", async ({
      page,
    }) => {
      await page.goto(`${locale.path}?stage=jan`)
      await expect(page.locator("#work")).toHaveText(locale.heading)
      expect(normalise(await page.locator(".work-note").textContent())).toBe(locale.note)
      const places = page.locator("ul.ui-work > li.is-placeholder")
      await expect(places).toHaveCount(3)
      await expect(page.locator("ul.ui-work > li:not(.is-placeholder)")).toHaveCount(0)
      for (const [index, place] of (await places.all()).entries()) {
        await place.scrollIntoViewIfNeeded()
        await expect(place).toBeVisible()
        expect(normalise(await place.locator("b").textContent())).toBe(
          `${locale.place} ${index + 1}`
        )
        expect(normalise(await place.locator(".ui-work__text").textContent())).toContain(
          locale.text
        )
        await expect(place.locator(".ui-work__visual")).toHaveAttribute("aria-hidden", "true")
      }
    })

    test("nothing in it can be clicked or focused, and nothing lifts", async ({ page }) => {
      await page.goto(`${locale.path}?stage=jan`)
      const work = page.locator("ul.ui-work")
      await expect(
        work.locator("a, button, input, select, textarea, [tabindex], [role='link'], [onclick]")
      ).toHaveCount(0)
      await expect(page.locator(".work-note a, .work-note button")).toHaveCount(0)
      const place = work.locator("> li").first()
      await place.scrollIntoViewIfNeeded()
      await place.hover()
      await expect(place).toHaveCSS("cursor", "auto")
      await expect(place).toHaveCSS("translate", "none")
      await expect(place).toHaveCSS("border-top-style", "dashed")
      await expect(place.locator(".ui-work__visual")).toHaveCSS("border-bottom-style", "dashed")
    })

    test("the old example projects are gone from the home page", async ({ page }) => {
      await page.goto(locale.path)
      const main = normalise(await page.locator("main").textContent())
      expect(projectTitles.length).toBeGreaterThan(3)
      for (const title of projectTitles) expect(main).not.toContain(title)
      await expect(page.locator("main [data-project]")).toHaveCount(0)
      await expect(page.locator("main a[href*='/work/']")).toHaveCount(0)
    })
  })

  test.describe(`the card stop on ${locale.path}`, () => {
    test.use({ contextOptions: { reducedMotion: "no-preference" } })

    test("with the places on screen, the guide still names the card and leads to it", async ({
      page,
    }) => {
      await page.goto(withoutIntro(locale.path))
      await expect(page.locator("html")).toHaveAttribute("data-tour", "on")
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await expect(page.locator("ul.ui-work > li").last()).toBeInViewport()
      const after = page.locator(".ui-blob__stop.is-current")
      await expect(after).toHaveAttribute("data-stop", "after")
      await expect(after.locator(".ui-blob__label")).toHaveText(locale.after)

      await page.goto(`${locale.path}?stage=0&t=0`)
      await page.locator(".ui-blob__id").click()
      await expect(page.locator(".card")).toBeInViewport()
    })
  })
}
