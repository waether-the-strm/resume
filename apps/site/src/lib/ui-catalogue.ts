// The catalogue of strm-ui: every page of the design system and every primitive on it, as data.
// The room's tabs, the Overview's index, each section's head and the page's rail all read it, so
// a primitive is added in one place: an entry here and a <Specimen id="…"> on its page.
//
// What a primitive is for comes from its own CSS file, the comment at its top (the first
// paragraph), unless the entry says it better in `lead`. Its tokens are read from
// `tokens/component.css` by prefix. Nothing here restates a value.

import { privateHref } from "./stage"

export type UiPageId = "overview" | "tokens" | "controls" | "surfaces" | "navigation" | "motion"

export interface UiPage {
  id: UiPageId
  /** The tab's label and the page's heading. */
  label: string
  path: string
  /** One line: what the page holds. */
  line: string
}

export const UI_PAGES: readonly UiPage[] = [
  {
    id: "overview",
    label: "Overview",
    path: "/ui/",
    line: "What strm-ui is, its rules, and every primitive in one index.",
  },
  {
    id: "tokens",
    label: "Tokens",
    path: "/ui/tokens/",
    line: "Colour, type, space, radius and motion, read from the CSS the site ships.",
  },
  {
    id: "controls",
    label: "Controls",
    path: "/ui/controls/",
    line: "What a reader presses, picks or steps with.",
  },
  {
    id: "surfaces",
    label: "Surfaces",
    path: "/ui/surfaces/",
    line: "What content sits on, and how a surface opens, grows and closes.",
  },
  {
    id: "navigation",
    label: "Navigation",
    path: "/ui/navigation/",
    line: "Where the reader is, and the marks and counts that say what is there.",
  },
  {
    id: "motion",
    label: "Motion",
    path: "/ui/motion/",
    line: "The parts that move or arrive: the blob, the spark, the text entrances.",
  },
]

export type UiLayer = "public" | "app"

export interface UiEntry {
  /** The section's id on its page (`#ui-<id>`). */
  id: string
  name: string
  /** The classes a page writes, the block first. */
  classes: string[]
  page: Exclude<UiPageId, "overview" | "tokens">
  /** Under `packages/strm-ui/src/`: the CSS first (its header is the default lead), then any script. */
  files: string[]
  /** Component-token prefixes, without the dashes (`pill` for `--pill-*`). */
  tokens: string[]
  /** `public` ships in index.css; `app` only in the private app layer (app.css). */
  layer: UiLayer
  /** Better than the file's header, when it is. Plain text; `backticks` mark code. */
  lead?: string
}

export const UI_ENTRIES: readonly UiEntry[] = [
  // Controls
  {
    id: "pill",
    name: "Buttons",
    classes: ["ui-pill", "ui-pill is-quiet"],
    page: "controls",
    files: ["components/pill.css"],
    tokens: ["pill"],
    layer: "public",
    lead: "The filled pill is the one action that matters in a view, and there is one per view. The quiet pill is the second action, and it only stands beside a filled one: the same box, the accent as its line and its ink, the page as its ground. Its line is an inset shadow, so the two measure the same and can stand in one row without a step.",
  },
  {
    id: "segs",
    name: "Segments",
    classes: [
      "ui-segs",
      "ui-segs__track",
      "ui-segs__item",
      "ui-segs--m",
      "ui-segs--s",
      "ui-segs--secondary",
      "ui-segs-field",
    ],
    page: "controls",
    files: ["components/segs.css", "segs.js"],
    tokens: ["segs"],
    layer: "app",
    lead: "One choice out of a few, side by side in one frame. Always one row: on a narrow column the options scroll sideways, the edge with more behind it fades, and the chosen one is brought into view. Its fill slides to a new choice as one shape. Three sizes, a primary and a secondary fill, and a name on top, beside, or none.",
  },
  {
    id: "switch",
    name: "Switch",
    classes: ["ui-switch"],
    page: "controls",
    files: ["components/switch.css"],
    tokens: ["switch"],
    layer: "app",
  },
  {
    id: "keys",
    name: "Arrow keys",
    classes: ["ui-keys"],
    page: "controls",
    files: ["components/keys.css", "components/keys-podium.css"],
    tokens: ["key"],
    layer: "public",
  },
  // Surfaces
  {
    id: "nest",
    name: "Concentric radii",
    classes: ["ui-nest", "ui-panel__bar"],
    page: "surfaces",
    files: ["utilities/nest.css", "components/panel.css"],
    tokens: [],
    layer: "public",
    lead: "An outer corner follows the child at that edge, plus padding and border. Change the padding and watch the ends move with it.",
  },
  {
    id: "card",
    name: "Card",
    classes: ["ui-panel", "ui-kicker", "ui-mark", "ui-paths"],
    page: "surfaces",
    files: ["components/panel.css", "components/paths.css"],
    tokens: ["panel", "mark", "paths"],
    layer: "public",
  },
  {
    id: "message",
    name: "Message",
    classes: ["ui-w", "type-display", "ui-tiles", "ui-rule", "ui-pill"],
    page: "surfaces",
    files: ["components/words.css", "components/tiles.css"],
    tokens: ["message", "tiles", "equation"],
    layer: "public",
    lead: "The home page's message, assembled by the component the home page uses: words that can move one by one, a short numbered list, a rule, the pill.",
  },
  {
    id: "work",
    name: "Work",
    classes: ["ui-work"],
    page: "surfaces",
    files: ["components/work.css"],
    tokens: ["work"],
    layer: "public",
  },
  {
    id: "rule",
    name: "Rules",
    classes: ["ui-rule", "ui-rule is-strong"],
    page: "surfaces",
    files: ["components/rule.css"],
    tokens: [],
    layer: "public",
  },
  {
    id: "expand",
    name: "A change of state",
    classes: ["ui-expand", "ui-overlay"],
    page: "surfaces",
    files: ["components/expand.css", "components/overlay.css"],
    tokens: ["expand", "overlay"],
    layer: "public",
    lead: "A disclosure grows where it was opened, and the words fade in with it. An overlay scales from its origin, or nudges in from the edge it belongs to, and leaves a little faster. With reduced motion, the end state shows at once.",
  },
  {
    id: "code",
    name: "Code",
    classes: ["ui-code"],
    page: "surfaces",
    files: ["components/code.css", "code-theme.js"],
    tokens: [],
    layer: "app",
  },
  // Navigation
  {
    id: "rail",
    name: "Rail",
    classes: ["ui-rail", "ui-rail--beside", "ui-rail__stop", "ui-rail__arrow"],
    page: "navigation",
    files: ["components/rail.css", "components/rail-beside.css"],
    tokens: ["rail"],
    layer: "public",
    lead: "Stops as ticks and two arrows to step between them. The home page's tour uses it for its chapters, with the label of the one on show beside it; every page of this design system uses it for its sections, as `ui-rail--beside`, whose labels show only on hover and focus: it is the rail on the right of this page.",
  },
  {
    id: "nav",
    name: "Private dashboard",
    classes: ["ui-nav", "ui-count", "ui-tag", "ui-stat"],
    page: "navigation",
    files: [
      "components/nav.css",
      "components/count.css",
      "components/tag.css",
      "components/stat.css",
    ],
    tokens: ["nav", "count", "tag", "stat"],
    layer: "app",
    lead: "The frame of the private pages: a list of rooms, a number per room, and a switch that shows the rooms that are only planned. A room that is not built is dashed and tagged, so it never reads as a live one. The rail on the left of this page is the same nav.",
  },
  {
    id: "badge",
    name: "Badge",
    classes: ["ui-badge"],
    page: "navigation",
    files: ["components/badge.css"],
    tokens: ["badge"],
    layer: "public",
  },
  // Motion
  {
    id: "blob",
    name: "Blob",
    classes: ["ui-blob"],
    page: "motion",
    files: ["components/blob.css"],
    tokens: ["blob"],
    layer: "public",
  },
  {
    id: "spark",
    name: "Spark",
    classes: ["ui-spark"],
    page: "motion",
    files: ["components/spark.css"],
    tokens: ["spark"],
    layer: "public",
  },
  {
    id: "entrance",
    name: "Text entrances",
    classes: ["ui-entrance"],
    page: "motion",
    files: ["components/entrance.css", "text-entrance.js"],
    tokens: ["entrance"],
    layer: "public",
  },
]

/** The room's tabs, in the order of the pages. */
export const uiTabs = (): { label: string; href: string }[] =>
  UI_PAGES.map((page) => ({ label: page.label, href: privateHref(page.path) }))

export const uiPage = (id: UiPageId): UiPage => {
  const page = UI_PAGES.find((each) => each.id === id)
  if (!page) throw new Error(`no ui page ${id}`)
  return page
}

export const uiEntry = (id: string): UiEntry => {
  const entry = UI_ENTRIES.find((each) => each.id === id)
  if (!entry) throw new Error(`no ui entry ${id}`)
  return entry
}

export const entriesOf = (page: UiPageId): UiEntry[] =>
  UI_ENTRIES.filter((entry) => entry.page === page)

/** The first paragraph of a CSS file's header comment, without its markup example. */
export function headerLead(css: string): string {
  const match = /^\s*\/\*([\s\S]*?)\*\//.exec(css)
  if (!match) return ""
  const lines = (match[1] ?? "").split("\n").map((line) => line.replace(/^\s*\*\s?/, ""))
  const paragraph: string[] = []
  for (const line of lines) {
    if (line.trim() === "") {
      if (paragraph.length) break
      continue
    }
    // An indented line is the markup example; the prose has ended.
    if (/^\s{2,}\S/.test(line) || /^\s*</.test(line)) break
    paragraph.push(line.trim())
  }
  // "Pill: the one filled control…" reads as "The one filled control…".
  const text = paragraph.join(" ").replace(/^[A-Z][\w -]*:\s+/, "")
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * The markup example of a CSS header: the first indented block of the comment that starts with an
 * element, dedented. Empty when the header shows none.
 */
export function headerExample(css: string): string {
  const match = /^\s*\/\*([\s\S]*?)\*\//.exec(css)
  if (!match) return ""
  const lines = (match[1] ?? "").split("\n").map((line) => line.replace(/^\s*\*( |$)/, ""))
  const start = lines.findIndex((line) => /^\s{2,}</.test(line))
  if (start === -1) return ""
  const block: string[] = []
  for (const line of lines.slice(start)) {
    if (!/^\s{2,}\S/.test(line)) break
    block.push(line)
  }
  const indent = Math.min(...block.map((line) => /^\s*/.exec(line)![0].length))
  return block.map((line) => line.slice(indent)).join("\n")
}

/** The component tokens of a prefix, as written (name and value), in file order. */
export function componentTokens(css: string, prefix: string): { name: string; value: string }[] {
  const seen = new Set<string>()
  const out: { name: string; value: string }[] = []
  // The first :root block holds the decisions; the media blocks after it are overrides.
  const root = css.slice(0, css.search(/@media/) === -1 ? undefined : css.search(/@media/))
  for (const match of root.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const name = match[1] ?? ""
    if (!name.startsWith(`--${prefix}-`) || seen.has(name)) continue
    seen.add(name)
    out.push({ name, value: (match[2] ?? "").replace(/\s+/g, " ").trim() })
  }
  return out
}
