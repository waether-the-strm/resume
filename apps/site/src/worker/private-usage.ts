// The Usage room of /_/ (#415, ADR 0022): the reading of the cover's and the game's usage rows
// (`usage-reading.ts`) drawn as HTML for the frame. Counts first; a share only beside its count,
// and only of the base it says. No chart library, no script: bars are plain CSS widths.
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
import { DAYS_DEFAULT, DAYS_MAX } from "./usage.ts"

/** The periods the room offers, as `?days=`. "all" is the store's whole window. */
export const PERIODS = [
  { value: "7", days: 7, label: "7 days" },
  { value: "30", days: 30, label: "30 days" },
  { value: "all", days: DAYS_MAX, label: `All (${DAYS_MAX} days)` },
] as const

/** Below this many visits that did anything, the page says the shares are of a small number. */
export const FEW = 30

/** The period of a request: `?days=7`, `30` or `all`; anything else is the default, 30. */
export function usagePeriod(url: URL): number {
  const raw = url.searchParams.get("days")
  const found = PERIODS.find((p) => p.value === raw)
  return found ? found.days : DAYS_DEFAULT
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

function periods(days: number): string {
  return `<nav aria-label="Period"><ul class="us-periods">${PERIODS.map(
    (p) =>
      `<li><a href="?days=${p.value}"${p.days === days ? ` aria-current="page"` : ""}>${esc(p.label)}</a></li>`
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
}

/** The room for the frame. `reading` null: the rows could not be read. */
export function renderUsage(reading: UsageReading | null, options: UsagePageOptions): UsagePage {
  const tools = periods(options.days)
  const stage = `stage ${esc(options.stage)}`
  if (!reading) {
    return {
      meta: `Usage: could not read · ${stage}`,
      tools,
      body: `<p class="pf-lead">Usage: could not read.</p>`,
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
      body: `<p class="pf-lead">No visits in this period.</p>`,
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
    body: `${tiles}${funnel}${device}${hint}${animations}${friction}${perDay}${countries}`,
    style: USAGE_STYLE,
  }
}
