// Schema v2: decision signals. Every v2 object carries `schemaVersion: 2`. Two events are
// new here: `feedback_submitted` (one rated variant, a persona, three scores, a favourite
// with reasons) and `followup_answered`. Nothing sends them yet (F1 to F3); the Worker
// already accepts them, and only the ids the project's config lists.

import type { FeedbackConfig, FeedbackLang } from "./config.ts"
import {
  isRecord,
  readId,
  readInt,
  readLang,
  readOneOf,
  readPageLang,
  readText,
  readTheme,
  readViewport,
  type ThemeName,
  type Viewport,
} from "./read.ts"
import { cleanName } from "./text.ts"

export const SCHEMA_V2 = 2 as const

export interface ScoresV2 {
  clarity: number
  level: number
  conviction: number
}

export interface FeedbackSubmittedV2 {
  schemaVersion: 2
  type: "feedback_submitted"
  sessionId: string
  /** One id per submission; a follow-up answer points back to it. */
  submissionId: string
  testerName: string
  feedbackLang: FeedbackLang
  pageLang: string
  viewport: Viewport
  theme: ThemeName
  reducedMotion: boolean
  /** The variant this tester rated; assigned in their link. */
  variantRated: string
  persona: string
  scores: ScoresV2
  favorite: string
  favoriteReasons: string[]
  friction: string
  signature: string
}

export interface FollowupAnswered {
  schemaVersion: 2
  type: "followup_answered"
  sessionId: string
  submissionId: string
  questionId: string
  chips: string[]
  text: string
}

export type TelemetryEventV2 = FeedbackSubmittedV2 | FollowupAnswered

export const v2EventNames = ["feedback_submitted", "followup_answered"] as const

const MAX_TEXT = 2_000
const MAX_CHIPS = 8

export function parseV2(
  input: Record<string, unknown>,
  config: FeedbackConfig
): TelemetryEventV2 | null {
  if (input.type === "feedback_submitted") return submitted(input, config)
  if (input.type === "followup_answered") return followup(input, config)
  return null
}

function submitted(
  input: Record<string, unknown>,
  config: FeedbackConfig
): FeedbackSubmittedV2 | null {
  const sessionId = readId(input.sessionId)
  const submissionId = readId(input.submissionId)
  const testerName = typeof input.testerName === "string" ? cleanName(input.testerName) : null
  const feedbackLang = readLang(input.feedbackLang)
  const pageLang = readPageLang(input.pageLang)
  const viewport = readViewport(input.viewport)
  const theme = readTheme(input.theme)
  const variantRated = readOneOf(input.variantRated, config.variants.ids)
  const persona = readOneOf(
    input.persona,
    config.personas.map((p) => p.id)
  )
  const scores = readScores(input.scores, config)
  const favorite = readOneOf(input.favorite, config.variants.favorites)
  const favoriteReasons = readChips(
    input.favoriteReasons,
    config.favoriteReasons.map((r) => r.id)
  )
  const friction = readText(input.friction, MAX_TEXT)
  const signature = typeof input.signature === "string" ? cleanName(input.signature) : null
  if (
    !sessionId ||
    !submissionId ||
    testerName === null ||
    !feedbackLang ||
    !pageLang ||
    !viewport ||
    !theme ||
    typeof input.reducedMotion !== "boolean" ||
    variantRated === null ||
    persona === null ||
    !scores ||
    favorite === null ||
    !favoriteReasons ||
    friction === null ||
    signature === null
  ) {
    return null
  }
  return {
    schemaVersion: SCHEMA_V2,
    type: "feedback_submitted",
    sessionId,
    submissionId,
    testerName,
    feedbackLang,
    pageLang,
    viewport,
    theme,
    reducedMotion: input.reducedMotion,
    variantRated,
    persona,
    scores,
    favorite,
    favoriteReasons,
    friction,
    signature,
  }
}

function followup(input: Record<string, unknown>, config: FeedbackConfig): FollowupAnswered | null {
  const sessionId = readId(input.sessionId)
  const submissionId = readId(input.submissionId)
  const question = config.followups.find((q) => q.id === input.questionId)
  if (!sessionId || !submissionId || !question) return null
  const chips = readChips(
    input.chips,
    question.chips.map((c) => c.id)
  )
  const text = readText(input.text, MAX_TEXT)
  if (!chips || text === null) return null
  return {
    schemaVersion: SCHEMA_V2,
    type: "followup_answered",
    sessionId,
    submissionId,
    questionId: question.id,
    chips,
    text,
  }
}

function readScores(value: unknown, config: FeedbackConfig): ScoresV2 | null {
  if (!isRecord(value)) return null
  const range = (id: string): [number, number] => {
    const scale = config.scales.find((s) => s.id === id)
    return scale ? [scale.min, scale.max] : [1, 5]
  }
  const clarity = readInt(value.clarity, ...range("clarity"))
  const level = readInt(value.level, ...range("level"))
  const conviction = readInt(value.conviction, ...range("conviction"))
  if (clarity === null || level === null || conviction === null) return null
  return { clarity, level, conviction }
}

/** A list of distinct ids from `allowed`, at most MAX_CHIPS long. */
function readChips(value: unknown, allowed: readonly string[]): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_CHIPS) return null
  const out: string[] = []
  for (const item of value) {
    const id = readOneOf(item, allowed)
    if (id === null || out.includes(id)) return null
    out.push(id)
  }
  return out
}
