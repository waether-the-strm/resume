// Films a motion lab: holds the motion at a list of moments, takes a still of each, and lays
// the stills out as one contact sheet. A way to look at a motion without watching it: it shows
// what a single frame is, which is where a shape that is wrong for 20 ms hides.
//
//   node tests/lab-film.mjs <url> [options]
//
//   --out <dir>       where the stills and sheet.png go (default: tests/test-results/lab-film)
//   --scheme <name>   dark or light (default: dark)
//   --times <list>    moments in ms, comma separated; `snap` and `max` may be used, with an
//                     offset: 0,140,snap-20,snap+8,snap+60,max (default: a spread over the run)
//   --strain <list>   instead of scrubbing, hold the strain of a mouse held that many ms: the
//                     lab is opened at `<url>?strain=<ms>`. `800+40` is the split 40 ms after
//                     letting go at that moment (`&after=40`). Needs a lab that reads those.
//   --hint <list>     instead of scrubbing, hold the hint's round at those moments, in ms from the
//                     end of the last input: the lab is opened at `<url>?hint=<ms>`. Needs a lab
//                     that reads it. The moments of a round are on the lab's line.
//   --size <WxH>      the window, in CSS pixels (default 1280x800); 390x844 is a phone
//   --zoom            a close-up of the middle of the object, at three times the density
//   --target <css>    the object to frame (default: [data-split])
//
// The lab must follow the convention of the `motion-lab` skill: a range input `.lab__scrub`
// whose value is the moment in ms and which holds that moment on `input`, and a `.lab__readout`
// that says `snap <ms>` somewhere in its text. Run it against a dev server that is already up.
// It reads the page; it does not start or stop anything.

import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "@playwright/test"

const args = process.argv.slice(2)
const url = args.find((arg) => !arg.startsWith("--") && /^https?:/.test(arg))
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`)
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback
}
if (!url) {
  console.error(
    "usage: node tests/lab-film.mjs <url> [--out dir] [--scheme dark|light] [--times list] [--zoom]"
  )
  process.exit(1)
}

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(option("out", join(here, "test-results", "lab-film")))
const scheme = option("scheme", "dark")
const zoom = args.includes("--zoom")
const target = option("target", "[data-split]")
/** Room around the object in a still, in CSS pixels: it stretches past its box. */
const MARGIN = { x: 60, y: 22 }
/** A close-up is this wide, around the object's centre. */
const ZOOM_WIDTH = 300

mkdirSync(out, { recursive: true })
for (const file of readdirSync(out)) {
  if (/^(frame-.*\.png|sheet\.(png|html))$/.test(file)) rmSync(join(out, file))
}

const browser = await chromium.launch()
const [width, height] = option("size", "1280x800").split("x").map(Number)
const page = await browser.newPage({
  viewport: { width, height },
  colorScheme: scheme,
  deviceScaleFactor: zoom ? 3 : 2,
  reducedMotion: "no-preference",
})
const errors = []
page.on("console", (message) => message.type() === "error" && errors.push(message.text()))
page.on("pageerror", (error) => errors.push(String(error)))

await page.goto(url, { waitUntil: "networkidle" })
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(300)

const { max, snap } = await page.evaluate(() => ({
  max: Number(document.querySelector(".lab__scrub")?.max ?? 0),
  snap: Number(
    /snap (\d+)/.exec(document.querySelector(".lab__readout")?.textContent ?? "")?.[1] ?? 0
  ),
}))
if (!max) {
  console.error("No .lab__scrub with a length on this page: is it a lab, and is the motion on?")
  await browser.close()
  process.exit(1)
}

const spread = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9]
  .map((share) => `${Math.round(snap * share)}`)
  .concat(["snap-6", "snap+8", "snap+25", "snap+50", "snap+90", "snap+150", "snap+250", "max"])
const strains = option("strain", "")
  .split(",")
  .filter((word) => word.trim() !== "")
  .map((word) => {
    const match = /^(\d+)(?:\+(\d+))?$/.exec(word.trim())
    if (!match) throw new Error(`Not a held time: ${word}`)
    return { held: Number(match[1]), after: Number(match[2] ?? 0) }
  })
const hints = option("hint", "")
  .split(",")
  .filter((word) => word.trim() !== "")
  .map((word) => {
    if (!/^\d+$/.test(word.trim())) throw new Error(`Not a moment of the round: ${word}`)
    return Number(word.trim())
  })
const times = option("times", spread.join(","))
  .split(",")
  .map((word) => {
    const match = /^(snap|max)?([+-]?\d+)?$/.exec(word.trim())
    if (!match) throw new Error(`Not a moment: ${word}`)
    const base = match[1] === "snap" ? snap : match[1] === "max" ? max : 0
    return Math.min(max, Math.max(0, base + Number(match[2] ?? 0)))
  })

const box = await page.locator(target).boundingBox()
if (!box) throw new Error(`Nothing matches ${target}`)
const clip = zoom
  ? {
      x: box.x + box.width / 2 - ZOOM_WIDTH / 2,
      y: box.y - 8,
      width: ZOOM_WIDTH,
      height: box.height + 16,
    }
  : {
      x: box.x - MARGIN.x,
      y: box.y - MARGIN.y,
      width: box.width + 2 * MARGIN.x,
      height: box.height + 2 * MARGIN.y,
    }

const stills = []
if (hints.length > 0) {
  for (const [index, moment] of hints.entries()) {
    const address = new URL(url)
    address.searchParams.set("hint", String(moment))
    await page.goto(address.href, { waitUntil: "networkidle" })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(200)
    const name = `frame-${String(index).padStart(2, "0")}-${moment}.png`
    await page.screenshot({ path: join(out, name), clip })
    stills.push({ name, time: String(moment) })
  }
} else if (strains.length > 0) {
  for (const [index, { held, after }] of strains.entries()) {
    const address = new URL(url)
    address.searchParams.set("strain", String(held))
    if (after > 0) address.searchParams.set("after", String(after))
    await page.goto(address.href, { waitUntil: "networkidle" })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(200)
    const label = after > 0 ? `${held}+${after}` : `${held}`
    const name = `frame-${String(index).padStart(2, "0")}-${label}.png`
    await page.screenshot({ path: join(out, name), clip })
    stills.push({ name, time: label })
  }
} else {
  for (const [index, time] of times.entries()) {
    await page.evaluate((moment) => {
      const scrub = document.querySelector(".lab__scrub")
      scrub.value = String(moment)
      scrub.dispatchEvent(new Event("input", { bubbles: true }))
    }, time)
    const name = `frame-${String(index).padStart(2, "0")}-${time}.png`
    await page.screenshot({ path: join(out, name), clip })
    stills.push({ name, time })
  }
}

// The sheet is a page of its own, on disk, because a blank page may not load local images.
const cells = stills
  .map(
    ({ name, time }) =>
      `<div style="position:relative"><img src="${name}" style="width:100%;display:block">` +
      `<span style="position:absolute;left:4px;top:2px">${time} ms</span></div>`
  )
  .join("")
writeFileSync(
  join(out, "sheet.html"),
  `<body style="margin:0;background:#333;display:grid;grid-template-columns:1fr 1fr;gap:2px;` +
    `font:11px monospace;color:#fff;mix-blend-mode:normal">${cells}</body>`
)
const sheet = await browser.newPage({ viewport: { width: 1000, height: 600 } })
await sheet.goto(`file://${join(out, "sheet.html")}`)
await sheet.waitForTimeout(300)
await sheet.screenshot({ path: join(out, "sheet.png"), fullPage: true })
await browser.close()

console.log(`${stills.length} stills, snap at ${snap} ms of ${max} ms`)
console.log(join(out, "sheet.png"))
if (errors.length > 0) {
  console.error("The page reported errors:\n" + errors.join("\n"))
  process.exit(1)
}
