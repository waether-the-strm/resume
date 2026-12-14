// The rules the review reads a note by. Pure functions over plain values: the flags, the
// per-variant summary, the persona filter and the balanced rotation of the link generator.
// No copy lives here; a project names the flags and variants in its own words.

import type { FeedbackConfig } from "./config.ts"
import type { ScoresV2 } from "./schema-v2.ts"

/** The three scales a decision is read from. Their ids in a project's config. */
export const DECISION_SCALES = ["clarity", "level", "conviction"] as const

/** An average is shown only from this many notes in a cell; below it the counts speak. */
export const MIN_FOR_AVERAGE = 5

/** The numbers the flags are cut at. Read by the rules below and by their tests. */
export const FLAG_RULES = {
  /** Understands but not convinced: clarity at least this, conviction at most `convictionMax`. */
  clarityMin: 4,
  convictionMax: 3,
  /** Feels junior: level at most this. */
  levelMax: 2,
  /** Quick scan: the furthest point is under this many percent... */
  depthUnder: 50,
  /** ...or the note came in under this many seconds. */
  secondsUnder: 20,
} as const

export type FlagId = "not-convinced" | "feels-junior" | "quick-scan"

export const flagIds: readonly FlagId[] = ["not-convinced", "feels-junior", "quick-scan"]

export interface FlagInput {
  scores: ScoresV2
  /** Seconds from the start of the session to the note; null when the start is not known. */
  secondsToNote: number | null
  /** Furthest scroll depth in percent; null when no scroll was recorded. */
  maxDepth: number | null
}

/**
 * The flags a note raises, in a fixed order. An unknown time or depth raises nothing: a
 * missing measurement is not evidence of a quick look.
 */
export function flagsFor(input: FlagInput): FlagId[] {
  const { scores, secondsToNote, maxDepth } = input
  const flags: FlagId[] = []
  if (scores.clarity >= FLAG_RULES.clarityMin && scores.conviction <= FLAG_RULES.convictionMax) {
    flags.push("not-convinced")
  }
  if (scores.level <= FLAG_RULES.levelMax) flags.push("feels-junior")
  const shallow = maxDepth !== null && maxDepth < FLAG_RULES.depthUnder
  const quick = secondsToNote !== null && secondsToNote < FLAG_RULES.secondsUnder
  if (shallow || quick) flags.push("quick-scan")
  return flags
}

/** Notes of one persona; `null` is everyone. */
export function filterByPersona<T extends { persona: string }>(
  notes: readonly T[],
  persona: string | null
): T[] {
  return persona === null ? [...notes] : notes.filter((note) => note.persona === persona)
}

export interface ScaleDistribution {
  scale: string
  min: number
  max: number
  /** counts[i] is how many notes gave the value min + i. */
  counts: number[]
  n: number
  /** One decimal; null while n is under MIN_FOR_AVERAGE. */
  average: number | null
}

export interface VariantSummary {
  variant: string
  /** Testers who rated this variant. */
  testers: number
  /** Notes that name this variant as the favourite, whichever variant their author rated. */
  favoriteVotes: number
  /** The reasons given for it, most often first (ties by id), at most `topReasons`. */
  reasons: { id: string; count: number }[]
  scales: ScaleDistribution[]
}

export interface SummaryInput {
  variantRated: string
  favorite: string
  favoriteReasons: readonly string[]
  scores: ScoresV2
}

export function summariseVariants(
  notes: readonly SummaryInput[],
  config: Pick<FeedbackConfig, "variants" | "scales">,
  topReasons = 3
): VariantSummary[] {
  return config.variants.ids.map((variant) => {
    const rated = notes.filter((note) => note.variantRated === variant)
    const voted = notes.filter((note) => note.favorite === variant)
    const tally = new Map<string, number>()
    for (const note of voted) {
      for (const id of note.favoriteReasons) tally.set(id, (tally.get(id) ?? 0) + 1)
    }
    const reasons = [...tally]
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
      .slice(0, topReasons)
    return {
      variant,
      testers: rated.length,
      favoriteVotes: voted.length,
      reasons,
      scales: DECISION_SCALES.map((scale) => distribution(scale, rated, config)),
    }
  })
}

function distribution(
  scale: (typeof DECISION_SCALES)[number],
  rated: readonly SummaryInput[],
  config: Pick<FeedbackConfig, "scales">
): ScaleDistribution {
  const known = config.scales.find((s) => s.id === scale)
  const min = known?.min ?? 1
  const max = known?.max ?? 5
  const counts = Array.from({ length: max - min + 1 }, () => 0)
  let sum = 0
  for (const note of rated) {
    const value = note.scores[scale]
    const slot = value - min
    if (slot >= 0 && slot < counts.length) counts[slot] = (counts[slot] ?? 0) + 1
    sum += value
  }
  const n = rated.length
  const average = n >= MIN_FOR_AVERAGE ? Math.round((sum / n) * 10) / 10 : null
  return { scale, min, max, counts, n, average }
}

/**
 * The variant the next tester should get: the one with the fewest, the first in `order`
 * when several tie. `counts` may miss a variant (it counts as none).
 *
 * The page's script carries a copy of this function's source (`Function.toString`), so it
 * must stay free of imports, types the bundler keeps, and anything outside its own body.
 */
export function nextVariant(counts: Record<string, number>, order: readonly string[]): string {
  let best = order[0] ?? ""
  let fewest = Infinity
  for (const id of order) {
    const count = counts[id] ?? 0
    if (count < fewest) {
      fewest = count
      best = id
    }
  }
  return best
}
