// Sample visits for the design of the reading and for tests (#414). Deterministic: a seeded
// generator, no Math.random. About 200 visits over 14 days, covering every event of the contract
// with a plausible drop-off, and a few more in the last week for the Usage room's frictions.
// Nothing serves this in production.

import {
  BATCH_MAX,
  type UsageBatch,
  type UsageEvent,
  type UsagePage,
  type UsageType,
  type UsageValue,
} from "../lib/usage.ts"
import type { Stage } from "./board.ts"
import type { StoredUsageRow } from "./usage.ts"

const VISITS = 200
const DAYS = 14
const SEED = 0x414_2026
/** A fixed end so two runs of the fixture agree. */
const END = Date.parse("2026-12-19T12:00:00Z")

export interface SampleVisit {
  receivedAt: string
  batches: UsageBatch[]
}

/** Mulberry32: a small seeded generator. */
function rng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = <T>(random: () => number, items: readonly T[]): T =>
  items[Math.floor(random() * items.length)] as T

const chance = (random: () => number, p: number): boolean => random() < p

const between = (random: () => number, min: number, max: number): number =>
  min + Math.floor(random() * (max - min + 1))

const wholeSeconds = (ms: number): number => Math.round(ms / 1000) * 1000

const visitId = (index: number): string => `samplevisit${String(index).padStart(8, "0")}`

const stamp = (ms: number): string => new Date(ms).toISOString().slice(0, 19).replace("T", " ")

function event(type: UsageType, at: number, fields: Record<string, UsageValue> = {}): UsageEvent {
  return { t: type, at, f: fields }
}

/** Splits a visit into batches. Does not parse: the test does, and fails if a field is dropped. */
function batchesOf(visit: string, page: UsagePage, events: UsageEvent[]): UsageBatch[] {
  const batches: UsageBatch[] = []
  for (let i = 0; i < events.length; i += BATCH_MAX) {
    batches.push({ v: 1, visit, page, events: events.slice(i, i + BATCH_MAX) })
  }
  return batches
}

type Kind =
  | "bounce"
  | "touch-leave"
  | "press-early"
  | "hint-merge"
  | "strain-back"
  | "choose-cv"
  | "game-phone"
  | "game-desktop-mouse"
  | "game-desktop-keys"
  | "game-css"
  | "game-lost"
  | "error"
  | "dead"
  | "play-page"

const KINDS: { kind: Kind; count: number }[] = [
  { kind: "bounce", count: 48 },
  { kind: "touch-leave", count: 28 },
  { kind: "press-early", count: 16 },
  { kind: "hint-merge", count: 18 },
  { kind: "strain-back", count: 10 },
  { kind: "choose-cv", count: 16 },
  { kind: "game-phone", count: 14 },
  { kind: "game-desktop-mouse", count: 14 },
  { kind: "game-desktop-keys", count: 10 },
  { kind: "game-css", count: 8 },
  { kind: "game-lost", count: 4 },
  { kind: "error", count: 6 },
  { kind: "dead", count: 4 },
  { kind: "play-page", count: 4 },
]

function visitFields(random: () => number, phone: boolean): Record<string, UsageValue> {
  return {
    width: phone ? pick(random, ["360", "480"] as const) : pick(random, ["1024", "1440"] as const),
    tall: phone,
    pointer: phone ? "coarse" : "fine",
    hover: !phone,
    touch: phone || chance(random, 0.2),
    theme: chance(random, 0.4) ? "dark" : "light",
    themeSet: chance(random, 0.3),
    motion: chance(random, 0.1) ? "reduced" : "full",
    sound: chance(random, 0.7),
    lang: "en",
    ref: pick(random, ["direct", "search", "social", "internal", "other"] as const),
  }
}

function playGame(
  events: UsageEvent[],
  random: () => number,
  startAt: number,
  spec: {
    game: number
    from: "pair" | "query" | "again"
    control: "mouse" | "touch" | "keys"
    render: "gems" | "css"
    why: "chosen" | "no-webgl2" | "software" | "off" | "lost"
    outcome: "won" | "left" | "hidden"
    /** `removed`: saved, taken off again, and saved again (#466). */
    save?: "saved" | "local" | "refused" | "failed" | "skipped" | "removed"
  }
): number {
  const { game, from, control, render, why, outcome } = spec
  let at = startAt
  events.push(
    event("game_start", at, {
      game,
      from,
      loadMs: between(random, 200, 1800),
      render,
      why,
      bricks: 24,
    })
  )
  if (outcome !== "left" || chance(random, 0.6)) {
    at += between(random, 400, 4000)
    events.push(event("game_launch", at, { game, control, waitMs: at - startAt }))
    at += between(random, 200, 1500)
    events.push(event("game_move", at, { game, control, waitMs: at - startAt }))
  }
  if (control !== "keys" && chance(random, 0.4)) {
    at += between(random, 500, 2000)
    events.push(event("game_control", at, { game, to: "keys", n: 1 }))
  }
  const lost = outcome === "won" ? between(random, 0, 2) : between(random, 1, 4)
  for (let n = 1; n <= lost; n++) {
    at += between(random, 800, 4000)
    events.push(event("game_ball_lost", at, { game, n, atMs: at - startAt, freed: n * 3 }))
  }
  // Left mid-play: the player walks out; there is no end card and no save.
  if (outcome === "left" && chance(random, 0.45)) {
    at += between(random, 400, 2000)
    events.push(
      event("game_exit", at, {
        game,
        via: pick(random, ["back", "cv", "escape", "menu"] as const),
        after: "play",
      })
    )
    return at
  }
  at += between(random, 1000, 8000)
  events.push(
    event("game_end", at, {
      game,
      outcome,
      // Whole seconds, as the game says them (ADR 0022, amended 20 Dec).
      playMs: wholeSeconds(at - startAt),
      scoreMs: wholeSeconds(Math.max(0, at - startAt - lost * 500)),
      lost,
      freed: lost * 3,
      bricks: 24,
      control,
      switches: control === "keys" ? 0 : 1,
      menus: chance(random, 0.2) ? 1 : 0,
      combo: outcome === "won" ? between(random, 2, 8) : between(random, 0, 3),
      fps: pick(random, ["under30", "30to50", "over50"] as const),
      render,
    })
  )
  // Hidden: the page went away under the game. No exit; a later visit may end it for real.
  if (outcome === "hidden") return at
  at += 200
  const result =
    spec.save ?? (outcome === "won" ? pick(random, ["saved", "local"] as const) : "skipped")
  if (result === "removed") {
    // A save and a removal each say theirs: saved, removed, then saved again under a letter.
    const place = between(random, 1, 10)
    for (const [step, initial] of [
      ["saved", false],
      ["removed", false],
      ["saved", true],
    ] as const) {
      events.push(
        event("game_save", at, { game, result: step, place: step === "saved" ? place : 0, initial })
      )
      at += 1500
    }
  } else {
    events.push(
      event("game_save", at, {
        game,
        result,
        place: result === "saved" ? between(random, 1, 10) : 0,
        initial: chance(random, 0.25),
      })
    )
  }
  at += 400
  events.push(
    event("game_exit", at, {
      game,
      via: pick(random, ["back", "cv", "escape", "menu"] as const),
      after: "end",
    })
  )
  return at
}

function eventsOf(kind: Kind, random: () => number): { page: UsagePage; events: UsageEvent[] } {
  const phone =
    kind === "game-phone" ||
    (kind !== "game-desktop-mouse" && kind !== "game-desktop-keys" && chance(random, 0.45))
  const events: UsageEvent[] = [event("visit", 4, visitFields(random, phone))]
  let at = 4

  if (kind === "bounce") {
    at += between(random, 800, 6000)
    events.push(event("leave", at, { activeMs: at, acted: false }))
    return { page: "cover", events }
  }

  at += between(random, 200, 1800)
  events.push(
    event("first_input", at, {
      kind: phone ? "touch" : pick(random, ["pointer", "wheel", "key"] as const),
    })
  )

  if (kind === "touch-leave") {
    at += between(random, 1000, 8000)
    events.push(event("leave", at, { activeMs: at, acted: true }))
    return { page: "cover", events }
  }

  if (kind === "error") {
    at += 300
    events.push(
      event("error", at, {
        kind: pick(random, ["error", "rejection", "game-load"] as const),
        message: "sample script failed",
        source: "cover.js",
        line: between(random, 1, 80),
      })
    )
    at += 2000
    events.push(event("leave", at, { activeMs: at, acted: true }))
    return { page: "cover", events }
  }

  if (kind === "dead") {
    at += 500
    events.push(
      event("dead_click", at, {
        target: pick(random, ["title", "line", "when", "days", "sky"] as const),
        pointer: phone ? "touch" : "mouse",
      })
    )
    at += 400
    events.push(event("menu", at, { where: "blob", action: "open" }))
    at += 300
    events.push(event("setting", at, { name: "theme", value: "dark", where: "blob" }))
    at += 200
    events.push(event("menu", at, { where: "blob", action: "close" }))
    at += 1500
    events.push(event("leave", at, { activeMs: at, acted: true }))
    return { page: "cover", events }
  }

  if (kind === "play-page") {
    at += 2000
    events.push(event("leave", at, { activeMs: at, acted: true }))
    return { page: "play", events }
  }

  if (kind === "press-early") {
    at += between(random, 400, 2000)
    events.push(
      event("pill_press", at, {
        pointer: phone ? "touch" : "mouse",
        hint: "none",
        seen: "none",
        n: 1,
      })
    )
    at += 800
    events.push(event("pill_split", at, { via: "press", layout: phone ? "column" : "row", n: 1 }))
    at += between(random, 1500, 4000)
    events.push(
      event("pill_merge", at, {
        via: pick(random, ["idle", "press", "key", "escape"] as const),
        openMs: between(random, 800, 3500),
      })
    )
    at += 1000
    events.push(event("leave", at, { activeMs: at, acted: true }))
    return { page: "cover", events }
  }

  // Hint moments, then a press after the hint.
  at += 6000
  events.push(event("pill_hint", at, { moment: "twitch", round: 1 }))
  at += 1200
  events.push(event("pill_hint", at, { moment: "pssst", round: 1 }))
  if (kind !== "hint-merge") {
    at += 1200
    events.push(event("pill_hint", at, { moment: "hold", round: 1 }))
  }

  if (kind === "strain-back") {
    at += 400
    events.push(
      event("pill_press", at, {
        pointer: phone ? "touch" : "mouse",
        hint: "hold",
        seen: "hold",
        n: 1,
      })
    )
    at += 200
    events.push(
      event("pill_strain", at, {
        heldMs: between(random, 180, 900),
        end: "back",
        pointer: phone ? "touch" : "mouse",
      })
    )
    at += 2000
    events.push(event("leave", at, { activeMs: at, acted: true }))
    return { page: "cover", events }
  }

  at += 400
  events.push(
    event("pill_press", at, {
      pointer: phone ? "touch" : "mouse",
      hint: kind === "hint-merge" ? "pssst" : "hold",
      seen: kind === "hint-merge" ? "pssst" : "hold",
      n: 1,
    })
  )

  if (kind === "choose-cv") {
    at += 180
    events.push(
      event("pill_strain", at, { heldMs: 420, end: "tear", pointer: phone ? "touch" : "mouse" })
    )
    at += 200
    events.push(event("pill_split", at, { via: "strain", layout: phone ? "column" : "row", n: 1 }))
    at += 900
    events.push(
      event("pill_choice", at, {
        choice: "cv",
        pointer: phone ? "touch" : "mouse",
        openMs: 900,
        pressMs: 1280,
        n: 1,
      })
    )
    at += 100
    events.push(event("nav", at, { to: "cv", from: "pair" }))
    at += 800
    events.push(event("leave", at, { activeMs: at, acted: true }))
    return { page: "cover", events }
  }

  at += 250
  events.push(event("pill_split", at, { via: "press", layout: phone ? "column" : "row", n: 1 }))

  if (kind === "hint-merge") {
    at += 3500
    events.push(
      event("pill_merge", at, {
        via: pick(random, ["idle", "press", "key", "escape"] as const),
        openMs: between(random, 800, 3500),
      })
    )
    at += 1200
    events.push(event("leave", at, { activeMs: at, acted: true }))
    return { page: "cover", events }
  }

  at += 700
  events.push(
    event("pill_choice", at, {
      choice: "fun",
      pointer: phone ? "touch" : kind === "game-desktop-keys" ? "key" : "mouse",
      openMs: 700,
      pressMs: 950,
      n: 1,
    })
  )

  const control: "mouse" | "touch" | "keys" =
    kind === "game-phone" ? "touch" : kind === "game-desktop-keys" ? "keys" : "mouse"
  const render: "gems" | "css" = kind === "game-css" || kind === "game-lost" ? "css" : "gems"
  const why: "chosen" | "no-webgl2" | "software" | "off" | "lost" =
    kind === "game-css"
      ? pick(random, ["no-webgl2", "software", "off"] as const)
      : kind === "game-lost"
        ? "lost"
        : "chosen"
  const outcome: "won" | "left" | "hidden" =
    kind === "game-desktop-mouse" ? "won" : kind === "game-phone" ? "left" : "hidden"

  if (kind === "game-lost") {
    at += 400
    events.push(
      event("error", at, {
        kind: "webgl-lost",
        message: "context lost",
        source: "play.js",
        line: 12,
      })
    )
  }

  at = playGame(events, random, at + 300, {
    game: 1,
    from: "pair",
    control,
    render,
    why,
    outcome,
    ...(outcome === "won" && forcedSave ? { save: forcedSave } : {}),
  })
  if (outcome === "won") forcedSave = undefined
  if (outcome === "won" && chance(random, 0.35)) {
    at += 800
    at = playGame(events, random, at, {
      game: 2,
      from: "again",
      control,
      render,
      why,
      outcome: chance(random, 0.5) ? "won" : "left",
    })
  }
  at += 600
  events.push(event("leave", at, { activeMs: at, acted: true }))
  return { page: "cover", events }
}

/** The next won game takes this save result, so refused, failed and removed each appear once. */
let forcedSave: "refused" | "failed" | "removed" | undefined

/**
 * The visit's country, as the Worker writes it (ADR 0022, amended): taken by the visit's place in
 * the list, not from the generator, so the other samples stay as they were. Every seventh has
 * none (unknown, or one of Cloudflare's special values).
 */
const COUNTRIES = ["NO", "PL", "NO", "SE", "DE", "US", "GB", "PL", "NO", "DK", "NL", "FR", "ES"]
const countryOf = (index: number): string | undefined =>
  index % 7 === 6 ? undefined : COUNTRIES[index % COUNTRIES.length]

/** About 200 visits over 14 days. Same seed, same visits. */
export function usageFixture(): SampleVisit[] {
  const random = rng(SEED)
  forcedSave = "refused"
  let failedPending = true
  let removedPending = true
  const kinds: Kind[] = []
  for (const { kind, count } of KINDS) {
    for (let i = 0; i < count; i++) kinds.push(kind)
  }
  while (kinds.length < VISITS) kinds.push("bounce")
  const visits: SampleVisit[] = []
  for (let i = 0; i < VISITS; i++) {
    const kind = kinds[i] as Kind
    const age = Math.floor((i / VISITS) * DAYS * 86_400_000) + between(random, 0, 3_600_000)
    const receivedAt = stamp(END - (DAYS * 86_400_000 - age))
    const { page, events } = eventsOf(kind, random)
    const country = countryOf(i)
    if (country && events[0]?.t === "visit") events[0].f.country = country
    if (failedPending && forcedSave === undefined) {
      forcedSave = "failed"
      failedPending = false
    } else if (removedPending && !failedPending && forcedSave === undefined) {
      forcedSave = "removed"
      removedPending = false
    }
    visits.push({ receivedAt, batches: batchesOf(visitId(i + 1), page, events) })
  }
  visits.push(...extraVisits(VISITS))
  tagVisits(visits)
  return visits
}

/**
 * Tagged links (#530): some visits arrived by one, from a generator of their own. Only fields are
 * added to their `visit` event, so no other count of the fixture moves. Channels and a campaign
 * of the registry only; one link with no campaign, as a post shared on its own.
 */
const TAGS: { source: string; medium: string; campaign?: string; share: number }[] = [
  { source: "linkedin", medium: "post", campaign: "premiere-2027-01", share: 0.08 },
  { source: "mail", medium: "cv", campaign: "premiere-2027-01", share: 0.05 },
  { source: "reddit", medium: "post", share: 0.03 },
]

function tagVisits(visits: SampleVisit[]): void {
  const random = rng(SEED + 530)
  for (const visit of visits) {
    const first = visit.batches[0]?.events[0]
    if (first?.t !== "visit") continue
    let roll = random()
    for (const tag of TAGS) {
      if (roll < tag.share) {
        first.f.source = tag.source
        first.f.medium = tag.medium
        if (tag.campaign) first.f.campaign = tag.campaign
        break
      }
      roll -= tag.share
    }
  }
}

type ExtraKind = "hint-ignored" | "pressed-again" | "fun-no-game"

/**
 * Visits added for the Usage room's frictions (#415) that the first two hundred do not have: the
 * hint played and the pill never pressed, the pill pressed again before a choice, and the game
 * chosen with no game coming up (mostly with reduced motion). In the last week, from a generator
 * of their own, so the visits above stay exactly as they were.
 */
const EXTRA: { kind: ExtraKind; phone: boolean; reduced?: boolean }[] = [
  { kind: "hint-ignored", phone: true },
  { kind: "hint-ignored", phone: false },
  { kind: "hint-ignored", phone: true },
  { kind: "hint-ignored", phone: false },
  { kind: "hint-ignored", phone: true },
  { kind: "hint-ignored", phone: false },
  { kind: "pressed-again", phone: true },
  { kind: "pressed-again", phone: false },
  { kind: "pressed-again", phone: true },
  { kind: "pressed-again", phone: false },
  { kind: "pressed-again", phone: true },
  { kind: "fun-no-game", phone: true, reduced: true },
  { kind: "fun-no-game", phone: false, reduced: true },
  { kind: "fun-no-game", phone: true, reduced: true },
  { kind: "fun-no-game", phone: true },
  { kind: "fun-no-game", phone: false },
]

function extraVisits(offset: number): SampleVisit[] {
  const random = rng(SEED + 1)
  return EXTRA.map(({ kind, phone, reduced }, i) => {
    const fields = visitFields(random, phone)
    fields.motion = reduced ? "reduced" : "full"
    const pointer = phone ? "touch" : "mouse"
    const events: UsageEvent[] = [event("visit", 4, fields)]
    let at = 4 + between(random, 200, 1800)
    events.push(event("first_input", at, { kind: phone ? "touch" : "pointer" }))
    if (kind === "hint-ignored") {
      for (const moment of ["twitch", "pssst", "hold"] as const) {
        at += between(random, 1200, 6000)
        events.push(event("pill_hint", at, { moment, round: 1 }))
      }
    } else if (kind === "pressed-again") {
      at += between(random, 400, 2000)
      events.push(event("pill_press", at, { pointer, hint: "none", seen: "none", n: 1 }))
      at += 300
      events.push(event("pill_split", at, { via: "press", layout: phone ? "column" : "row", n: 1 }))
      const open = between(random, 2000, 4000)
      at += open
      events.push(event("pill_merge", at, { via: "idle", openMs: open }))
      at += between(random, 600, 3000)
      events.push(event("pill_press", at, { pointer, hint: "none", seen: "none", n: 2 }))
      at += 300
      events.push(event("pill_split", at, { via: "press", layout: phone ? "column" : "row", n: 2 }))
      at += 900
      events.push(
        event("pill_choice", at, { choice: "cv", pointer, openMs: 900, pressMs: 1200, n: 1 })
      )
      at += 100
      events.push(event("nav", at, { to: "cv", from: "pair" }))
    } else {
      if (!reduced) {
        at += between(random, 400, 2000)
        events.push(event("pill_press", at, { pointer, hint: "none", seen: "none", n: 1 }))
        at += 300
        events.push(
          event("pill_split", at, { via: "press", layout: phone ? "column" : "row", n: 1 })
        )
      }
      at += between(random, 500, 1500)
      events.push(event("pill_choice", at, { choice: "fun", pointer, openMs: 0, pressMs: 0, n: 1 }))
      at += 100
      events.push(event("nav", at, { to: "play", from: "pair" }))
    }
    at += between(random, 1000, 4000)
    events.push(event("leave", at, { activeMs: at, acted: true }))
    const age = 6 * 86_400_000 - Math.floor((i / EXTRA.length) * 6 * 86_400_000)
    const receivedAt = stamp(END - age + between(random, 0, 3_600_000))
    const country = countryOf(offset + i)
    if (country) events[0]!.f.country = country
    return { receivedAt, batches: batchesOf(visitId(offset + i + 1), "cover", events) }
  })
}

/**
 * The sample visits as stored rows of one stage, as the store reads them back: for the Usage
 * room's tests and renders. Ids count from 1; every row of a visit has the visit's time.
 */
export function usageFixtureRows(stage: Stage = "production"): StoredUsageRow[] {
  const rows: StoredUsageRow[] = []
  for (const visit of usageFixture()) {
    for (const batch of visit.batches) {
      for (const e of batch.events) {
        rows.push({
          id: rows.length + 1,
          receivedAt: visit.receivedAt,
          stage,
          visit: batch.visit,
          page: batch.page,
          type: e.t,
          atMs: e.at,
          payload: { ...e.f },
        })
      }
    }
  }
  return rows
}

/** The fixture's last instant: a period that ends here holds every sample visit. */
export const FIXTURE_END = END
