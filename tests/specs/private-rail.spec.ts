import { expect, test, type Page } from "@playwright/test"
import { ROOMS } from "../../apps/site/src/lib/private-rooms.ts"
import { FRESH_PATH } from "../../apps/site/src/lib/private-shell.ts"
import { renderFrame } from "../../apps/site/src/worker/private-frame.ts"
import {
  PLACEHOLDER_STYLE,
  placeholderMeta,
  renderPlaceholder,
} from "../../apps/site/src/worker/private-placeholder.ts"

// The rail's badges are the same in every room (#508): a Worker page carries their data, a built
// page (the Lab, the Design system) asks the Worker for it once. Both are given one fixture here:
// the Worker page is drawn by its renderer, the endpoint answered with the same data, as the
// panel's specs do. The built pages come from the static preview.

const ago = (n: number): [string, string] => [
  new Date(Date.now() - n * 60_000).toISOString(),
  `row:${n}`,
]
// 3 notes, 2 invitations, 5 board times from the last minutes; one from a month ago, which a
// new browser does not count (it counts the last 7 days).
const fresh = {
  at: new Date().toISOString(),
  times: {
    notes: [1, 2, 3, 60 * 24 * 30].map(ago),
    invitations: [4, 5].map(ago),
    board: [6, 7, 8, 9, 10].map(ago),
  },
}
const expected = { notes: "3", invitations: "2", board: "5" }

const docs = ROOMS.find((r) => r.id === "docs")!

async function serveWorker(page: Page): Promise<void> {
  await page.route("**/_/docs/", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: renderFrame({
        url: new URL(docs.path, "http://localhost"),
        room: docs,
        title: docs.title,
        body: renderPlaceholder(docs),
        meta: placeholderMeta(docs),
        style: PLACEHOLDER_STYLE,
        stylesheet: null,
        fresh,
      }),
    })
  )
}

/** The rail's badges as a reader sees them: room id to the number shown, hidden ones left out. */
async function badges(page: Page): Promise<Record<string, string>> {
  return page
    .locator("#pf-rail [data-fresh]")
    .evaluateAll((chips) =>
      Object.fromEntries(
        chips
          .filter((chip) => !(chip as HTMLElement).hidden)
          .map((chip) => [
            (chip as HTMLElement).dataset.fresh,
            chip.querySelector("[data-n]")?.textContent,
          ])
      )
    )
}

test.describe("the rail's badges on a built page (#508)", () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test("the Lab and the Design system show the same numbers as a Worker page", async ({ page }) => {
    await serveWorker(page)
    let asked = 0
    await page.route(`**${FRESH_PATH}`, (route) => {
      asked += 1
      return route.fulfill({ status: 200, json: { at: fresh.at, times: fresh.times } })
    })
    await page.goto(docs.path)
    await expect(page.locator("html.js")).toBeAttached()
    await expect.poll(() => badges(page)).toEqual(expected)
    // A Worker page carries its data: it never asks.
    expect(asked).toBe(0)

    for (const path of ["/lab/", "/ui/", "/ui/tokens/"]) {
      const before = asked
      await page.goto(path)
      await expect.poll(() => badges(page), path).toEqual(expected)
      // One request a page view, no more.
      await page.waitForTimeout(300)
      expect(asked - before, path).toBe(1)
    }
  })

  test("a refusal or a failure draws no badge and opens no prompt", async ({ page }) => {
    for (const answer of [
      { status: 401 },
      { status: 500 },
      { status: 200, body: "not json" },
    ] as const) {
      await page.unroute(`**${FRESH_PATH}`)
      let asked = 0
      await page.route(`**${FRESH_PATH}`, (route) => {
        asked += 1
        return route.fulfill({ contentType: "application/json", ...answer })
      })
      const dialogs: string[] = []
      page.on("dialog", (dialog) => {
        dialogs.push(dialog.type())
        void dialog.dismiss()
      })
      await page.goto("/lab/")
      await expect.poll(() => asked).toBe(1)
      await page.waitForTimeout(200)
      expect(await badges(page), String(answer.status)).toEqual({})
      expect(dialogs).toEqual([])
    }
  })

  test("a built page does not count as having seen a room", async ({ page }) => {
    await page.route(`**${FRESH_PATH}`, (route) =>
      route.fulfill({ status: 200, json: { at: fresh.at, times: fresh.times } })
    )
    await page.goto("/lab/")
    await expect.poll(() => badges(page)).toEqual(expected)
    const stored = await page.evaluate(() => [
      localStorage.getItem("strm-private-seen"),
      sessionStorage.getItem("strm-private-visit"),
    ])
    expect(stored).toEqual([null, null])
  })
})
