// The Usage room of /_/ (#415, ADR 0022), drawn as HTML for the frame. Two views:
//   - the default (`renderUsage`): what to look at. At most three frictions from
//     `usage-findings.ts`, each a sentence, a sketch of the screen with the spot marked, one dot
//     per visit and a trend word; the path in five steps; the text copied for an AI.
//   - `?view=numbers` (`renderUsageNumbers`): every count of `usage-reading.ts`, in four tabs
//     (`?tab=`), each judged value marked good or "look at this" by `usage-standard.ts`, with
//     its move since the period before.
// No chart library; the page is complete without script (the copy button is the one addition).
// Every number comes from the rows. No names, no visit ids, nothing that joins two visits.

import { esc } from "./feedback-page/shared.ts"
import {
  BASE_STEP,
  DEVICE_RULE,
  DEVICES,
  FUNNEL_STEPS,
  share,
  type Tally,
  type UsageReading,
} from "./usage-reading.ts"
import { DAYS_MAX } from "./usage.ts"
import {
  DEVICE_FILTERS,
  TOO_FEW,
  TREND_WORDS,
  type DeviceFilter,
  type Friction,
  type NowCount,
  type UsageFindings,
} from "./usage-findings.ts"
import {
  countTrend,
  judge,
  measureOf,
  rule,
  shareTrend,
  type Judgement,
  type TrendMark,
} from "./usage-standard.ts"
import {
  CAMPAIGN_VALUES,
  LINK_ORIGIN,
  LINK_PAGES,
  MEDIUM_VALUES,
  SOURCE_VALUES,
  taggedLink,
} from "../lib/campaigns.ts"
import { CAMPAIGNS, MEDIUMS, SOURCES } from "../lib/campaign-meanings.ts"
import { DEVICE_PATHS, DEVICE_SVG } from "../lib/screen-icons.ts"

/** The periods the room offers, as `?days=`. "all" is the store's whole window. */
export const PERIODS = [
  { value: "7", days: 7, label: "7 days" },
  { value: "30", days: 30, label: "30 days" },
  { value: "all", days: DAYS_MAX, label: `${DAYS_MAX} days` },
] as const

/** Below this many visits that did anything, the page says the shares are of a small number. */
export const FEW = 30

/** The room's period when the address names none: a week, to follow a trend. */
export const ROOM_DAYS_DEFAULT = 7

/** The period of a request: `?days=7`, `30` or `all`; anything else is the default, 7. */
export function usagePeriod(url: URL): number {
  const raw = url.searchParams.get("days")
  const found = PERIODS.find((p) => p.value === raw)
  return found ? found.days : ROOM_DAYS_DEFAULT
}

/** The view of a request: `?view=numbers` is every count; anything else is the default. */
export type UsageView = "simple" | "numbers"
export function usageView(url: URL): UsageView {
  return url.searchParams.get("view") === "numbers" ? "numbers" : "simple"
}

export interface UsagePageOptions {
  /** The period's length in days, as `usagePeriod` gave it. */
  days: number
  /** The stage whose rows were read. */
  stage: string
  /** True when the read hit the store's cap: the oldest rows of the period are missing. */
  capped?: boolean
  cap?: number
}

/** The head's filters, after the frame's and strm-ui's rules. Wide: as strm-ui draws compact
 *  segments. Narrow (the room's column under 34rem, where the wide form no longer fits beside
 *  the title: a phone, and a narrow window beside the rail): strm-ui's small size, by its values. */
const HEAD_FILTERS = `
.us-seg .us-seg__mark { inline-size: var(--segs-hit); padding-inline: 0; }
/* Segments make everything inside an option transparent, to draw its words in two colours; a
   mark is strokes, not words, so it takes its colours here. */
.us-seg .ui-segs__track .us-seg__mark :is(svg, svg *) { color: var(--ink-mute); }
.us-seg .ui-segs__track .us-seg__mark:is(:hover, [aria-current]) :is(svg, svg *) { color: var(--ink); }
.us-seg__name { display: none; }
/* Forced colours: an authored colour on an SVG is kept, so the marks take the system's; and the
   chosen option, whose fill is forced away, gets a line. */
@media (forced-colors: active) {
  .us-seg .ui-segs__track .us-seg__mark :is(svg, svg *) { color: LinkText; }
  .us-seg .ui-segs__item[aria-current] { outline: 2px solid Highlight; outline-offset: -2px; }
}
@container (max-width: 34rem) {
  .ui-segs.us-seg { --segs-hit: 24px; --segs-pad: calc(var(--space-hair) / 2); --segs-item-pad: var(--space-tight); --segs-radius: var(--radius-mark); font-size: var(--type-micro-size); }
  .us-seg__name { display: inline; }
  .us-seg-field { gap: var(--space-tight); }
  /* The two filters stand closer, so both stay beside the title down to a 360 px screen. */
  .pf-head__tools:has(.us-seg) { gap: var(--space-tight); }
  .us-seg__unit { display: none; }
  /* A target is never narrower than it is high ("7" alone would be). */
  .us-seg .ui-segs__item { min-inline-size: var(--segs-hit); }
}
`

/** The room's own rules, after the frame's. Tier-2 tokens only. */
export const USAGE_STYLE = `
.us-note { max-inline-size: 40rem; margin: 0 0 var(--space-base); color: var(--ink-mute); line-height: var(--type-body-leading); }
.us-bars { display: grid; gap: var(--space-snug); margin: 0 0 var(--space-base); padding: 0; list-style: none; max-inline-size: 48rem; }
.us-bars li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; column-gap: var(--space-base); row-gap: var(--space-hair); align-items: baseline; }
.us-bars__label small { display: block; color: var(--ink-mute); font-size: var(--type-micro-size); }
.us-bars__n { font-weight: 600; font-variant-numeric: tabular-nums; text-align: end; }
.us-bars__pct { min-inline-size: 3.5em; color: var(--ink-mute); font-variant-numeric: tabular-nums; text-align: end; }
.us-bars__track { grid-column: 1 / -1; display: block; block-size: 0.5rem; border-radius: var(--radius-control); background: var(--line); overflow: hidden; }
.us-bars__bar { display: block; block-size: 100%; min-inline-size: 1px; background: var(--ink-soft); }
.us-cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: var(--space-base) var(--space-block); }
.us-cols h3 { margin: 0 0 var(--space-snug); font-size: var(--type-body-size); font-weight: 600; }
.us-cols .us-bars, .us-cols .us-note { margin-block-end: 0; }
.us-scroll { overflow-x: auto; margin: 0 0 var(--space-base); }
.us-table { border-collapse: collapse; font-variant-numeric: tabular-nums; }
.us-table th, .us-table td { padding: var(--space-snug) var(--space-base) var(--space-snug) 0; border-block-end: 1px solid var(--line); text-align: end; white-space: nowrap; }
.us-table th:first-child, .us-table td:first-child { text-align: start; white-space: normal; }
.us-table thead th { font-size: var(--type-label-size); font-weight: 600; letter-spacing: var(--type-label-tracking); color: var(--ink-mute); }
.us-table td small { color: var(--ink-mute); }
.us-days { display: flex; align-items: flex-end; gap: 2px; block-size: 6rem; margin: 0; padding: 0; list-style: none; border-block-end: 1px solid var(--line); max-inline-size: 48rem; }
.us-days li { flex: 1 1 0; display: flex; align-items: flex-end; block-size: 100%; min-inline-size: 0; }
.us-days span[aria-hidden] { display: block; inline-size: 100%; border-radius: var(--radius-mark) var(--radius-mark) 0 0; background: var(--ink-soft); }
.us-back { margin: 0 0 var(--space-base); }
.us-days-ends { display: flex; justify-content: space-between; max-inline-size: 48rem; margin: var(--space-tight) 0 var(--space-base); color: var(--ink-mute); font-size: var(--type-micro-size); }
.pf-main:has(> .us) { container-type: inline-size; }
${HEAD_FILTERS}/* The tabs: plain links, one drawn at a time by the server. */
.us-tabs ul { display: flex; flex-wrap: wrap; gap: 0 var(--space-base); margin: 0; padding: 0; list-style: none; border-block-end: 1px solid var(--line); }
.us-tabs a { display: inline-block; padding: var(--space-snug) 0; border-block-end: 3px solid transparent; margin-block-end: -1px; color: var(--ink-mute); text-decoration: none; transition: color var(--motion-micro) var(--ease-out), border-color var(--motion-micro) var(--ease-out); }
.us-tabs a:hover { color: var(--ink); }
.us-tabs a[aria-current] { border-color: var(--ink); color: var(--ink); font-weight: 600; }
.us-legend { display: flex; flex-wrap: wrap; gap: 0 var(--space-tight); margin: var(--space-snug) 0 var(--space-base); color: var(--ink-mute); font-size: var(--type-micro-size); }
.us-legend .us-flag { inline-size: auto; }
/* A judged row: label, count, share, mark, move; the bar under them. The colour is on the mark,
   never the row; a bad row's bar is red too, a good one's stays ink, so a list of goods is calm. */
.us-judged li { grid-template-columns: minmax(0, 1fr) auto auto 1.25rem 3.25rem; }
@container (max-width: 30rem) {
  /* Narrow: the label and its caption across the row, the numbers on a line under them. */
  .us-judged li { grid-template-columns: auto auto 1.25rem minmax(0, 1fr); }
  .us-judged .us-bars__label { grid-column: 1 / -1; }
  .us-judged .us-bars__n { text-align: start; }
}
.us-judged .us-bars__n small { color: var(--ink-mute); font-weight: 400; }
.us-flag { inline-size: 1.25rem; font-weight: 700; text-align: center; }
.us-flag.is-bad { color: var(--us-bad); }
.us-flag.is-good { color: var(--us-good); }
.us-tick { inline-size: 0.75em; block-size: 0.75em; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; vertical-align: -0.05em; }
.us-move { color: var(--ink-mute); font-size: var(--type-label-size); font-variant-numeric: tabular-nums; white-space: nowrap; text-align: end; }
.us-move.is-bad { color: var(--us-bad); font-weight: 600; }
.us-move.is-good { color: var(--us-good); font-weight: 600; }
.us-judged li.is-bad .us-bars__bar { background: var(--us-bad); }
.us-judged li.is-few .us-bars__n, .us-judged li.is-few .us-bars__pct { color: var(--ink-mute); font-weight: 400; }
.us-judged li.is-few .us-bars__bar { background: var(--line); }
.us-tiles li { display: grid; gap: var(--space-hair); }
.us-tiles .us-move { text-align: start; }
.us-how { margin-block-start: var(--space-block); color: var(--ink-mute); font-size: var(--type-label-size); }
.us-how summary { cursor: pointer; color: var(--ink); }
.us-builder { margin-block-start: var(--space-block); }
.us-builder > summary { cursor: pointer; font-weight: 600; }
.us-builder__form { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: var(--space-base); max-inline-size: 48rem; margin: var(--space-base) 0; }
.us-builder__field { display: grid; min-inline-size: 0; gap: var(--space-tight); font-size: var(--type-label-size); color: var(--ink-mute); }
.us-builder__field select, .us-builder__field input { inline-size: 100%; min-inline-size: 0; box-sizing: border-box; min-block-size: 2.5rem; padding: var(--space-tight) var(--space-snug); border: 1px solid var(--line); border-radius: var(--radius-control); background: var(--paper-raised); color: var(--ink); font: inherit; font-size: var(--type-body-size); }
.us-builder__field select:focus-visible, .us-builder__field input:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; }
.us-builder__link { grid-column: 1 / -1; }
.us-builder__link input { font-variation-settings: "MONO" var(--voice-mono); font-size: var(--type-label-size); }
.us-builder__row { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: var(--space-base); align-items: center; }
.us-builder__examples ul { margin: 0 0 var(--space-base); padding-inline-start: var(--space-base); }
.us-builder__examples code { overflow-wrap: anywhere; }
.us-campaigns { margin-block-end: var(--space-base); }
.us-campaigns th, .us-campaigns td { white-space: normal; }
.us-registry td, .us-registry th { white-space: normal; text-align: start; vertical-align: top; }
.us-copy { min-block-size: 2.5rem; padding: var(--space-snug) var(--space-base); border: 1px solid var(--ink); border-radius: var(--radius-control); background: var(--ink); color: var(--paper); font: inherit; font-weight: 600; cursor: pointer; }
.us-copy:hover { background: var(--ink-mute); border-color: var(--ink-mute); }
.us-copy:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; }
.us-copied { color: var(--ink-mute); font-size: var(--type-label-size); }
.us-how .us-table { margin-block-start: var(--space-snug); max-inline-size: 48rem; }
.us-how .us-table th, .us-how .us-table td { white-space: normal; text-align: start; vertical-align: top; }
.us-how .us-table th[scope="row"] { font-weight: 400; }
`

const n = (value: number): string => value.toLocaleString("en-GB")
const pct = (count: number, base: number): string => {
  const s = share(count, base)
  return s === null ? "–" : `${s}%`
}

/** A list of bars. `base` is what the share and the bar are of; null: no share, bars of the max. */
function bars(
  items: { label: string; caption?: string; count: number; isBase?: boolean; above?: boolean }[],
  base: number | null,
  name: string
): string {
  if (!items.length) return `<p class="us-note">None in this period.</p>`
  const max = Math.max(...items.map((i) => i.count), 1)
  const of = base ?? max
  return `<ol class="us-bars" aria-label="${esc(name)}">${items
    .map((i) => {
      const width = of > 0 ? Math.min(100, (i.count / of) * 100) : 0
      return `<li${i.isBase ? ` class="is-base"` : ""}><span class="us-bars__label">${esc(i.label)}${i.caption ? `<small>${esc(i.caption)}</small>` : ""}</span><span class="us-bars__n">${n(i.count)}</span><span class="us-bars__pct">${base === null || i.above ? "" : i.isBase ? "base" : pct(i.count, base)}</span><span class="us-bars__track" aria-hidden="true"><span class="us-bars__bar" style="inline-size: ${width.toFixed(1)}%"></span></span></li>`
    })
    .join("")}</ol>`
}

const tallyBars = (t: Tally, name: string, labels: Record<string, string> = {}): string =>
  bars(
    t.map((e) => ({ label: labels[e.key] ?? e.key, count: e.count })),
    null,
    name
  )

function section(id: string, title: string, body: string): string {
  return `<section aria-labelledby="us-${id}"><h2 class="pf-h2" id="us-${id}">${esc(title)}</h2>${body}</section>`
}

/** The tabs of "Every count", in order, as `?tab=`; the first is the default. */
export const TABS = [
  { id: "path", label: "Path" },
  { id: "cover", label: "Cover" },
  { id: "game", label: "Game" },
  { id: "audience", label: "Audience and health" },
] as const
export type UsageTab = (typeof TABS)[number]["id"]

/** The tab of a request; anything unknown is the first, Path. */
export function usageTab(url: URL): UsageTab {
  const t = url.searchParams.get("tab")
  return TABS.find((x) => x.id === t)?.id ?? TABS[0].id
}

interface Query {
  days: number
  device?: DeviceFilter
  view?: UsageView
  tab?: UsageTab
}

/** A query string for the room: only what differs from the defaults, `?` included. */
function query(q: Query): string {
  const params = new URLSearchParams()
  const period = PERIODS.find((p) => p.days === q.days)
  if (period && period.days !== ROOM_DAYS_DEFAULT) params.set("days", period.value)
  if (q.device && q.device !== "all") params.set("device", q.device)
  if (q.view === "numbers") {
    params.set("view", "numbers")
    if (q.tab && q.tab !== TABS[0].id) params.set("tab", q.tab)
  }
  const s = params.toString()
  return s ? `?${s}` : "?"
}

/** One option of a filter. `mark` is a drawing in place of the words, which stay as the link's
 *  name; `short` and `unit` are the words in two parts ("7", " days"), the unit read on a wide
 *  column only. */
type Option = {
  href: string
  label: string
  chosen: boolean
  mark?: string | undefined
  short?: string | undefined
  unit?: string | undefined
}

/**
 * A filter of the room's head: strm-ui's segments as links, secondary (a setting beside the
 * content, not the choice of what the page is). Each address is a page, so the chosen option is
 * `aria-current`. On a wide column it is compact and its options say what they are; on a narrow
 * one it is small, loses the unit and may show `narrowLabel` before it, so both filters stand
 * beside the title (HEAD_FILTERS below). Jan's choice of the two forms, 23 Dec 2026.
 *
 * Two things here are the room's own until strm-ui has them (#565): an option that is a
 * mark, and a size that follows the column.
 */
function segments(name: string, options: Option[], narrowLabel = ""): string {
  const group = `<nav class="ui-segs ui-segs--m ui-segs--secondary us-seg" aria-label="${esc(name)}"><div class="ui-segs__track">${options
    .map((o) => {
      // The name is an attribute, not hidden words: segments paint every glyph inside an option,
      // a visually hidden one too.
      const inner =
        o.mark ??
        (o.short !== undefined
          ? `<span>${esc(o.short)}<span class="us-seg__unit">${esc(o.unit ?? "")}</span></span>`
          : esc(o.label))
      const named = o.mark || o.short !== undefined ? ` aria-label="${esc(o.label)}"` : ""
      return `<a class="ui-segs__item${o.mark ? " us-seg__mark" : ""}" href="${esc(o.href)}"${o.chosen ? ` aria-current="page"` : ""}${named}${o.mark ? ` title="${esc(o.label)}"` : ""}>${inner}</a>`
    })
    .join("")}</div></nav>`
  return narrowLabel
    ? `<div class="ui-segs-field ui-segs-field--beside us-seg-field"><span class="ui-segs-field__label us-seg__name" aria-hidden="true">${esc(narrowLabel)}</span>${group}</div>`
    : group
}

function periods(days: number, keep: Omit<Query, "days"> = {}): string {
  return segments(
    "Period",
    PERIODS.map((p) => ({
      href: query({ ...keep, days: p.days }),
      label: p.label,
      chosen: p.days === days,
      short: String(p.days),
      unit: " days",
    })),
    "Days"
  )
}

// ---- The code for good and bad (usage-standard.ts) ---------------------------------------------

/** The two colours of the code. A named block of raw values in the room, as the feedback panel
 *  has one (`--fr-*`): tier 2 has no green and no quiet red yet, a debt to #351. Measured: text
 *  4.5:1 and marks 3:1 against the page and the card in both themes. */
export const JUDGED_COLOURS = `
.us { --us-bad: light-dark(#c8102e, #ff4d5e); --us-good: light-dark(#2a7036, #6bcf7c); }
`

/** The good mark is drawn, not typed: the site's font subset has no check mark. */
const TICK = `<svg class="us-tick" viewBox="0 0 12 12" width="12" height="12"><path d="M2 6.5 4.8 9.3 10 3"/></svg>`
const STATE_MARK: Partial<Record<Judgement, { glyph: string; words: string }>> = {
  bad: { glyph: "!", words: "look at this" },
  good: { glyph: TICK, words: "good" },
}

/** The mark of a judged value: "!" or a tick, with its words for a screen reader; else nothing. */
function flag(state: Judgement | undefined): string {
  const mark = state ? STATE_MARK[state] : undefined
  return mark
    ? `<span class="us-flag is-${state}"><span aria-hidden="true">${mark.glyph}</span><span class="ui-visually-hidden">${mark.words}</span></span>`
    : `<span class="us-flag"></span>`
}

const MOVE_WORDS: Record<TrendMark["arrow"], string> = { "↑": "up", "↓": "down" }

/** The move since the period before: "↑ 12" or "↓ 7"; nothing when nothing moved. */
function move(t: TrendMark | null, unit: "points" | "count"): string {
  if (!t) return `<span class="us-move"></span>`
  const seen = `${t.arrow} ${n(t.by)}`
  const said = `${MOVE_WORDS[t.arrow]} ${n(t.by)}${unit === "points" ? " points" : ""} since the period before${t.tone === "ink" ? "" : t.tone === "good" ? ", better" : ", worse"}`
  return `<span class="us-move${t.tone === "ink" ? "" : ` is-${t.tone}`}"><span aria-hidden="true">${esc(seen)}</span><span class="ui-visually-hidden">${esc(said)}</span></span>`
}

interface JudgedRow {
  label: string
  caption?: string
  /** The count; with `of`, the share is x of `of`. */
  x: number
  of?: number
  /** The base's noun after "of": "visits", "games". */
  noun?: string
  state?: Judgement
  trend: TrendMark | null
  trendUnit?: "points" | "count"
  /** The bar, 0 to 100; null: no bar (a plain count). */
  fill: number | null
}

/** The judged rows of a tab: count, share, mark and move on one line, the bar under them. */
function judgedRows(rows: JudgedRow[], name: string): string {
  return `<ol class="us-bars us-judged" aria-label="${esc(name)}">${rows
    .map((r) => {
      const cls =
        r.state === "too-few"
          ? "is-few"
          : r.state === "good" || r.state === "bad"
            ? `is-${r.state}`
            : ""
      const count =
        r.of === undefined
          ? n(r.x)
          : `${n(r.x)} <small>of ${n(r.of)}${r.noun ? ` ${esc(r.noun)}` : ""}</small>`
      const bar =
        r.fill === null
          ? ""
          : `<span class="us-bars__track" aria-hidden="true"><span class="us-bars__bar" style="inline-size: ${Math.min(100, r.fill).toFixed(1)}%"></span></span>`
      return `<li${cls ? ` class="${cls}"` : ""}><span class="us-bars__label">${esc(r.label)}${r.caption ? `<small>${esc(r.caption)}</small>` : ""}</span><span class="us-bars__n">${count}</span><span class="us-bars__pct">${r.of === undefined ? "" : pct(r.x, r.of)}</span>${flag(r.state)}${move(r.trend, r.trendUnit ?? "points")}${bar}</li>`
    })
    .join("")}</ol>`
}

/** A share measure of the standard as a judged row. */
function shareRow(
  id: string,
  label: string,
  noun: string,
  now: { x: number; y: number },
  before: { x: number; y: number } | null,
  caption?: string
): JudgedRow {
  const m = measureOf(id)
  return {
    label,
    ...(caption ? { caption } : {}),
    x: now.x,
    of: now.y,
    noun,
    state: judge(m, now.x, now.y),
    trend: shareTrend(m, now, before),
    fill: now.y > 0 ? (now.x / now.y) * 100 : 0,
  }
}

/** A plain count: no base, no judgement; its move in ink. */
function countRow(label: string, now: number, before: number | null, caption?: string): JudgedRow {
  return {
    label,
    ...(caption ? { caption } : {}),
    x: now,
    trend: countTrend(null, now, before),
    trendUnit: "count",
    fill: null,
  }
}

const LEGEND = `<p class="us-legend"><span><span class="us-flag is-good" aria-hidden="true">${TICK}</span> good</span> · <span><span class="us-flag is-bad" aria-hidden="true">!</span> look at this</span> · <span>↑ ↓ change since the period before</span> · <span class="us-legend__few">grey: too few to judge</span></p>`

/** "How this is judged", drawn from the standard: the measures a tab uses. */
function howJudged(ids: string[]): string {
  const rows = ids
    .map((id) => {
      const m = measureOf(id)
      const r = rule(m)
      return `<tr><th scope="row">${esc(m.label)}</th><td>${esc(r.good)}</td><td>${esc(r.bad)}</td></tr>`
    })
    .join("")
  return `<details class="us-how"><summary>How this is judged</summary><table class="us-table"><thead><tr><th scope="col">Measure</th><th scope="col">good</th><th scope="col">look at this</th></tr></thead><tbody>${rows}</tbody></table><p class="us-note">These are starting values, to change as the visits teach us. Fewer than ${n(TOO_FEW)} visits in a base: not judged.</p></details>`
}

function tile(value: number, line: string, before: number | null): string {
  return `<li><div class="ui-stat"><span class="ui-stat__value">${n(value)}</span><span class="ui-stat__line">${esc(line)}</span></div>${move(countTrend(null, value, before), "count")}</li>`
}

/** The time a reading was made, as Jan reads it: Oslo's clock. */
export function readTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Oslo",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso))
}

export interface UsagePage {
  body: string
  style: string
  /** The line under the title (the frame's `meta`). */
  meta: string
  /** The period links, at the end of the title's row (the frame's `tools`). */
  tools: string
  /** The page's own script (the frame's `script`): only the copy button needs one. */
  script?: string
}

export interface NumbersPageOptions extends UsagePageOptions {
  device?: DeviceFilter
  tab?: UsageTab
  /** The same reading of the period before; null when the rows do not cover it. */
  before?: UsageReading | null
  /** The findings of the same rows and device: the counts per visit of the Cover and Game tabs. */
  findings?: UsageFindings | null
}

const sum = (t: Tally): number => t.reduce((a, e) => a + e.count, 0)
const countIn = (t: Tally, key: string): number => t.find((e) => e.key === key)?.count ?? 0

/** Every count, in four tabs (`?view=numbers&tab=`). `reading` null: the rows could not be read. */
export function renderUsageNumbers(
  reading: UsageReading | null,
  options: NumbersPageOptions
): UsagePage {
  const { days } = options
  const device = options.device ?? "all"
  const tab = options.tab ?? TABS[0].id
  // A period before with no visits is not one to compare with: the rows start inside it.
  const before = options.before && options.before.visits > 0 ? options.before : null
  const tools = `${periods(days, { device, view: "numbers", tab })}${deviceSwitch(days, device, { view: "numbers", tab })}`
  const stage = `stage ${esc(options.stage)}`
  const back = `<p class="us-back"><a href="${esc(query({ days, device }))}">Back to what to look at</a></p>`
  const page = (meta: string, inner: string): UsagePage => ({
    meta,
    tools,
    body: `<div class="us us-numbers">${back}${inner}</div>`,
    style: `${JUDGED_COLOURS}${USAGE_STYLE}`,
  })
  if (!reading) {
    return page(`Usage: could not read · ${stage}`, `<p class="pf-lead">Usage: could not read.</p>`)
  }
  const meta = `Read ${esc(readTime(reading.end))} (Oslo) · ${n(reading.visits)} ${DEVICE_NOUN[device]}visits in the last ${n(reading.days)} days · ${stage}${
    options.capped ? ` · only the newest ${n(options.cap ?? 0)} rows were read` : ""
  }`
  if (reading.visits === 0) {
    return page(meta, `<p class="pf-lead">No ${DEVICE_NOUN[device]}visits in this period.</p>`)
  }

  const tabs = `<nav class="us-tabs" aria-label="Sections"><ul>${TABS.map(
    (t) =>
      `<li><a class="us-tab" href="${esc(query({ days, device, view: "numbers", tab: t.id }))}"${t.id === tab ? ` aria-current="page"` : ""}>${esc(t.label)}</a></li>`
  ).join("")}</ul></nav>`
  const parts: Record<UsageTab, () => string> = {
    path: () => pathTab(reading, before),
    cover: () => coverTab(reading, options.findings ?? null),
    game: () => gameTab(reading, before, options.findings ?? null),
    audience: () => audienceTab(reading, before, options.findings ?? null),
  }
  const body = page(meta, `${tabs}${LEGEND}${parts[tab]()}`)
  return tab === "audience" ? { ...body, script: BUILDER_SCRIPT } : body
}

/** The share of the step before that went on; `started` is of the visits that chose fun. */
function stepBefore(reading: UsageReading, id: string): { count: number; name: string } | null {
  const steps = reading.funnel
  const i = steps.findIndex((s) => s.id === id)
  if (i < 2) return null
  if (id === "started") return { count: reading.choices.fun, name: "chose fun" }
  const prev = steps[i - 1]!
  return { count: prev.count, name: prev.label }
}

function pathTab(reading: UsageReading, before: UsageReading | null): string {
  const step = (r: UsageReading, id: string) => r.funnel.find((s) => s.id === id)?.count ?? 0
  const base = step(reading, BASE_STEP)
  const was = (id: string) => (before ? step(before, id) : null)
  const tiles = `<ul class="pf-tiles us-tiles" aria-label="Headline numbers">${[
    tile(reading.visits, "visits", before?.visits ?? null),
    tile(base, "visits that did anything", was(BASE_STEP)),
    tile(reading.choices.fun, "visits that chose fun", before?.choices.fun ?? null),
    tile(reading.gamesFinished, "games finished (won or left)", before?.gamesFinished ?? null),
  ].join("")}</ul>`
  const few =
    base < FEW
      ? `<p class="us-note">Few visits did anything in this period (${n(base)}): every share below is of that small number.</p>`
      : ""
  const m = measureOf("path-step")
  const rows: JudgedRow[] = reading.funnel.map((s) => {
    const from = stepBefore(reading, s.id)
    // "arrived" and "did anything" are the ground: a full bar, no share.
    if (!from) return { label: s.label, caption: s.definition, x: s.count, trend: null, fill: 100 }
    const prior = before ? stepBefore(before, s.id) : null
    const now = { x: s.count, y: from.count }
    const earlier = before && prior ? { x: step(before, s.id), y: prior.count } : null
    return {
      label: s.label,
      // "x of y" says the base when it is the row above; "the game started" is of the fun choices.
      caption: s.id === "started" ? `${s.definition}; of the visits that chose fun` : s.definition,
      x: s.count,
      of: from.count,
      state: judge(m, now.x, now.y),
      trend: shareTrend(m, now, earlier),
      fill: from.count > 0 ? (s.count / from.count) * 100 : 0,
    }
  })
  const funnel = section(
    "funnel",
    "The funnel",
    `<p class="us-note">Counted in visits, each visit once per step; each step shows the share of the step before that went on.</p>
${few}
${judgedRows(rows, "The funnel")}
<p class="us-note">Chose: fun ${n(reading.choices.fun)}, cv ${n(reading.choices.cv)} (visits).</p>`
  )

  const deviceTable = `<div class="us-scroll"><table class="us-table">
<caption class="ui-visually-hidden">The funnel by device, in visits; the share is of the device's visits that did anything</caption>
<thead><tr><th scope="col">Step</th>${DEVICES.map((d) => `<th scope="col">${d} (${n(reading.device.visits[d])})</th>`).join("")}</tr></thead>
<tbody>${reading.device.funnel
    .map((row) => {
      const cells = DEVICES.map((d) => {
        const deviceBase = reading.device.funnel.find((r) => r.id === BASE_STEP)!.counts[d]
        const count = row.counts[d]
        const after = FUNNEL_STEPS.findIndex((s) => s.id === row.id) > 1
        return `<td>${n(count)}${after ? ` <small>${pct(count, deviceBase)}</small>` : ""}</td>`
      }).join("")
      return `<tr><th scope="row">${esc(row.label)}</th>${cells}</tr>`
    })
    .join("")}</tbody></table></div>`
  const devices = section(
    "device",
    "By device",
    `<p class="us-note">${esc(DEVICE_RULE)}</p>${deviceTable}`
  )
  return `${tiles}${funnel}${devices}${howJudged(["path-step"])}`
}

const PAIR_WORDS: Record<string, { label: string; noun: string; caption: string }> = {
  "pair-folded": {
    label: "the pair closed by itself",
    noun: "visits",
    caption: "before anything was chosen; of the visits that saw the pair",
  },
  "pressed-again": {
    label: "pressed the pill again",
    noun: "visits",
    caption: "more than once before a choice; of the visits that pressed",
  },
  "dead-taps": {
    label: "pressed something that does nothing",
    noun: "visits",
    caption: "of the visits that did anything",
  },
}

function frictionRow(findings: UsageFindings, id: string): JudgedRow | null {
  const f = findings.frictions.find((x) => x.id === id)
  const words = PAIR_WORDS[id] ?? GAME_WORDS[id]
  if (!f || !words) return null
  return shareRow(id, words.label, words.noun, f.now, f.before, words.caption)
}

function coverTab(reading: UsageReading, findings: UsageFindings | null): string {
  const judged = findings
    ? judgedRows(
        ["pair-folded", "pressed-again", "dead-taps"]
          .map((id) => frictionRow(findings, id))
          .filter((r): r is JudgedRow => r !== null),
        "The cover's frictions"
      )
    : ""
  const momentLabel: Record<string, string> = {
    none: "before any hint",
    twitch: "after the twitch",
    pssst: "after the pssst",
    hold: "after the hold",
  }
  const hintTable = `<div class="us-scroll"><table class="us-table">
<caption class="ui-visually-hidden">Visits by how far the hint had got at their first press</caption>
<thead><tr><th scope="col">First press</th><th scope="col">visits</th><th scope="col">saw the pair</th><th scope="col">chose</th></tr></thead>
<tbody>${reading.hint.byMoment
    .map(
      (g) =>
        `<tr><th scope="row">${esc(momentLabel[g.moment] ?? g.moment)}</th><td>${n(g.pressed)}</td><td>${n(g.split)} <small>${pct(g.split, g.pressed)}</small></td><td>${n(g.chose)} <small>${pct(g.chose, g.pressed)}</small></td></tr>`
    )
    .join("")}</tbody></table></div>`
  const friction = section("cover-friction", "Where the cover catches", judged)
  const hint = section(
    "hint",
    "The hint",
    `<p class="us-note">Visits by the furthest moment of the hint shown before their first press on the pill (<code>pill_press.seen</code>); the shares are of that row's visits.</p>
${hintTable}
<div class="us-cols"><div><h3>Visits shown each moment</h3>${tallyBars(reading.hint.shown, "Visits shown each moment")}</div>
<div><h3>Presses on nothing, on</h3>${tallyBars(reading.friction.deadClicks, "Presses on nothing, on")}</div></div>`
  )
  const animations = section(
    "animations",
    "Animations played",
    `<p class="us-note">Counted in times played, not visits.</p>
<div class="us-cols">
<div><h3>The pair landed, by</h3>${tallyBars(reading.animations.split, "The pair landed, by")}</div>
<div><h3>A held press ended</h3>${tallyBars(reading.animations.strain, "A held press ended", { tear: "torn", back: "eased back", escape: "Escape" })}</div>
<div><h3>The pair merged, by</h3>${tallyBars(reading.animations.merge, "The pair merged, by", { idle: "by itself (idle)" })}</div>
</div>`
  )
  return `${findings ? friction : ""}${hint}${animations}${howJudged(["pair-folded", "pressed-again", "dead-taps"])}`
}

const GAME_WORDS: Record<string, { label: string; noun: string; caption: string }> = {
  "never-launched": {
    label: "the ball never launched",
    noun: "visits",
    caption: "of the visits with a game",
  },
  "slow-load": {
    label: "over a second to come up",
    noun: "visits",
    caption: "of the visits whose game came up from the cover",
  },
}

function gameTab(
  reading: UsageReading,
  before: UsageReading | null,
  findings: UsageFindings | null
): string {
  const f = reading.friction
  const b = before?.friction ?? null
  const games = (r: UsageReading["friction"], x: (r: UsageReading["friction"]) => number) => ({
    x: x(r),
    y: r.gamesStarted,
  })
  const fps = (r: UsageReading["friction"]) => ({
    x: countIn(r.frameRate, "under30"),
    y: sum(r.frameRate),
  })
  const pick = (id: string) => (findings ? frictionRow(findings, id) : null)
  const rows: (JudgedRow | null)[] = [
    countRow("games started", f.gamesStarted, b?.gamesStarted ?? null),
    pick("never-launched"),
    shareRow(
      "never-moved",
      "nothing ever moved",
      "games",
      games(f, (r) => r.neverMoved),
      b ? games(b, (r) => r.neverMoved) : null,
      "a game_start with no game_move"
    ),
    shareRow(
      "left-during-play",
      "left during play",
      "games",
      games(f, (r) => sum(r.leftEarly)),
      b ? games(b, (r) => sum(r.leftEarly)) : null
    ),
    pick("slow-load"),
    shareRow(
      "drawn-without-stones",
      "drawn without the stones",
      "games",
      games(f, (r) => sum(r.cssFallback)),
      b ? games(b, (r) => sum(r.cssFallback)) : null
    ),
    shareRow(
      "under-30-fps",
      "ended under 30 frames a second",
      "games",
      fps(f),
      b ? fps(b) : null,
      "of the games that ended with a frame rate"
    ),
  ]
  const judged = section(
    "game-friction",
    "Where the game catches",
    judgedRows(
      rows.filter((r): r is JudgedRow => r !== null),
      "The game's frictions"
    )
  )
  const controlTable = `<div class="us-scroll"><table class="us-table">
<caption class="ui-visually-hidden">Games by control</caption>
<thead><tr><th scope="col">Control</th><th scope="col">launched</th><th scope="col">moved</th><th scope="col">finished</th></tr></thead>
<tbody>${reading.device.control
    .map(
      (c) =>
        `<tr><th scope="row">${esc(c.control)}</th><td>${n(c.launched)}</td><td>${n(c.moved)}</td><td>${n(c.finished)}</td></tr>`
    )
    .join("")}</tbody></table></div>`
  const details = section(
    "game-detail",
    "In detail",
    `<div class="us-cols">
<div><h3>Left during play, by</h3>${tallyBars(f.leftEarly, "Left during play, by")}</div>
<div><h3>Drawn without the stones, why</h3>${tallyBars(f.cssFallback, "Drawn without the stones, why")}</div>
<div><h3>Frame rate at a game's end</h3>${tallyBars(f.frameRate, "Frame rate at a game's end", { under30: "under 30", "30to50": "30 to 50", over50: "over 50" })}</div>
</div>`
  )
  const controls = section(
    "control",
    "Controls",
    `<p class="us-note">Games (not visits) by the control named in their first launch, first move and end.</p>
${controlTable}
<div class="us-cols"><div><h3>Another control taken up</h3>${tallyBars(reading.device.switches, "Another control taken up")}</div></div>`
  )
  return `${judged}${details}${controls}${howJudged([
    "never-launched",
    "never-moved",
    "left-during-play",
    "slow-load",
    "drawn-without-stones",
    "under-30-fps",
  ])}`
}

/** Visits by the tagged link they came by (#530): unjudged; drawn only when a visit had a tag. */
function campaignTable(findings: UsageFindings | null): string {
  if (!findings || findings.campaigns.length === 0) return ""
  const rows = findings.campaigns
    .map(
      (c) =>
        `<tr><th scope="row">${esc(c.source)}</th><td>${esc(c.campaign)}</td><td>${n(c.visits)}</td><td>${n(c.pressed)}</td><td>${n(c.played)}</td></tr>`
    )
    .join("")
  return section(
    "campaigns",
    "Visits by campaign",
    `<p class="us-note">Visits that came by a tagged link, by its source and campaign; "none" when the link carried no campaign. Only the registry's tags are kept.</p>
<table class="us-table us-campaigns"><caption class="ui-visually-hidden">Visits by the tagged link they came by</caption><thead><tr><th scope="col">Source</th><th scope="col">campaign</th><th scope="col">visits</th><th scope="col">pressed the pill</th><th scope="col">played</th></tr></thead><tbody>${rows}</tbody></table>`
  )
}

const option = (value: string, label = value): string =>
  `<option value="${esc(value)}">${esc(label)}</option>`

/** The registry, with what each value means. */
function registryTable(): string {
  const rows = (
    [
      ["source", SOURCES],
      ["medium", MEDIUMS],
      ["campaign", CAMPAIGNS],
    ] as const
  )
    .flatMap(([field, list]) =>
      Object.entries(list).map(
        ([value, meaning]) =>
          `<tr><th scope="row"><code>${esc(value)}</code></th><td>${field}</td><td>${esc(meaning)}</td></tr>`
      )
    )
    .join("")
  return `<table class="us-table us-registry"><caption class="ui-visually-hidden">The tags a link may carry</caption><thead><tr><th scope="col">Tag</th><th scope="col">as</th><th scope="col">means</th></tr></thead><tbody>${rows}</tbody></table>`
}

/** The first link the builder shows, and the examples written out for a page without script. */
export const BUILDER_START = {
  page: LINK_PAGES[0],
  source: SOURCE_VALUES[0]!,
  medium: MEDIUM_VALUES[0]!,
  campaign: CAMPAIGN_VALUES[0]!,
}
const EXAMPLES = [
  taggedLink("/", { source: "linkedin", medium: "post", campaign: BUILDER_START.campaign }),
  taggedLink("/cv/", { source: "mail", medium: "cv", campaign: BUILDER_START.campaign }),
]

/** "Make a tagged link": selects fed from the registry; without script, the registry and two
 *  links written out. Every link is on production's origin, whatever stage draws this. */
function linkBuilder(): string {
  const start = taggedLink(BUILDER_START.page, BUILDER_START)
  const select = (name: string, label: string, options: string) =>
    `<label class="us-builder__field"><span>${label}</span><select name="${name}">${options}</select></label>`
  return `<details class="us-builder"><summary>Make a tagged link</summary>
<form class="us-builder__form" data-us-builder data-origin="${esc(LINK_ORIGIN)}" hidden>
${select("page", "Page", LINK_PAGES.map((p) => option(p)).join(""))}
${select("source", "Source", SOURCE_VALUES.map((v) => option(v)).join(""))}
${select("medium", "Medium", MEDIUM_VALUES.map((v) => option(v)).join(""))}
${select("campaign", "Campaign", `${CAMPAIGN_VALUES.map((v) => option(v)).join("")}${option("", "none")}`)}
<label class="us-builder__field us-builder__link"><span>The link</span><input name="link" type="text" readonly value="${esc(start)}" /></label>
<div class="us-builder__row"><button type="button" class="us-copy" data-us-copy-link>Copy the link</button><span class="us-copied" data-us-link-copied role="status"></span></div>
</form>
<div class="us-builder__examples" data-us-examples><p class="us-note">Two links made from the registry:</p><ul>${EXAMPLES.map((e) => `<li><code>${esc(e)}</code></li>`).join("")}</ul></div>
<p class="us-note">A tag names a channel or a campaign, never a person. A new value is a word in <code>apps/site/src/lib/campaigns.ts</code> and its meaning in <code>campaign-meanings.ts</code>.</p>
${registryTable()}
</details>`
}

/** The builder's script: the selects make the link; the button copies it. */
const BUILDER_SCRIPT = `(() => {
  const form = document.querySelector("[data-us-builder]")
  if (!form) return
  form.hidden = false
  document.querySelector("[data-us-examples]")?.setAttribute("hidden", "")
  const out = form.elements.namedItem("link")
  const said = form.querySelector("[data-us-link-copied]")
  const make = () => {
    const url = new URL(form.elements.namedItem("page").value, form.dataset.origin)
    for (const [key, name] of [["utm_source", "source"], ["utm_medium", "medium"], ["utm_campaign", "campaign"]]) {
      const value = form.elements.namedItem(name).value
      if (value) url.searchParams.set(key, value)
    }
    out.value = url.href
    if (said) said.textContent = ""
  }
  form.addEventListener("change", make)
  make()
  form.querySelector("[data-us-copy-link]")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(out.value)
      if (said) said.textContent = "Copied"
    } catch {
      out.select()
      if (said) said.textContent = "Selected: copy it with the keyboard"
    }
  })
})()`

function audienceTab(
  reading: UsageReading,
  before: UsageReading | null,
  findings: UsageFindings | null
): string {
  const f = reading.friction
  const errorsMeasure = measureOf("script-errors")
  const errorRow: JudgedRow = {
    label: "visits with a script error",
    x: f.errorVisits,
    state: judge(errorsMeasure, f.errorVisits, reading.visits),
    trend: countTrend(errorsMeasure, f.errorVisits, before ? before.friction.errorVisits : null),
    trendUnit: "count",
    fill: null,
  }
  const judged = judgedRows(
    [countRow("visits", reading.visits, before?.visits ?? null), errorRow],
    "Visits and errors"
  )

  const maxDay = Math.max(...reading.perDay.map((d) => d.count), 1)
  const first = reading.perDay[0]?.day ?? ""
  const last = reading.perDay[reading.perDay.length - 1]?.day ?? ""
  const perDay = section(
    "days",
    "Visits per day",
    `<p class="us-note">Days in UTC, by the time the visit's first row was received.</p>
<ol class="us-days" aria-label="Visits per day">${reading.perDay
      .map(
        (d) =>
          `<li title="${esc(d.day)}: ${n(d.count)}"><span class="ui-visually-hidden">${esc(d.day)}: ${n(d.count)}</span><span aria-hidden="true" style="block-size: ${((d.count / maxDay) * 100).toFixed(1)}%"></span></li>`
      )
      .join("")}</ol>
<p class="us-days-ends" aria-hidden="true"><span>${esc(first)}</span><span>${esc(last)}</span></p>`
  )
  const where = section(
    "countries",
    "Where from, and where to",
    `<p class="us-note">Countries in two letters, as Cloudflare names the request's country; "unknown" when there was none. Pages: where the visit arrived.</p>
<div class="us-cols"><div><h3>Visits by country</h3>${tallyBars(reading.countries, "Visits by country")}</div>
<div><h3>Visits by page</h3>${tallyBars(reading.pages, "Visits by page")}</div></div>`
  )
  const errors = f.errors.length
    ? `<div class="us-scroll"><table class="us-table"><caption class="ui-visually-hidden">Script errors by kind and browser</caption><thead><tr><th scope="col">Kind</th><th scope="col">browser</th><th scope="col">times</th></tr></thead><tbody>${f.errors
        .map(
          (e) =>
            `<tr><th scope="row">${esc(e.kind)}</th><td>${esc(e.browser)}</td><td>${n(e.count)}</td></tr>`
        )
        .join("")}</tbody></table></div>`
    : `<p class="us-note">None in this period.</p>`
  return `${section("health", "Visits and health", judged)}${perDay}${campaignTable(findings)}${where}${section("errors", "Script errors", errors)}${howJudged(["script-errors"])}${linkBuilder()}`
}

// ---- What to look at: the default view -------------------------------------------------------

/** The words of the device switch. */
const DEVICE_LABELS: Record<DeviceFilter, string> = {
  all: "All devices",
  phone: "Phone",
  desktop: "Desktop",
}

/** The marks of the device switch: the phone and the desktop every part of the site draws
 *  (lib/screen-icons.ts), and for all devices the two together, a phone before a screen. */
const deviceMark = (paths: string): string =>
  `<svg class="pf-ico" ${DEVICE_SVG} stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`
const DEVICE_MARKS: Record<DeviceFilter, string> = {
  all: deviceMark(
    `<path d="M8.5 10.5h-6a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v1.25M4 13.5h3.5M5.75 10.5v3"/><rect x="10.25" y="6.5" width="4.25" height="8" rx="1"/>`
  ),
  phone: deviceMark(DEVICE_PATHS.phone),
  desktop: deviceMark(DEVICE_PATHS.desktop),
}

/** Up to this many dots, one per visit; beyond it, a hundred dots, each one percent. */
export const DOTS_MAX = 100

function deviceSwitch(
  days: number,
  device: DeviceFilter,
  keep: Omit<Query, "days" | "device"> = {}
): string {
  return segments(
    "Device",
    DEVICE_FILTERS.map((d) => ({
      href: query({ ...keep, days, device: d }),
      label: DEVICE_LABELS[d],
      chosen: d === device,
      mark: DEVICE_MARKS[d],
    }))
  )
}

// The sketches: schematic screens, in two frames. Shapes only; the sentence carries the meaning.
export type Frame = "phone" | "desktop"
const FRAMES: Record<Frame, { w: number; h: number }> = {
  phone: { w: 120, h: 220 },
  desktop: { w: 220, h: 140 },
}
const rect = (x: number, y: number, w: number, h: number, cls: string, r = 0): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}"${r ? ` rx="${r}"` : ""} class="${cls}"/>`
const ring = (cx: number, cy: number, rx: number, ry: number): string =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" class="us-sk-spot"/>`
const label = (x: number, y: number, text: string): string =>
  `<text x="${x}" y="${y}" class="us-sk-label">${esc(text)}</text>`

/** Where each part of the cover sits in a frame, and where a press on nothing is drawn. */
const COVER: Record<
  Frame,
  {
    stars: [number, number][]
    title: [number, number, number, number][]
    line: [number, number, number, number][]
    when: [number, number, number, number][]
    pill: [number, number, number, number]
    /** fun, then cv. */
    pair: [[number, number, number, number], [number, number, number, number]]
    blob: [number, number, number, number]
    targets: Record<string, [number, number]>
  }
> = {
  phone: {
    stars: [
      [14, 22],
      [96, 18],
      [30, 50],
      [104, 60],
      [18, 120],
      [100, 132],
      [60, 14],
      [86, 196],
      [26, 180],
    ],
    title: [
      [22, 62, 76, 9],
      [30, 75, 60, 9],
    ],
    line: [
      [26, 92, 68, 3],
      [34, 98, 52, 3],
    ],
    when: [
      [44, 110, 14, 8],
      [61, 112, 18, 4],
      [46, 122, 28, 3],
    ],
    pill: [32, 138, 56, 14],
    pair: [
      [22, 136, 76, 13],
      [22, 153, 76, 13],
    ],
    blob: [38, 200, 44, 9],
    targets: {
      title: [60, 72],
      line: [60, 96],
      days: [51, 114],
      when: [60, 123],
      sky: [100, 40],
      other: [24, 150],
    },
  },
  desktop: {
    stars: [
      [16, 16],
      [200, 20],
      [40, 44],
      [190, 60],
      [24, 104],
      [204, 110],
      [110, 10],
      [170, 128],
      [56, 126],
    ],
    title: [
      [60, 30, 100, 9],
      [74, 42, 72, 9],
    ],
    line: [
      [66, 57, 88, 3],
      [78, 63, 64, 3],
    ],
    when: [
      [92, 72, 14, 8],
      [109, 74, 20, 4],
      [94, 84, 32, 3],
    ],
    pill: [86, 96, 48, 12],
    pair: [
      [66, 96, 42, 12],
      [112, 96, 42, 12],
    ],
    blob: [92, 124, 36, 8],
    targets: {
      title: [110, 40],
      line: [110, 60],
      days: [99, 76],
      when: [110, 85],
      sky: [186, 34],
      other: [34, 80],
    },
  },
}

function cover(frame: Frame, middle: string, marks = ""): string {
  const c = COVER[frame]
  return [
    ...c.stars.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.2" class="us-sk-star"/>`),
    ...c.title.map(([x, y, w, h]) => rect(x, y, w, h, "us-sk-ink")),
    ...c.line.map(([x, y, w, h]) => rect(x, y, w, h, "us-sk-soft")),
    rect(...c.when[0]!, "us-sk-ink"),
    ...c.when.slice(1).map(([x, y, w, h]) => rect(x, y, w, h, "us-sk-soft")),
    middle,
    rect(...c.blob, "us-sk-ui", c.blob[3] / 2),
    marks,
  ].join("")
}

function pill(frame: Frame): string {
  const [x, y, w, h] = COVER[frame].pill
  return rect(x, y, w, h, "us-sk-ui", h / 2)
}

function pair(frame: Frame): string {
  return COVER[frame].pair
    .map(([x, y, w, h], i) => {
      const cls = i === 0 ? "us-sk-ui us-sk-fill" : "us-sk-ui"
      return `${rect(x, y, w, h, cls, h / 2)}${label(x + w / 2, y + h / 2 + 2.5, i === 0 ? "fun" : "cv")}`
    })
    .join("")
}

/** A ring round a box, a little larger than it. */
function ringRound([x, y, w, h]: [number, number, number, number], pad = 6): string {
  return ring(x + w / 2, y + h / 2, w / 2 + pad, h / 2 + pad)
}

function game(frame: Frame, spot: Friction["spot"]): string {
  const { w } = FRAMES[frame]
  const cols = frame === "phone" ? 4 : 7
  const bw = frame === "phone" ? 20 : 22
  const left = (w - (cols * bw + (cols - 1) * 3)) / 2
  const top = frame === "phone" ? 34 : 32
  const bricks = Array.from({ length: cols * 3 }, (_, i) =>
    rect(
      left + (i % cols) * (bw + 3),
      top + Math.floor(i / cols) * 12,
      bw,
      9,
      "us-sk-ui us-sk-fill"
    )
  ).join("")
  const ballY = frame === "phone" ? 150 : 100
  const paddleY = frame === "phone" ? 188 : 120
  const paddle: [number, number, number, number] = [w / 2 - 16, paddleY, 32, 5]
  const mark =
    spot === "game-load"
      ? ring(w / 2, top + 15, (cols * (bw + 3)) / 2 + 8, 21)
      : ring(w / 2, (ballY + paddleY + 5) / 2, 30, (paddleY - ballY) / 2 + 12)
  return `${label(w / 2, top - 10, "the game")}${bricks}<circle cx="${w / 2 + 4}" cy="${ballY}" r="3.5" class="us-sk-ink"/>${rect(...paddle, "us-sk-ink")}${mark}`
}

function endCard(frame: Frame): string {
  const { w, h } = FRAMES[frame]
  const cw = frame === "phone" ? 92 : 120
  const ch = frame === "phone" ? 100 : 92
  const x = (w - cw) / 2
  const y = (h - ch) / 2
  const field: [number, number, number, number] = [x + 12, y + 36, cw - 24, 12]
  const button: [number, number, number, number] = [x + 12, y + 58, 40, 12]
  return `${rect(x, y, cw, ch, "us-sk-ui", 6)}${label(w / 2, y + 20, "end card")}${rect(...field, "us-sk-ui")}${rect(...button, "us-sk-ui us-sk-fill", 6)}${ringRound([field[0], field[1], field[2], button[1] + button[3] - field[1]], 7)}`
}

/** Presses on nothing, as rings at their targets; the area grows with the presses. */
function deadMarks(frame: Frame, targets: { key: string; count: number }[]): string {
  const max = Math.max(1, ...targets.map((t) => t.count))
  return targets
    .map((t) => {
      const [x, y] = COVER[frame].targets[t.key] ?? COVER[frame].targets.other!
      const r = 3 + 8 * Math.sqrt(t.count / max)
      return `<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" class="us-sk-hit"/>`
    })
    .join("")
}

/** The sketch of a friction's screen with its spot marked. Decorative: the sentence says it. */
export function sketchOf(f: Friction, frame: Frame): string {
  const { w, h } = FRAMES[frame]
  let inner = ""
  if (f.sketch === "game") inner = game(frame, f.spot)
  else if (f.sketch === "end") inner = endCard(frame)
  else if (f.sketch === "pair") {
    const [fun, cv] = COVER[frame].pair
    const spot =
      f.spot === "fun"
        ? ringRound(fun, 5)
        : ringRound([fun[0], fun[1], cv[0] + cv[2] - fun[0], cv[1] + cv[3] - fun[1]], 6)
    inner = cover(frame, pair(frame), spot)
  } else if (f.spot === "pill") inner = cover(frame, pill(frame), ringRound(COVER[frame].pill, 6))
  else inner = cover(frame, pill(frame), deadMarks(frame, f.targets ?? []))
  return `<svg class="us-sk us-sk--${frame}" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">${rect(1, 1, w - 2, h - 2, "us-sk-dev", frame === "phone" ? 14 : 8)}${inner}</svg>`
}

/** One dot per visit of the base, the affected ones filled; past DOTS_MAX, one dot per percent. */
export function dotsOf(x: number, y: number): string {
  if (y === 0) return ""
  const scaled = y > DOTS_MAX
  const total = scaled ? DOTS_MAX : y
  const filled = scaled ? Math.round((x / y) * DOTS_MAX) : x
  const dots = Array.from(
    { length: total },
    (_, i) => `<i${i < filled ? ` class="is-hit"` : ""}></i>`
  ).join("")
  const caption = scaled
    ? `<p class="us-dots__caption">Each dot is 1% of the ${n(y)} visits.</p>`
    : ""
  return `<div class="us-dots" aria-hidden="true">${dots}</div>${caption}`
}

function mark(name: string, c: { x: number; y: number } | null): string {
  const width = c && c.y > 0 ? (c.x / c.y) * 100 : 0
  return `<div class="us-mark"><dt>${name}</dt><dd><span class="us-mark__bar" aria-hidden="true"><i style="inline-size: ${width.toFixed(1)}%"></i></span><span>${c ? `${n(c.x)} of ${n(c.y)}` : "none"}</span></dd></div>`
}

function trend(f: Friction): string {
  if (!TREND_WORDS.includes(f.trend)) throw new Error(`not a trend word: ${f.trend}`)
  // "before" only when the period before had visits in the base: "0 of 0" says nothing.
  const before = f.before && f.before.y > 0 ? mark("before", f.before) : ""
  const tone = f.trend === "better" ? " is-good" : f.trend === "worse" ? " is-bad" : ""
  return `<div class="us-trend"><p class="us-trend__word${tone}">${esc(f.trend)}</p><dl class="us-trend__marks">${before}${mark("now", f.now)}</dl></div>`
}

/** The frame a card draws with all devices: the device most affected visits used. A tie, or
 *  a majority of other devices, draws a phone. */
export function frameOf(byDevice: NowCount["byDevice"]): Frame {
  return byDevice.desktop > byDevice.phone && byDevice.desktop > byDevice.other
    ? "desktop"
    : "phone"
}

const DEVICE_SIDES = [
  { key: "phone", one: "on a phone", many: "on phones" },
  { key: "desktop", one: "on a desktop", many: "on desktops" },
  { key: "other", one: "on another device", many: "on other devices" },
] as const

/** Where the affected visits were, in plain words: "10 on phones, 1 on a desktop". */
export function deviceSplit(now: NowCount): string {
  const sides = DEVICE_SIDES.map((d) => ({ ...d, count: now.byDevice[d.key] }))
    .filter((d) => d.count > 0)
    .sort((a, b) => b.count - a.count)
  if (sides.length === 0) return ""
  if (sides.length === 1) {
    const only = sides[0]!
    return only.count === 1
      ? `${only.one[0]!.toUpperCase()}${only.one.slice(1)}`
      : `All ${only.many}`
  }
  // Beside the others, other devices are said short ("1 other"), so the line fits a card.
  const text = sides
    .map((d) => `${n(d.count)} ${d.key === "other" ? "other" : d.count === 1 ? d.one : d.many}`)
    .join(", ")
  return text
}

function card(f: Friction, device: DeviceFilter): string {
  const frame: Frame = device === "all" ? frameOf(f.now.byDevice) : device
  // With all devices, the sketch says which device it draws, from the rows.
  const where =
    device === "all" && f.now.x > 0
      ? `<p class="us-card__where">${esc(deviceSplit(f.now))}</p>`
      : ""
  return `<li class="us-card"><p class="us-card__say">${esc(f.sentence)}</p><div class="us-card__figure"><div class="us-card__body${frame === "desktop" ? " is-wide" : ""}">${sketchOf(f, frame)}<div class="us-card__side">${dotsOf(f.now.x, f.now.y)}${trend(f)}</div></div>${where}</div></li>`
}

function path(findings: UsageFindings): string {
  return `<ol class="us-path">${findings.path
    .map((p, i) => {
      const loss = i === findings.lossAt
      const gap =
        i === 0
          ? ""
          : loss
            ? `<span class="us-path__gap is-loss">most leave here</span>`
            : `<span class="us-path__gap" aria-hidden="true"></span>`
      return `<li class="us-path__step${loss ? " is-loss" : ""}">${gap}<span class="us-path__block"><b>${n(p.count)}</b> <span>${esc(p.label)}</span></span></li>`
    })
    .join("")}</ol>`
}

const COPY_SCRIPT = `(() => {
  const button = document.querySelector("[data-us-copy]")
  const text = document.getElementById("us-brief")
  const said = document.querySelector("[data-us-copied]")
  if (!button || !text || !said) return
  button.hidden = false
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text.textContent || "")
      said.textContent = "Copied"
      button.classList.add("is-done")
    } catch {
      const details = text.closest("details")
      if (details) details.open = true
      const range = document.createRange()
      range.selectNodeContents(text)
      const selection = getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
      said.textContent = "Selected: copy it with the keyboard"
    }
  })
})()`

function aiPart(brief: string): string {
  return `<section class="us-ai" aria-label="Copy for AI"><div class="us-ai__row"><button type="button" class="us-copy" data-us-copy hidden>Copy for AI</button><span class="us-copied" data-us-copied role="status"></span></div><details class="ui-expand us-brief"><summary class="ui-expand__trigger">What will be copied</summary><div class="ui-expand__panel"><div class="ui-expand__content"><pre id="us-brief" tabindex="0">${esc(brief)}</pre></div></div></details></section>`
}

/** The default view's rules, after the frame's. Tier-2 tokens only. The accent marks where to
 *  look (the affected visits, the spot, the biggest loss), never danger; each mark has a shape
 *  too: a filled dot against a hollow one, a ring, words. */
export const SIMPLE_STYLE = `
.pf-main:has(> .us) { container-type: inline-size; }
${HEAD_FILTERS}.us > .pf-h2:first-child { margin-block-start: 0; }
.us-cards { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-base); margin: 0; padding: 0; list-style: none; }
@container (min-width: 52rem) { .us-cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
/* Each card takes two rows of the list's grid (a subgrid): the sentences of a row share one
   height, so the figures (sketch, dots, trend) of the cards in a row start on one line. */
.us-card { display: grid; grid-row: span 2; grid-template-rows: subgrid; row-gap: var(--space-base); padding: var(--space-base); border-radius: var(--radius-panel); background: var(--paper-raised); min-inline-size: 0; }
.us-card__say { margin: 0; font-size: var(--type-lead-size); line-height: var(--type-lead-leading); font-weight: 500; text-wrap: pretty; }
/* The figure: the sketch beside its dots and trend, then the device line across the card. */
.us-card__figure { display: grid; gap: var(--space-snug); align-self: start; min-inline-size: 0; }
.us-card__body { display: flex; flex-wrap: wrap; gap: var(--space-base); align-items: flex-start; }
/* The desktop frame is wide: the dots and the trend go under it, on purpose. */
.us-card__body.is-wide { flex-direction: column; }
.us-card__side { display: flex; flex-direction: column; gap: var(--space-base); min-inline-size: 0; }
.us-card__where { margin: 0; color: var(--ink-mute); font-size: var(--type-micro-size); line-height: 1.35; }
.us-sk { flex: none; block-size: auto; }
.us-sk--phone { inline-size: 6rem; }
.us-sk--desktop { inline-size: 10rem; }
.us-sk .us-sk-dev { fill: var(--paper); stroke: var(--ink-mute); stroke-width: 1.5; }
.us-sk .us-sk-ink { fill: var(--ink-soft); }
.us-sk .us-sk-soft { fill: var(--line); }
.us-sk .us-sk-star { fill: var(--ink-soft); }
.us-sk .us-sk-ui { fill: none; stroke: var(--ink-soft); stroke-width: 1.2; }
.us-sk .us-sk-ui.us-sk-fill { fill: var(--line); }
.us-sk .us-sk-label { fill: var(--ink-mute); font-size: 7.5px; text-anchor: middle; font-family: inherit; }
.us-sk .us-sk-spot { fill: none; stroke: var(--accent); stroke-width: 2.2; stroke-dasharray: 4 2.5; }
.us-sk .us-sk-hit { fill: color-mix(in oklab, var(--accent) 30%, transparent); stroke: var(--accent); stroke-width: 1.4; }
.us-dots { display: grid; grid-template-columns: repeat(10, 0.625rem); gap: 0.1875rem; }
.us-dots i { display: block; inline-size: 0.625rem; block-size: 0.625rem; box-sizing: border-box; border: 1.5px solid var(--ink-soft); border-radius: 50%; }
.us-dots i.is-hit { border-color: var(--ink); background: var(--ink); }
.us-dots__caption { margin: calc(var(--space-snug) * -1) 0 0; color: var(--ink-mute); font-size: var(--type-micro-size); }
.us-trend { display: grid; gap: var(--space-tight); }
.us-trend__word { margin: 0; font-weight: 600; }
.us-trend__word.is-good { color: var(--us-good); }
.us-trend__word.is-bad { color: var(--us-bad); }
.us-trend__marks { display: grid; gap: var(--space-hair); margin: 0; font-size: var(--type-label-size); }
.us-mark { display: grid; grid-template-columns: 2.75rem 2.5rem auto; gap: var(--space-tight); align-items: center; }
.us-mark dt { color: var(--ink-mute); }
.us-mark dd { display: contents; margin: 0; }
.us-mark__bar { display: block; block-size: 0.375rem; border-radius: var(--radius-mark); background: var(--line); overflow: hidden; }
.us-mark__bar i { display: block; block-size: 100%; background: var(--ink-mute); }
.us-mark:last-child .us-mark__bar i { background: var(--ink); }
.us-mark:only-child .us-mark__bar i { background: var(--ink); }
.us-mark dd > span:last-child { font-variant-numeric: tabular-nums; white-space: nowrap; }
.us-path { display: flex; flex-wrap: wrap; gap: var(--space-snug) 0; margin: 0; padding: 0; list-style: none; }
.us-path__step { display: flex; flex: 1 1 0; min-inline-size: 0; }
/* The basis is the gap before the block, so every block gets the same share of the rest. */
.us-path__step:has(> .us-path__gap) { flex-basis: 2rem; }
.us-path__step:has(> .us-path__gap.is-loss) { flex-basis: 6rem; }
.us-path__gap { flex: 0 0 2rem; display: flex; align-items: center; justify-content: center; color: var(--ink-soft); font-size: var(--type-label-size); }
.us-path__gap::before { content: "→"; }
.us-path__gap.is-loss { flex: 0 0 6rem; flex-direction: column; gap: var(--space-hair); padding-inline: var(--space-tight); border-block-end: 3px solid var(--accent); color: var(--accent-text); font-weight: 600; line-height: 1.15; text-align: center; }
.us-path__gap.is-loss::before { content: "↓"; }
.us-path__block { flex: 1 1 auto; display: flex; flex-direction: column; min-inline-size: 0; padding: var(--space-snug) var(--space-base); border-radius: var(--radius-control); background: var(--paper-raised); }
.us-path__block b { font-size: var(--type-lead-size); line-height: 1.15; font-variant-numeric: tabular-nums; }
.us-path__block span { color: var(--ink-mute); font-size: var(--type-label-size); }
@container (max-width: 47.99rem) {
  /* Narrow: five full-width rows, top to bottom; the loss is a slim row between its two steps. */
  .us-path { flex-direction: column; flex-wrap: nowrap; }
  .us-path__step,
  .us-path__step:has(> .us-path__gap),
  .us-path__step:has(> .us-path__gap.is-loss) { flex: none; flex-direction: column; }
  .us-path__gap { display: none; }
  .us-path__gap.is-loss { display: flex; flex: none; flex-direction: row; justify-content: flex-start; gap: var(--space-tight); padding: 0 0 var(--space-snug) var(--space-base); border: 0; }
  .us-path__block { flex-direction: row; align-items: baseline; gap: var(--space-snug); }
}
.us-ai { margin-block-start: var(--space-block); }
.us-ai__row { display: flex; flex-wrap: wrap; gap: var(--space-base); align-items: center; }
.us-copy { min-block-size: 2.5rem; padding: var(--space-snug) var(--space-base); border: 1px solid var(--ink); border-radius: var(--radius-control); background: var(--ink); color: var(--paper); font: inherit; font-weight: 600; cursor: pointer; transition: background-color var(--motion-micro) var(--ease-out), color var(--motion-micro) var(--ease-out); }
.us-copy:hover { background: var(--ink-mute); border-color: var(--ink-mute); }
.us-copy:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; }
.us-copy.is-done { background: transparent; color: var(--ink); }
.us-copied { color: var(--ink-mute); font-size: var(--type-label-size); }
.us-brief { margin-block-start: var(--space-snug); color: var(--ink-mute); font-size: var(--type-label-size); }
.us-brief pre { max-block-size: 22rem; overflow: auto; margin: var(--space-snug) 0 0; padding: var(--space-base); border-radius: var(--radius-control); background: var(--paper-raised); color: var(--ink); font-variation-settings: "MONO" var(--voice-mono); font-size: var(--type-micro-size); line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.us-all { margin: var(--space-block) 0 0; font-size: var(--type-label-size); }
`

export interface SimplePageOptions extends UsagePageOptions {
  device: DeviceFilter
  /** The text copied for an AI (`usageBrief`). */
  brief: string
}

const DEVICE_NOUN: Record<DeviceFilter, string> = { all: "", phone: "phone ", desktop: "desktop " }

/** What to look at. `findings` null: the rows could not be read. */
export function renderUsage(findings: UsageFindings | null, options: SimplePageOptions): UsagePage {
  const { days, device } = options
  const tools = `${periods(days, { device })}${deviceSwitch(days, device)}`
  const stage = `stage ${esc(options.stage)}`
  const all = `<p class="us-all"><a href="${esc(query({ days, device, view: "numbers" }))}">Every count</a></p>`
  const page = (meta: string, inner: string): UsagePage => ({
    meta,
    tools,
    body: `<div class="us">${inner}${all}</div>`,
    style: `${JUDGED_COLOURS}${SIMPLE_STYLE}`,
    script: COPY_SCRIPT,
  })
  if (!findings) {
    return page(`Usage: could not read · ${stage}`, `<p class="pf-lead">Usage: could not read.</p>`)
  }
  const meta = `Read ${esc(readTime(findings.end))} (Oslo) · ${n(findings.visits)} ${DEVICE_NOUN[device]}visits in the last ${n(days)} days · ${stage}${
    options.capped ? ` · only the newest ${n(options.cap ?? 0)} rows were read` : ""
  }`
  if (findings.visits === 0) {
    return page(meta, `<p class="pf-lead">No ${DEVICE_NOUN[device]}visits in this period.</p>`)
  }
  const pathPart = `<h2 class="pf-h2">The path</h2>${path(findings)}`
  if (findings.tooFew) {
    return page(
      meta,
      `<p class="pf-lead">Only ${n(findings.acted)} ${findings.acted === 1 ? "visit" : "visits"} did anything in this period: too few to say what to look at.</p>${pathPart}${aiPart(options.brief)}`
    )
  }
  const cards = findings.cards.length
    ? `<ol class="us-cards">${findings.cards.map((f) => card(f, device)).join("")}</ol>`
    : `<p class="pf-lead">Nothing stands out in this period.</p>`
  return page(
    meta,
    `<h2 class="pf-h2">Look at these</h2>${cards}${pathPart}${aiPart(options.brief)}`
  )
}
