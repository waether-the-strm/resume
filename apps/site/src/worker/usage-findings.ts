// What the Usage room says first (#415, ADR 0022): a few frictions as sentences, where on the
// screen each happens, whether it is getting better, and the path in five steps. Pure: the rows
// of one stage in, plain data out. No DOM, no D1. The room draws it (`private-usage.ts`); the
// whole reading of every count stays in `usage-reading.ts`.
//
// A visit is one load of a page. Rows are grouped by visit here only to count each visit once;
// no visit's id, no per-visit sequence and nothing that joins two visits leaves this file.
//
// The rows cover twice the period: this period and the one before it, so each friction can say
// whether it moved. A visit belongs to the period its first row was received in.

import type { StoredUsageRow } from "./usage.ts"
import { DAY_MS, dayOf, deviceOf, share, timeOf, type Device } from "./usage-reading.ts"

/** A friction with fewer visits affected never makes a card. */
export const MIN_AFFECTED = 3
/** At most this many cards. */
export const MAX_CARDS = 3
/** Under this many visits in a friction's base, in either period, the trend is too early. */
export const TREND_MIN_BASE = 8
/** A share that moved less than this many points is the same. */
export const TREND_MARGIN = 15
/** Under this many visits that did anything in the period, the room shows no cards. */
export const TOO_FEW = 8
/** A game slower than this to come up is a slow load. */
export const SLOW_LOAD_MS = 1000

export const TREND_WORDS = ["better", "worse", "the same", "too early to say"] as const
export type TrendWord = (typeof TREND_WORDS)[number]

export const DEVICE_FILTERS = ["all", "phone", "desktop"] as const
export type DeviceFilter = (typeof DEVICE_FILTERS)[number]

/** The screen a friction happens on: what the card's sketch draws. */
export type Sketch = "cover" | "pair" | "game" | "end"
/** Where on that screen; one card per spot. */
export type Spot = "pill" | "pair" | "fun" | "cover-words" | "game" | "game-load" | "end"

/** What a visit's rows say, once: the predicates of the catalogue read only this. */
export interface VisitFacts {
  device: Device
  /** The link's tags (#530), as the visit row kept them; absent with no tag. */
  source?: string
  campaign?: string
  reduced: boolean
  acted: boolean
  hintShown: boolean
  presses: number
  /** Presses on the pill before the first choice (all of them when nothing was chosen). */
  pressesBeforeChoice: number
  /** The pair was on screen: a split or a choice. */
  pair: boolean
  /** Times the pair closed by itself with nothing chosen since the press that opened it. */
  folds: number
  choseFun: boolean
  chose: boolean
  /** The targets of presses on things that do nothing, one entry per press. */
  deadTargets: string[]
  moved: boolean
  /** The games that came up, by their number in the visit. */
  games: {
    from: string
    loadMs: number
    launched: boolean
    /** The last end said: won, left, hidden; "none" when the game never said one. */
    outcome: string
    saved: boolean
  }[]
}

interface Catalogued {
  id: string
  /** Plain words, for the text copied for an AI. */
  label: string
  sketch: Sketch
  spot: Spot
  /** Counted and copied, never a card. */
  noCard?: boolean
  base: (v: VisitFacts) => boolean
  hit: (v: VisitFacts) => boolean
  say: (c: { x: number; y: number; hits: VisitFacts[]; device: DeviceFilter }) => string
}

/** The words for where a press on nothing landed (`dead_click.target`). */
export const TARGET_WORDS: Record<string, string> = {
  days: "the days counter",
  sky: "the empty sky",
  title: "the title",
  line: "the line under it",
  when: "the date",
  other: "somewhere else",
}

const PRESSED: Record<DeviceFilter, string> = {
  all: "pressed",
  phone: "tapped",
  desktop: "clicked",
}

const started = (v: VisitFacts) => v.games.length > 0

/** The frictions the room tracks, in no order: the ranking orders them. */
export const CATALOGUE: readonly Catalogued[] = [
  {
    id: "pair-folded",
    label: "the pair closed by itself before anything was chosen",
    sketch: "pair",
    spot: "pair",
    base: (v) => v.pair,
    hit: (v) => v.folds > 0,
    say: ({ x, y }) =>
      `In ${x} of ${y} visits the pair closed by itself before anything was chosen.`,
  },
  {
    id: "dead-taps",
    label: "pressed something that does nothing",
    sketch: "cover",
    spot: "cover-words",
    base: (v) => v.acted,
    hit: (v) => v.deadTargets.length > 0,
    say: ({ x, y, hits, device }) => {
      const top = targetsOf(hits).map((t) => TARGET_WORDS[t.key] ?? TARGET_WORDS.other)
      const where =
        top.length === 0
          ? ""
          : top.length === 1
            ? `, on ${top[0]}`
            : top.length === 2
              ? `, on ${top[0]} and ${top[1]}`
              : `, mostly ${top[0]} and ${top[1]}`
      return `${x} of ${y} visits ${PRESSED[device]} something that does nothing${where}.`
    },
  },
  {
    id: "hint-ignored",
    label: "were shown the pill's hint and never pressed the pill",
    sketch: "cover",
    spot: "pill",
    base: (v) => v.hintShown,
    hit: (v) => v.presses === 0,
    say: ({ x, y }) =>
      `In ${x} of ${y} visits the pill's hint played and the pill was never pressed.`,
  },
  {
    id: "pressed-again",
    label: "pressed the pill more than once before choosing",
    sketch: "pair",
    spot: "pair",
    base: (v) => v.presses > 0,
    hit: (v) => v.pressesBeforeChoice >= 2,
    say: ({ x, y }) =>
      `In ${x} of ${y} visits the pill was pressed more than once before a choice.`,
  },
  {
    id: "fun-no-game",
    label: "chose the game and did not get one",
    sketch: "pair",
    spot: "fun",
    base: (v) => v.choseFun,
    hit: (v) => !started(v),
    say: ({ x, y, hits }) => {
      const reduced = hits.filter((v) => v.reduced).length
      const also = reduced > 0 && reduced * 2 >= x ? ` ${reduced} of them had reduced motion.` : ""
      return `In ${x} of ${y} visits someone chose the game and no game came up.${also}`
    },
  },
  {
    id: "game-cut-short",
    label: "a game was left, or the page closed, before the end",
    sketch: "game",
    spot: "game",
    // People also simply stop playing: counted, never a card.
    noCard: true,
    base: started,
    hit: (v) => v.games.some((g) => g.outcome !== "won"),
    say: ({ x, y }) =>
      `In ${x} of ${y} visits with a game, a game was left or the page closed before the end.`,
  },
  {
    id: "never-launched",
    label: "the game came up and the ball was never launched",
    sketch: "game",
    spot: "game",
    base: started,
    hit: (v) => v.games.some((g) => !g.launched),
    say: ({ x, y }) => `In ${x} of ${y} visits with a game, a ball was never launched.`,
  },
  {
    id: "slow-load",
    label: "the game took over a second to come up",
    sketch: "game",
    spot: "game-load",
    base: (v) => v.games.some((g) => g.from !== "again"),
    hit: (v) => v.games.some((g) => g.from !== "again" && g.loadMs > SLOW_LOAD_MS),
    say: ({ x, y }) => `In ${x} of ${y} visits the game took over a second to come up.`,
  },
  {
    id: "end-not-saved",
    label: "won a game, and the time was not saved",
    sketch: "end",
    spot: "end",
    base: (v) => v.games.some((g) => g.outcome === "won"),
    hit: (v) => v.games.some((g) => g.outcome === "won" && !g.saved),
    say: ({ x, y }) => `In ${x} of ${y} visits that won a game, the time was not saved.`,
  },
]

/** Counted for the AI only, never a card: a visit with no input may be a machine. */
export const UNTOUCHED: Catalogued = {
  id: "never-touched",
  label: "never touched the page (may be machines)",
  sketch: "cover",
  spot: "cover-words",
  noCard: true,
  base: () => true,
  hit: (v) => !v.acted,
  say: ({ x, y }) => `${x} of ${y} visits never touched the page.`,
}

export interface Count {
  /** Visits affected. */
  x: number
  /** Visits in the friction's base. */
  y: number
}

/** This period's count, with the affected visits by device: aggregates only. */
export interface NowCount extends Count {
  byDevice: Record<Device, number>
}

export interface Friction {
  id: string
  label: string
  sketch: Sketch
  spot: Spot
  /** False for a friction that is never a card. */
  card: boolean
  sentence: string
  now: NowCount
  /** The period before; null when there is none to compare with. */
  before: Count | null
  trend: TrendWord
  /** Where presses on nothing landed, in presses (dead taps only), largest first. */
  targets?: { key: string; count: number }[]
}

export interface PathStep {
  id: "arrived" | "pressed" | "chose" | "played" | "finished"
  label: string
  count: number
}

export interface UsageFindings {
  days: number
  /** The period's last instant (ISO). */
  end: string
  device: DeviceFilter
  /** Visits in the period, for the device. */
  visits: number
  /** Of them, visits that did anything. */
  acted: number
  /** Fewer than TOO_FEW visits did anything: no cards. */
  tooFew: boolean
  /** True when the rows cover the period before too. */
  compare: boolean
  /** At most MAX_CARDS, ranked. */
  cards: Friction[]
  /** The whole catalogue, in its order, then the visits that never touched the page. */
  frictions: Friction[]
  path: PathStep[]
  /** The index of the step the biggest loss leads into; null when nothing is lost. */
  lossAt: number | null
  /** Visits per UTC day of the period, oldest first. */
  perDay: { day: string; count: number }[]
  /** Presses on things that do nothing, by target, in presses. */
  deadTargets: { key: string; count: number }[]
  /** Visits that came by a tagged link (#530), by source and campaign, most first; "none" for a
   *  tag the link did not carry. Empty when no visit had one. */
  campaigns: CampaignCount[]
}

export interface CampaignCount {
  source: string
  campaign: string
  visits: number
  /** Of them, the visits that pressed the pill, and that played. */
  pressed: number
  played: number
}

/** The visits of a period by the tags of the link they came by. */
export function campaignsOf(visits: readonly VisitFacts[]): CampaignCount[] {
  const groups = new Map<string, CampaignCount>()
  for (const v of visits) {
    if (!v.source && !v.campaign) continue
    const source = v.source ?? "none"
    const campaign = v.campaign ?? "none"
    const key = `${source}\u0000${campaign}`
    const g = groups.get(key) ?? { source, campaign, visits: 0, pressed: 0, played: 0 }
    g.visits++
    if (v.presses > 0) g.pressed++
    if (v.moved) g.played++
    groups.set(key, g)
  }
  return [...groups.values()].sort(
    (a, b) =>
      b.visits - a.visits ||
      a.source.localeCompare(b.source) ||
      a.campaign.localeCompare(b.campaign)
  )
}

export interface FindingsOptions {
  days: number
  now: number
  device: DeviceFilter
  /** False when the rows do not reach the period before (the store's window is shorter). */
  compare?: boolean
}

/** The device filter of a request: `?device=phone|desktop`; anything else is all. */
export function deviceFilter(url: URL): DeviceFilter {
  const raw = url.searchParams.get("device")
  return raw === "phone" || raw === "desktop" ? raw : "all"
}

function tallyOf(values: string[]): { key: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
}

function targetsOf(visits: VisitFacts[]): { key: string; count: number }[] {
  return tallyOf(visits.flatMap((v) => v.deadTargets))
}

const str = (value: unknown, fallback = "other"): string =>
  typeof value === "string" && value !== "" ? value : fallback

/** The facts of one visit's rows. */
export function factsOf(rows: readonly StoredUsageRow[]): VisitFacts {
  const sorted = [...rows].sort((a, b) => a.atMs - b.atMs || a.id - b.id)
  const visitRow = sorted.find((r) => r.type === "visit")
  const has = (type: string) => sorted.some((r) => r.type === type)
  const presses = sorted.filter((r) => r.type === "pill_press")
  const choices = sorted.filter((r) => r.type === "pill_choice")
  const firstChoice = choices[0]?.atMs ?? Infinity

  let folds = 0
  let chosenSincePress = false
  for (const r of sorted) {
    if (r.type === "pill_press") chosenSincePress = false
    else if (r.type === "pill_choice") chosenSincePress = true
    else if (r.type === "pill_merge" && r.payload.via === "idle" && !chosenSincePress) folds++
  }

  // Games by their number. The later end of a game is the true one (the contract, `game_end`).
  const games = new Map<number, VisitFacts["games"][number] & { start: boolean }>()
  const game = (n: unknown) => {
    const key = typeof n === "number" ? n : 0
    let g = games.get(key)
    if (!g) {
      g = { start: false, from: "other", loadMs: 0, launched: false, outcome: "none", saved: false }
      games.set(key, g)
    }
    return g
  }
  for (const r of sorted) {
    if (r.type === "game_start") {
      const g = game(r.payload.game)
      g.start = true
      g.from = str(r.payload.from)
      g.loadMs = typeof r.payload.loadMs === "number" ? r.payload.loadMs : 0
    } else if (r.type === "game_launch") game(r.payload.game).launched = true
    else if (r.type === "game_end") game(r.payload.game).outcome = str(r.payload.outcome, "none")
    else if (
      r.type === "game_save" &&
      (r.payload.result === "saved" || r.payload.result === "local")
    ) {
      game(r.payload.game).saved = true
    }
  }

  const source = visitRow?.payload.source
  const campaign = visitRow?.payload.campaign
  return {
    device: deviceOf(visitRow),
    ...(typeof source === "string" ? { source } : {}),
    ...(typeof campaign === "string" ? { campaign } : {}),
    reduced: visitRow?.payload.motion === "reduced",
    acted: has("first_input"),
    hintShown: has("pill_hint"),
    presses: presses.length,
    pressesBeforeChoice: presses.filter((r) => r.atMs < firstChoice).length,
    pair: has("pill_split") || choices.length > 0,
    folds,
    choseFun: choices.some((r) => r.payload.choice === "fun"),
    chose: choices.length > 0,
    deadTargets: sorted.filter((r) => r.type === "dead_click").map((r) => str(r.payload.target)),
    moved: has("game_move"),
    games: [...games.values()]
      .filter((g) => g.start)
      .map(({ from, loadMs, launched, outcome, saved }) => ({
        from,
        loadMs,
        launched,
        outcome,
        saved,
      })),
  }
}

/** The trend of a friction from its two periods. */
export function trendOf(now: Count, before: Count | null): TrendWord {
  if (!before || now.y < TREND_MIN_BASE || before.y < TREND_MIN_BASE) return "too early to say"
  const moved = ((now.x / now.y - before.x / before.y) * 100).toFixed(6)
  const points = Number(moved)
  if (Math.abs(points) < TREND_MARGIN) return "the same"
  return points > 0 ? "worse" : "better"
}

const countOf = (f: Catalogued, visits: VisitFacts[]): Count & { hits: VisitFacts[] } => {
  const base = visits.filter(f.base)
  const hits = base.filter(f.hit)
  return { x: hits.length, y: base.length, hits }
}

/** The findings of one stage's rows over a period, against the period before it. */
export function findUsage(
  rows: readonly StoredUsageRow[],
  options: FindingsOptions
): UsageFindings {
  const { days, now, device } = options
  const compare = options.compare ?? true
  const start = now - days * DAY_MS
  const earliest = now - 2 * days * DAY_MS

  const byVisit = new Map<string, { first: number; rows: StoredUsageRow[] }>()
  for (const row of rows) {
    const at = timeOf(row.receivedAt)
    if (!(at >= earliest && at <= now)) continue
    let v = byVisit.get(row.visit)
    if (!v) byVisit.set(row.visit, (v = { first: at, rows: [] }))
    if (at < v.first) v.first = at
    v.rows.push(row)
  }
  const thisPeriod: { first: number; facts: VisitFacts }[] = []
  const before: VisitFacts[] = []
  for (const v of byVisit.values()) {
    const facts = factsOf(v.rows)
    if (device !== "all" && facts.device !== device) continue
    if (v.first >= start) thisPeriod.push({ first: v.first, facts })
    else if (compare) before.push(facts)
  }
  const visits = thisPeriod.map((v) => v.facts)
  const acted = visits.filter((v) => v.acted).length
  const tooFew = acted < TOO_FEW

  const measure = (f: Catalogued): Friction => {
    const n = countOf(f, visits)
    const b = compare ? countOf(f, before) : null
    const byDevice: Record<Device, number> = { phone: 0, desktop: 0, other: 0 }
    for (const v of n.hits) byDevice[v.device]++
    const counts = { x: n.x, y: n.y, byDevice }
    const earlier = b ? { x: b.x, y: b.y } : null
    return {
      id: f.id,
      label: f.label,
      sketch: f.sketch,
      spot: f.spot,
      card: !f.noCard,
      sentence: f.say({ x: n.x, y: n.y, hits: n.hits, device }),
      now: counts,
      before: earlier,
      trend: trendOf(counts, earlier),
      ...(f.id === "dead-taps" ? { targets: targetsOf(n.hits) } : {}),
    }
  }
  const measured = CATALOGUE.map(measure)
  const frictions = [...measured, measure(UNTOUCHED)]

  const ranked = measured
    .filter((f) => f.card && f.now.x >= MIN_AFFECTED)
    .sort(
      (a, b) =>
        b.now.x - a.now.x ||
        (share(b.now.x, b.now.y) ?? 0) - (share(a.now.x, a.now.y) ?? 0) ||
        CATALOGUE.findIndex((c) => c.id === a.id) - CATALOGUE.findIndex((c) => c.id === b.id)
    )
  const cards: Friction[] = []
  if (!tooFew) {
    for (const f of ranked) {
      if (cards.length >= MAX_CARDS) break
      if (cards.some((c) => c.spot === f.spot)) continue
      cards.push(f)
    }
  }

  const path: PathStep[] = [
    { id: "arrived", label: "arrived", count: visits.length },
    { id: "pressed", label: "pressed the pill", count: visits.filter((v) => v.presses > 0).length },
    { id: "chose", label: "chose", count: visits.filter((v) => v.chose).length },
    { id: "played", label: "played", count: visits.filter((v) => v.moved).length },
    {
      id: "finished",
      label: "finished",
      count: visits.filter((v) => v.games.some((g) => g.outcome === "won")).length,
    },
  ]
  let lossAt: number | null = null
  let most = 0
  for (let i = 1; i < path.length; i++) {
    const lost = path[i - 1]!.count - path[i]!.count
    if (lost > most) {
      most = lost
      lossAt = i
    }
  }

  // Every day of the period; with a long period, from the first visit's day.
  const firstVisit = thisPeriod.length ? Math.min(...thisPeriod.map((v) => v.first)) : now
  const from = days > 31 ? Math.max(start, firstVisit) : start
  const perDay = new Map<string, number>()
  for (let t = Date.parse(dayOf(from)); t <= now; t += DAY_MS) perDay.set(dayOf(t), 0)
  for (const v of thisPeriod) {
    const day = dayOf(v.first)
    if (perDay.has(day)) perDay.set(day, perDay.get(day)! + 1)
  }

  return {
    days,
    end: new Date(now).toISOString(),
    device,
    visits: visits.length,
    acted,
    tooFew,
    compare,
    cards,
    frictions,
    path,
    lossAt,
    perDay: [...perDay].map(([day, count]) => ({ day, count })),
    deadTargets: targetsOf(visits),
    campaigns: campaignsOf(visits),
  }
}

const DEVICE_WORDS: Record<DeviceFilter, string> = {
  all: "all devices",
  phone: "phones only (a coarse pointer and a width under 760 px)",
  desktop: "desktops only (a fine pointer)",
}

const pct = (x: number, y: number): string => {
  const s = share(x, y)
  return s === null ? "no base" : `${s}%`
}

/**
 * The text copied for an AI: a starter prompt and the aggregated reading. Aggregates only: no
 * rows, no visit ids, no per-visit sequences.
 */
export function usageBrief(findings: UsageFindings, stage = "production"): string {
  const f = findings
  const span = `the ${f.days} days to ${f.end.slice(0, 16).replace("T", " ")} UTC`
  const loss =
    f.lossAt === null
      ? "- no step loses visits."
      : `- the most visits are lost between "${f.path[f.lossAt - 1]!.label}" and "${f.path[f.lossAt]!.label}".`
  return [
    'You are helping Jan, a front-end developer and UI designer, read the usage of his personal site. Its cover has one control, "the pill"; pressing it splits it into a pair of buttons: "fun" starts a small brick-breaking game, "cv" opens the CV. The pair closes by itself after a while if nothing is chosen. A hint animates the pill for people who do not press it. With reduced motion the cover shows the two buttons from the start.',
    "The lens is friction: where people hesitate, get stuck or try things that do nothing, so he can improve the design system and the layouts.",
    "A visit is one page load. Visits are anonymous and never joined: one person may be several visits, and returning people cannot be told apart. The numbers may be small; say so where it matters.",
    "Please give: the three most useful observations for a designer, each tied to a screen and a number below, and one question worth investigating next.",
    "",
    `READING: stage ${stage}, ${span}. Device filter: ${DEVICE_WORDS[f.device]}. ${f.visits} visits; ${f.acted} of them did anything (a visit with no input may be a machine).`,
    f.compare
      ? `The period before is the ${f.days} days before that.`
      : "There is no period before to compare with.",
    f.tooFew ? `Too few visits did anything to rank frictions (under ${TOO_FEW}).` : "",
    "",
    "PATH (visits that reached each step, this period):",
    ...f.path.map(
      (p, i) =>
        `- ${p.label}: ${p.count}${i ? ` (${pct(p.count, f.path[i - 1]!.count)} of the step before)` : ""}`
    ),
    loss,
    "",
    "FRICTIONS (visits affected of the visits it is counted among; this period, then the period before; the trend word):",
    ...f.frictions.map(
      (x) =>
        `- ${x.label}: ${x.now.x} of ${x.now.y}; before: ${x.before ? `${x.before.x} of ${x.before.y}` : "none"}; ${x.trend}`
    ),
    `- presses on things that do nothing, by where (presses, not visits): ${
      f.deadTargets.length ? f.deadTargets.map((t) => `${t.key} ${t.count}`).join(", ") : "none"
    }`,
    `Rules: a trend needs ${TREND_MIN_BASE} visits in both periods; a change under ${TREND_MARGIN} points is "the same".`,
    "",
    "VISITS PER UTC DAY (this period):",
    ...f.perDay.map((d) => `- ${d.day}: ${d.count}`),
    ...(f.campaigns.length
      ? [
          "",
          'VISITS BY TAGGED LINK (source, campaign; "none" when the link carried no such tag; this period):',
          ...f.campaigns.map(
            (c) =>
              `- ${c.source}, ${c.campaign}: ${c.visits} visits; ${c.pressed} pressed the pill; ${c.played} played`
          ),
        ]
      : []),
  ]
    .filter((line, i, all) => !(line === "" && all[i - 1] === ""))
    .join("\n")
}
