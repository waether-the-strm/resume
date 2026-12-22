// The Usage room of /_/ (#415, ADR 0022), drawn as HTML for the frame. Two views:
//   - the default (`renderUsage`): what to look at. At most three frictions from
//     `usage-findings.ts`, each a sentence, a sketch of the screen with the spot marked, one dot
//     per visit and a trend word; the path in five steps; the text copied for an AI.
//   - `?view=numbers` (`renderUsageNumbers`): every count of `usage-reading.ts`, in sections.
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
  TREND_WORDS,
  type DeviceFilter,
  type Friction,
  type NowCount,
  type UsageFindings,
} from "./usage-findings.ts"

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

/** The room's own rules, after the frame's. Tier-2 tokens only. */
export const USAGE_STYLE = `
.us-periods { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: var(--space-snug); margin: 0; padding: 0; list-style: none; }
.us-periods a { display: inline-block; padding: var(--space-tight) var(--space-snug); border: 1px solid var(--line); border-radius: var(--radius-control); color: var(--ink); text-decoration: none; transition: border-color var(--motion-micro) var(--ease-out); }
.us-periods a:hover { border-color: var(--ink-soft); }
.us-periods a[aria-current] { border-color: var(--ink); font-weight: 600; }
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

/** A query string for the room: only what differs from the defaults, `?` included. */
function query(q: { days: number; device?: DeviceFilter; view?: UsageView }): string {
  const params = new URLSearchParams()
  const period = PERIODS.find((p) => p.days === q.days)
  if (period && period.days !== ROOM_DAYS_DEFAULT) params.set("days", period.value)
  if (q.device && q.device !== "all") params.set("device", q.device)
  if (q.view === "numbers") params.set("view", "numbers")
  const s = params.toString()
  return s ? `?${s}` : "?"
}

function periods(days: number, keep: { device?: DeviceFilter; view?: UsageView } = {}): string {
  return `<nav aria-label="Period"><ul class="us-periods">${PERIODS.map(
    (p) =>
      `<li><a href="${esc(query({ days: p.days, ...keep }))}"${p.days === days ? ` aria-current="page"` : ""}>${esc(p.label)}</a></li>`
  ).join("")}</ul></nav>`
}

function tile(value: number, line: string): string {
  return `<li><div class="ui-stat"><span class="ui-stat__value">${n(value)}</span><span class="ui-stat__line">${esc(line)}</span></div></li>`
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

/** Every count, in sections (`?view=numbers`). `reading` null: the rows could not be read. */
export function renderUsageNumbers(
  reading: UsageReading | null,
  options: UsagePageOptions
): UsagePage {
  const tools = periods(options.days, { view: "numbers" })
  const stage = `stage ${esc(options.stage)}`
  const back = `<p class="us-back"><a href="${esc(query({ days: options.days }))}">Back to what to look at</a></p>`
  if (!reading) {
    return {
      meta: `Usage: could not read · ${stage}`,
      tools,
      body: `<p class="pf-lead">Usage: could not read.</p>${back}`,
      style: USAGE_STYLE,
    }
  }
  const meta = `Read ${esc(readTime(reading.end))} (Oslo) · ${n(reading.visits)} visits in the last ${n(reading.days)} days · ${stage}${
    options.capped ? ` · only the newest ${n(options.cap ?? 0)} rows were read` : ""
  }`
  if (reading.visits === 0) {
    return {
      meta,
      tools,
      body: `<p class="pf-lead">No visits in this period.</p>${back}`,
      style: USAGE_STYLE,
    }
  }

  const step = (id: string) => reading.funnel.find((s) => s.id === id)?.count ?? 0
  const base = step(BASE_STEP)
  const tiles = `<ul class="pf-tiles" aria-label="Headline numbers">${[
    tile(reading.visits, "visits"),
    tile(base, "visits that did anything"),
    tile(reading.choices.fun, "visits that chose fun"),
    tile(reading.gamesFinished, "games finished (won or left)"),
  ].join("")}</ul>`
  const few =
    base < FEW
      ? `<p class="us-note">Few visits did anything in this period (${n(base)}): every share below is of that small number.</p>`
      : ""
  const pages = reading.pages.map((p) => `${p.key}: ${n(p.count)}`).join(", ")

  const funnel = section(
    "funnel",
    "The funnel",
    `<p class="us-note">Counted in visits, each visit once per step. The share is of the visits that did anything (${n(base)}): a visit with no input may be a machine. Pages arrived on: ${esc(pages)}.</p>
${few}
${bars(
  reading.funnel.map((s) => ({
    label: s.label,
    caption: s.definition,
    count: s.count,
    isBase: s.id === BASE_STEP,
    // Above the base: its share would not be of the base.
    above: s.id === "arrived",
  })),
  base,
  "The funnel"
)}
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
  const controlTable = `<div class="us-scroll"><table class="us-table">
<caption class="ui-visually-hidden">Games by control</caption>
<thead><tr><th scope="col">Control</th><th scope="col">launched</th><th scope="col">moved</th><th scope="col">finished</th></tr></thead>
<tbody>${reading.device.control
    .map(
      (c) =>
        `<tr><th scope="row">${esc(c.control)}</th><td>${n(c.launched)}</td><td>${n(c.moved)}</td><td>${n(c.finished)}</td></tr>`
    )
    .join("")}</tbody></table></div>`
  const device = section(
    "device",
    "Device and control",
    `<p class="us-note">${esc(DEVICE_RULE)}</p>
${deviceTable}
<p class="us-note">Games (not visits) by the control named in their first launch, first move and end.</p>
${controlTable}
<div class="us-cols"><div><h3>Another control taken up</h3>${tallyBars(reading.device.switches, "Another control taken up")}</div></div>`
  )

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
  const hint = section(
    "hint",
    "The hint",
    `<p class="us-note">Visits by the furthest moment of the hint shown before their first press on the pill (<code>pill_press.seen</code>); the shares are of that row's visits.</p>
${hintTable}
<div class="us-cols"><div><h3>Visits shown each moment</h3>${tallyBars(reading.hint.shown, "Visits shown each moment")}</div></div>`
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

  const f = reading.friction
  const errors = f.errors.length
    ? `<div class="us-scroll"><table class="us-table"><caption class="ui-visually-hidden">Script errors by kind and browser</caption><thead><tr><th scope="col">Kind</th><th scope="col">browser</th><th scope="col">times</th></tr></thead><tbody>${f.errors
        .map(
          (e) =>
            `<tr><th scope="row">${esc(e.kind)}</th><td>${esc(e.browser)}</td><td>${n(e.count)}</td></tr>`
        )
        .join("")}</tbody></table></div>`
    : `<p class="us-note">None in this period.</p>`
  const friction = section(
    "friction",
    "Friction",
    `${bars(
      [
        { label: "games started", count: f.gamesStarted },
        {
          label: "never launched",
          caption: "a game_start with no game_launch",
          count: f.neverLaunched,
        },
        { label: "never moved", caption: "a game_start with no game_move", count: f.neverMoved },
      ],
      null,
      "Games"
    )}
<div class="us-cols">
<div><h3>Left during play, by</h3>${tallyBars(f.leftEarly, "Left during play, by")}</div>
<div><h3>Presses on nothing, on</h3>${tallyBars(f.deadClicks, "Presses on nothing, on")}</div>
<div><h3>Drawn without the stones, why</h3>${tallyBars(f.cssFallback, "Drawn without the stones, why")}</div>
<div><h3>Frame rate at a game's end</h3>${tallyBars(f.frameRate, "Frame rate at a game's end", { under30: "under 30", "30to50": "30 to 50", over50: "over 50" })}</div>
</div>
<h3 class="pf-h2">Script errors</h3>
${errors}`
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

  const countries = section(
    "countries",
    "Visits by country",
    `<p class="us-note">Two letters, as Cloudflare names the request's country; "unknown" when there was none.</p>
${tallyBars(reading.countries, "Visits by country")}`
  )

  return {
    meta,
    tools,
    body: `${back}${tiles}${funnel}${device}${hint}${animations}${friction}${perDay}${countries}`,
    style: USAGE_STYLE,
  }
}

// ---- What to look at: the default view -------------------------------------------------------

/** The words of the device switch. */
const DEVICE_LABELS: Record<DeviceFilter, string> = {
  all: "All devices",
  phone: "Phone",
  desktop: "Desktop",
}

/** Up to this many dots, one per visit; beyond it, a hundred dots, each one percent. */
export const DOTS_MAX = 100

function deviceSwitch(days: number, device: DeviceFilter): string {
  return `<nav class="us-device" aria-label="Device"><ul class="us-periods">${DEVICE_FILTERS.map(
    (d) =>
      `<li><a href="${esc(query({ days, device: d }))}"${d === device ? ` aria-current="page"` : ""}>${esc(DEVICE_LABELS[d])}</a></li>`
  ).join("")}</ul></nav>`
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
  return `<div class="us-trend"><p class="us-trend__word">${esc(f.trend)}</p><dl class="us-trend__marks">${before}${mark("now", f.now)}</dl></div>`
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
.us-periods { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: var(--space-snug); margin: 0; padding: 0; list-style: none; }
.us-periods a { display: inline-block; padding: var(--space-tight) var(--space-snug); border: 1px solid var(--line); border-radius: var(--radius-control); color: var(--ink); text-decoration: none; transition: border-color var(--motion-micro) var(--ease-out); }
.us-periods a:hover { border-color: var(--ink-soft); }
.us-periods a[aria-current] { border-color: var(--ink); font-weight: 600; }
@container (min-width: 40rem) { .us-device { margin-inline-start: var(--space-base); } }
.us > .pf-h2:first-child { margin-block-start: 0; }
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
  const all = `<p class="us-all"><a href="${esc(query({ days, view: "numbers" }))}">Every count</a></p>`
  const page = (meta: string, inner: string): UsagePage => ({
    meta,
    tools,
    body: `<div class="us">${inner}${all}</div>`,
    style: SIMPLE_STYLE,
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
