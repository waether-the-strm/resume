// The reading of the usage rows (#415, ADR 0022): what the Usage room of /_/ shows, as plain
// data. Pure: the rows of one stage and a period in, counts out. No DOM, no D1.
//
// A visit is one load of a page (its id is random and kept nowhere). Rows are grouped by visit
// here only to count each visit once per step; no visit's id, and nothing that joins two visits,
// leaves this file. A game is a visit's `game` number: it joins one game's events, within a visit.
//
// The five questions of ADR 0022: the funnel, the hint, the animations played, device and
// control, friction. Plus visits per day and by country. Counts only; a share is computed only
// against a count shown beside it.

import type { StoredUsageRow } from "./usage.ts"

/** The steps of the funnel, in order. Each counts a visit once. */
export const FUNNEL_STEPS = [
  // Any row of the visit: normally its `visit` event, sent first.
  { id: "arrived", label: "arrived", definition: "any row of the visit" },
  // The tracker's `first_input`: the first pointer, touch, key, wheel or scroll. The base.
  {
    id: "acted",
    label: "did anything",
    definition: "a first_input: pointer, touch, key, wheel or scroll",
  },
  // A `pill_press`: a press on the whole pill.
  { id: "pressed", label: "pressed the pill", definition: "a pill_press" },
  // A `pill_split`: the pair landed, by any way.
  { id: "split", label: "saw the pair", definition: "a pill_split" },
  // A `pill_choice`, fun or cv.
  { id: "chose", label: "chose", definition: "a pill_choice, fun or cv" },
  // A `game_start`: the game on screen, from the pair, the address or Again.
  { id: "started", label: "the game started", definition: "a game_start" },
  // A `game_launch`: the ball launched for the first time in a game.
  { id: "launched", label: "launched", definition: "a game_launch" },
  // A `game_move`: the paddle moved for the first time in a game.
  { id: "moved", label: "moved", definition: "a game_move" },
  // A `game_end` won or left. `hidden` is the page going away under the game, not an end.
  { id: "finished", label: "finished", definition: "a game_end won or left (not hidden)" },
  // A `game_save` saved on the shared board or on this browser's.
  { id: "saved", label: "saved", definition: "a game_save saved or local" },
] as const

export type StepId = (typeof FUNNEL_STEPS)[number]["id"]
/** The step the shares below it are of: visits with no `first_input` may be machines. */
export const BASE_STEP: StepId = "acted"

export type Device = "phone" | "desktop" | "other"
export const DEVICES: readonly Device[] = ["phone", "desktop", "other"]
/** How a visit's device is read from its `visit` row; said on the page too. */
export const DEVICE_RULE =
  "Phone: a coarse pointer and a width under 760 px. Desktop: a fine pointer. Other: the rest (a wider touch screen, no pointer, no visit row)."
const NARROW = new Set(["0", "360", "480"])

export const CONTROLS = ["mouse", "touch", "pen", "keys"] as const
export const HINT_MOMENTS = ["none", "twitch", "pssst", "hold"] as const

/** A list of counts by a word, largest first (ties by the word). */
export type Tally = { key: string; count: number }[]

export interface UsageReading {
  /** The period: its length in days, and its last instant (ISO). */
  days: number
  end: string
  /** Visits in the period, and how many of them were on each page. */
  visits: number
  pages: Tally
  funnel: { id: StepId; label: string; definition: string; count: number }[]
  /** Of the visits that chose. */
  choices: { fun: number; cv: number }
  /** Games (not visits) whose end was won or left. */
  gamesFinished: number
  hint: {
    /** Visits grouped by how far the hint had got at their first press (`seen`). */
    byMoment: {
      moment: (typeof HINT_MOMENTS)[number]
      pressed: number
      split: number
      chose: number
    }[]
    /** Visits that were shown each moment of the hint. */
    shown: Tally
  }
  animations: { split: Tally; strain: Tally; merge: Tally }
  device: {
    visits: Record<Device, number>
    funnel: { id: StepId; label: string; counts: Record<Device, number> }[]
    /** Games by the control named in their launch, move and end. */
    control: {
      control: (typeof CONTROLS)[number]
      launched: number
      moved: number
      finished: number
    }[]
    /** `game_control`: times a player took up another control, by the control taken up. */
    switches: Tally
  }
  friction: {
    gamesStarted: number
    neverLaunched: number
    neverMoved: number
    /** `game_exit` with `after: play`, by `via`. */
    leftEarly: Tally
    deadClicks: Tally
    /** `error` by kind and the browser family of its visit. */
    errors: { kind: string; browser: string; count: number }[]
    /** Visits with at least one `error` row. */
    errorVisits: number
    /** `game_start` drawn without the stones (`render: css`), by `why`. */
    cssFallback: Tally
    /** `game_end` by `fps`. */
    frameRate: Tally
  }
  /** Visits per day (UTC), every day of the period, oldest first. */
  perDay: { day: string; count: number }[]
  /** Visits by country, two letters; "unknown" when the visit row had none. */
  countries: Tally
}

export interface ReadingPeriod {
  days: number
  /** The period's end; rows received after it are not read. */
  now: number
}

export const DAY_MS = 86_400_000

/** A stored time ("2026-12-21 10:00:00", UTC) in milliseconds. */
export const timeOf = (receivedAt: string): number =>
  Date.parse(
    /[zZ]|[+-]\d\d:?\d\d$/.test(receivedAt) ? receivedAt : `${receivedAt.replace(" ", "T")}Z`
  )

/** The UTC day of an instant, "2026-12-21". */
export const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

function tally(values: Iterable<string>, order?: readonly string[]): Tally {
  const counts = new Map<string, number>()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  const out = [...counts].map(([key, count]) => ({ key, count }))
  if (order) {
    const at = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length)
    return out.sort((a, b) => at(a.key) - at(b.key) || a.key.localeCompare(b.key))
  }
  return out.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
}

const word = (value: unknown, fallback = "unknown"): string =>
  typeof value === "string" && value !== "" ? value : fallback

interface Visit {
  page: string
  first: number
  rows: StoredUsageRow[]
  types: Set<string>
}

/** The device of a visit, from its `visit` row (see DEVICE_RULE). */
export function deviceOf(visitRow: StoredUsageRow | undefined): Device {
  if (!visitRow) return "other"
  const { pointer, width } = visitRow.payload
  if (pointer === "coarse" && typeof width === "string" && NARROW.has(width)) return "phone"
  if (pointer === "fine") return "desktop"
  return "other"
}

/** The rows of the visits on one device (by their `visit` row); "all": every row. */
export function rowsOfDevice(
  rows: readonly StoredUsageRow[],
  device: Device | "all"
): readonly StoredUsageRow[] {
  if (device === "all") return rows
  const keep = new Set(
    rows.filter((r) => r.type === "visit" && deviceOf(r) === device).map((r) => r.visit)
  )
  return rows.filter((r) => keep.has(r.visit))
}

function stepsOf(v: Visit): Set<StepId> {
  const steps = new Set<StepId>(["arrived"])
  if (v.types.has("first_input")) steps.add("acted")
  if (v.types.has("pill_press")) steps.add("pressed")
  if (v.types.has("pill_split")) steps.add("split")
  if (v.types.has("pill_choice")) steps.add("chose")
  if (v.types.has("game_start")) steps.add("started")
  if (v.types.has("game_launch")) steps.add("launched")
  if (v.types.has("game_move")) steps.add("moved")
  if (v.rows.some((r) => r.type === "game_end" && r.payload.outcome !== "hidden")) {
    steps.add("finished")
  }
  if (
    v.rows.some(
      (r) =>
        r.type === "game_save" && (r.payload.result === "saved" || r.payload.result === "local")
    )
  ) {
    steps.add("saved")
  }
  return steps
}

/** The reading of one stage's rows over a period. Rows outside the period are left out. */
export function readUsage(rows: readonly StoredUsageRow[], period: ReadingPeriod): UsageReading {
  const start = period.now - period.days * DAY_MS
  const visits = new Map<string, Visit>()
  for (const row of rows) {
    const at = timeOf(row.receivedAt)
    if (!(at >= start && at <= period.now)) continue
    let v = visits.get(row.visit)
    if (!v) {
      v = { page: row.page, first: at, rows: [], types: new Set() }
      visits.set(row.visit, v)
    }
    if (at < v.first) v.first = at
    v.rows.push(row)
    v.types.add(row.type)
  }
  for (const v of visits.values()) v.rows.sort((a, b) => a.atMs - b.atMs)
  const all = [...visits.values()]
  const steps = all.map(stepsOf)
  const devices = all.map((v) => deviceOf(v.rows.find((r) => r.type === "visit")))
  const rowsOf = (type: string) => all.flatMap((v) => v.rows.filter((r) => r.type === type))

  const funnel = FUNNEL_STEPS.map((s) => ({
    id: s.id,
    label: s.label,
    definition: s.definition,
    count: steps.filter((set) => set.has(s.id)).length,
  }))

  const choiceRows = all.map((v) => v.rows.filter((r) => r.type === "pill_choice"))
  const choices = {
    fun: choiceRows.filter((rs) => rs.some((r) => r.payload.choice === "fun")).length,
    cv: choiceRows.filter((rs) => rs.some((r) => r.payload.choice === "cv")).length,
  }

  // Games: a visit's events that carry the same `game` number.
  interface Game {
    started: boolean
    launch?: string
    move?: string
    end?: { outcome: string; control?: string }
  }
  const games: Game[] = []
  for (const v of all) {
    const byNumber = new Map<number, Game>()
    const game = (n: unknown): Game => {
      const key = typeof n === "number" ? n : 0
      let g = byNumber.get(key)
      if (!g) byNumber.set(key, (g = { started: false }))
      return g
    }
    for (const r of v.rows) {
      if (r.type === "game_start") game(r.payload.game).started = true
      else if (r.type === "game_launch") game(r.payload.game).launch ??= word(r.payload.control)
      else if (r.type === "game_move") game(r.payload.game).move ??= word(r.payload.control)
      else if (r.type === "game_end") {
        // A later end of the same game is the true one (the contract, `game_end`).
        const control = typeof r.payload.control === "string" ? r.payload.control : undefined
        game(r.payload.game).end = {
          outcome: word(r.payload.outcome),
          ...(control ? { control } : {}),
        }
      }
    }
    games.push(...byNumber.values())
  }
  const finishedGames = games.filter((g) => g.end && g.end.outcome !== "hidden")

  // The hint: each visit by its first press.
  const byMoment = HINT_MOMENTS.map((moment) => ({ moment, pressed: 0, split: 0, chose: 0 }))
  all.forEach((v, i) => {
    const press = v.rows.find((r) => r.type === "pill_press")
    if (!press) return
    const group = byMoment.find((g) => g.moment === press.payload.seen)
    if (!group) return
    group.pressed++
    if (steps[i]!.has("split")) group.split++
    if (steps[i]!.has("chose")) group.chose++
  })
  const shown = tally(
    all.flatMap((v) => [
      ...new Set(v.rows.filter((r) => r.type === "pill_hint").map((r) => word(r.payload.moment))),
    ]),
    HINT_MOMENTS
  )

  const visitCounts = { phone: 0, desktop: 0, other: 0 } as Record<Device, number>
  for (const d of devices) visitCounts[d]++
  const deviceFunnel = FUNNEL_STEPS.map((s) => {
    const counts = { phone: 0, desktop: 0, other: 0 } as Record<Device, number>
    steps.forEach((set, i) => {
      if (set.has(s.id)) counts[devices[i]!]++
    })
    return { id: s.id, label: s.label, counts }
  })
  const control = CONTROLS.map((c) => ({
    control: c,
    launched: games.filter((g) => g.launch === c).length,
    moved: games.filter((g) => g.move === c).length,
    finished: finishedGames.filter((g) => g.end?.control === c).length,
  }))

  // Errors by kind and the browser family of their visit.
  const errorCounts = new Map<string, { kind: string; browser: string; count: number }>()
  for (const v of all) {
    const browser = word(v.rows.find((r) => r.type === "visit")?.payload.browser)
    for (const r of v.rows) {
      if (r.type !== "error") continue
      const kind = word(r.payload.kind)
      const key = `${kind}\u0000${browser}`
      const entry = errorCounts.get(key) ?? { kind, browser, count: 0 }
      entry.count++
      errorCounts.set(key, entry)
    }
  }

  // Every day of the period; with a long period ("all"), from the first visit's day.
  const firstVisit = all.length ? Math.min(...all.map((v) => v.first)) : period.now
  const from = period.days > 31 ? Math.max(start, firstVisit) : start
  const perDayCounts = new Map<string, number>()
  for (let t = Date.parse(dayOf(from)); t <= period.now; t += DAY_MS) perDayCounts.set(dayOf(t), 0)
  for (const v of all) {
    const day = dayOf(v.first)
    if (perDayCounts.has(day)) perDayCounts.set(day, perDayCounts.get(day)! + 1)
  }

  return {
    days: period.days,
    end: new Date(period.now).toISOString(),
    visits: all.length,
    pages: tally(all.map((v) => v.page)),
    funnel,
    choices,
    gamesFinished: finishedGames.length,
    hint: { byMoment, shown },
    animations: {
      split: tally(rowsOf("pill_split").map((r) => word(r.payload.via))),
      strain: tally(rowsOf("pill_strain").map((r) => word(r.payload.end))),
      merge: tally(rowsOf("pill_merge").map((r) => word(r.payload.via))),
    },
    device: {
      visits: visitCounts,
      funnel: deviceFunnel,
      control,
      switches: tally(
        rowsOf("game_control").map((r) => word(r.payload.to)),
        CONTROLS
      ),
    },
    friction: {
      gamesStarted: games.filter((g) => g.started).length,
      neverLaunched: games.filter((g) => g.started && !g.launch).length,
      neverMoved: games.filter((g) => g.started && !g.move).length,
      leftEarly: tally(
        rowsOf("game_exit")
          .filter((r) => r.payload.after === "play")
          .map((r) => word(r.payload.via))
      ),
      deadClicks: tally(rowsOf("dead_click").map((r) => word(r.payload.target))),
      errorVisits: all.filter((v) => v.types.has("error")).length,
      errors: [...errorCounts.values()].sort(
        (a, b) =>
          b.count - a.count || a.kind.localeCompare(b.kind) || a.browser.localeCompare(b.browser)
      ),
      cssFallback: tally(
        rowsOf("game_start")
          .filter((r) => r.payload.render === "css")
          .map((r) => word(r.payload.why))
      ),
      frameRate: tally(
        rowsOf("game_end").map((r) => word(r.payload.fps)),
        ["under30", "30to50", "over50"]
      ),
    },
    perDay: [...perDayCounts].map(([day, count]) => ({ day, count })),
    countries: tally(all.map((v) => word(v.rows.find((r) => r.type === "visit")?.payload.country))),
  }
}

/** A share as a whole percent, or null when the base is zero. */
export const share = (count: number, base: number): number | null =>
  base > 0 ? Math.round((count / base) * 100) : null
