/**
 * Draws the share images from their sources in `tests/share-art/` (issue #156).
 *
 *   pnpm --filter @strm/tests exec node share-image.ts
 *
 * Each source is a self-contained page: one SVG with the gems, the line and the dust, and the few
 * words as HTML, in the site's own Recursive. Jan chose them on 19 Dec 2026 in a design canvas:
 *
 * - `break.html`, "The break": strm.dev in gems, the dot shattered into the ball. The default for
 *   every page, so `en.png` and `pl.png`. The Polish card leaves out the English caption until Jan
 *   writes a Polish one (copy is his, never machine-substituted).
 * - `seed.html` and `night.html`: kept for the rotation that comes later; nothing links them yet.
 *
 * The pixel size is `shareWidth` × `shareHeight` in apps/site/src/lib/share.ts (1200×630). Each
 * file must stay under 300 KB, the size above which WhatsApp shows no preview. After a redraw, copy
 * the printed versions of en.png and pl.png into `shareVersion` in share.ts.
 */
import { createHash } from "node:crypto"
import { readFileSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { chromium } from "@playwright/test"
import { shareHeight, shareWidth } from "../apps/site/src/lib/share.ts"

const here = dirname(fileURLToPath(import.meta.url))
const sources = join(here, "share-art")
const directory = join(here, "../apps/site/public/share")
const limit = 300 * 1024

const cards = [
  { source: "break.html", file: "en.png", caption: true },
  { source: "break.html", file: "pl.png", caption: false },
  { source: "seed.html", file: "seed.png", caption: true },
  { source: "night.html", file: "night.png", caption: true },
] as const

const browser = await chromium.launch()
try {
  const page = await browser.newPage({
    viewport: { width: shareWidth, height: shareHeight },
    deviceScaleFactor: 1,
  })
  for (const card of cards) {
    await page.goto(pathToFileURL(join(sources, card.source)).href)
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    if (!card.caption) await page.addStyleTag({ content: ".caption { display: none; }" })
    const file = join(directory, card.file)
    await page.screenshot({ path: file, type: "png" })
    const size = statSync(file).size
    if (size > limit) throw new Error(`${card.file} is ${size} B, over ${limit} B`)
    const version = createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 10)
    console.log(
      `${card.file} from ${card.source}, ${(size / 1024).toFixed(0)} KB, version ${version}`
    )
  }
} finally {
  await browser.close()
}
