// The words as a picture, for the gems to look through (gems.ts): each word drawn where it
// stands, in its own face, into one canvas the size of the view. The shader samples it through
// the stone's facets, so the letters bend at the bevels and end at the stone's edge.
//
// A 2D canvas cannot set the variable axes the cover uses (`MONO`, `wght`), so the words go
// through an SVG image: SVG text takes `font-variation-settings`, and the page's own font files
// are laid into the SVG as data URLs (an SVG image cannot load anything from outside).

export interface LayerWord {
  text: string
  /** The word's CSS declarations: family, size, weight, axes, spacing. */
  font: string
  /** The word's box on the page: its size is kept, its place is the atlas's. */
  rect: { x: number; y: number; w: number; h: number }
}

export interface Slot {
  x: number
  y: number
  w: number
  h: number
}

/** Each word gets a slot of its own, on shelves, so a stone never sees a neighbour's letters
 *  (the title's lines overlap in their boxes). */
export function pack(
  words: readonly LayerWord[],
  width: number,
  gap = 6
): { slots: Slot[]; height: number } {
  const slots: Slot[] = []
  let x = gap
  let y = gap
  let shelf = 0
  for (const w of words) {
    if (x + w.rect.w + gap > width && x > gap) {
      x = gap
      y += shelf + gap
      shelf = 0
    }
    slots.push({ x, y, w: w.rect.w, h: w.rect.h })
    x += w.rect.w + gap
    shelf = Math.max(shelf, w.rect.h)
  }
  return { slots, height: y + shelf + gap }
}

/** Where the baseline sits in a box of this face, as a share of the box's height from its top. */
function baselineShare(font: string): number {
  const get = (k: string) => new RegExp(`${k}:([^;]+)`).exec(font)?.[1]?.trim() ?? ""
  const ctx = document.createElement("canvas").getContext("2d")
  if (!ctx) return 0.78
  ctx.font = `${get("font-style")} ${get("font-weight")} ${get("font-size")} ${get("font-family")}`
  const m = ctx.measureText("Hg")
  const a = m.fontBoundingBoxAscent
  const d = m.fontBoundingBoxDescent
  return a + d > 0 ? a / (a + d) : 0.78
}

const escapeXml = (s: string): string => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`)

const toDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

/** The page's @font-face rules for these families, with their files laid in. */
async function fontFaces(families: Set<string>): Promise<string> {
  const out: string[] = []
  const norm = (f: string) => f.replace(/["']/g, "").trim().toLowerCase()
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      continue
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue
      const family = norm(rule.style.getPropertyValue("font-family"))
      if (!families.has(family)) continue
      const src = rule.style.getPropertyValue("src")
      const match = /url\(["']?([^"')]+)["']?\)/.exec(src)
      if (!match?.[1]) continue
      try {
        const url = new URL(match[1], sheet.href ?? location.href)
        const blob = await (await fetch(url)).blob()
        const data = await toDataUrl(blob)
        out.push(rule.cssText.replace(match[0], `url("${data}")`))
      } catch {
        // A face that will not load falls back to the next in the stack.
      }
    }
  }
  return out.join("\n")
}

/** Draws the words, white on clear, into their slots of a canvas `width` by `height`, times `dpr`. */
export async function textLayer(
  words: readonly LayerWord[],
  slots: readonly Slot[],
  width: number,
  height: number,
  dpr: number
): Promise<HTMLCanvasElement | undefined> {
  const families = new Set<string>()
  for (const w of words) {
    const family = /font-family:([^;]+)/.exec(w.font)?.[1] ?? ""
    for (const f of family.split(",")) families.add(f.replace(/["']/g, "").trim().toLowerCase())
  }
  const faces = await fontFaces(families)
  const shares = new Map<string, number>()
  const texts = words
    .map((w, i) => {
      const slot = slots[i]
      if (!slot) return ""
      const share = shares.get(w.font) ?? baselineShare(w.font)
      shares.set(w.font, share)
      const pad = Math.min(2, w.rect.h * 0.06)
      return (
        `<text x="${(slot.x + pad).toFixed(2)}" y="${(slot.y + slot.h * share).toFixed(2)}" ` +
        `textLength="${(slot.w - pad * 2).toFixed(2)}" lengthAdjust="spacing" ` +
        `style="${escapeXml(w.font)}">${escapeXml(w.text)}</text>`
      )
    })
    .join("")
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
    `viewBox="0 0 ${width} ${height}"><style>${faces}</style><g fill="#fff">${texts}</g></svg>`
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }))
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    const ctx = canvas.getContext("2d")
    if (!ctx) return undefined
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } catch {
    return undefined
  } finally {
    URL.revokeObjectURL(url)
  }
}
