// Schema v2: decision signals. Every v2 object carries `schemaVersion: 2`. Three events are
// new here: `session_start` (the rated variant and the persona, known once the welcome
// closes), `feedback_submitted` (one rated variant, a persona, three scores, a favourite
// with reasons) and `followup_answered`. The Worker accepts them, and only the ids the
// project's config lists. A persona of "" means the tester did not say.

import type { FeedbackConfig, FeedbackLang } from "./config.ts"
import {
  isRecord,
  readId,
  readInt,
  readLang,
  readOneOf,
  readOptionalKey,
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
  /** A short phrase when `persona` is "other". "" otherwise, including older events. */
  personaNote: string
  /** The key of the invitation the tester came in by. "" when there was none, including older events. */
  inviteKey?: string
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

/** The v2 start of a session: v1's context, the variant the link assigned, and the persona. */
export interface SessionStartV2 {
  schemaVersion: 2
  type: "session_start"
  sessionId: string
  testerName: string
  feedbackLang: FeedbackLang
  pageLang: string
  viewport: Viewport
  theme: ThemeName
  reducedMotion: boolean
  /** The variant this tester is asked to rate; fixed for the session. */
  variantRated: string
  /** "" when the tester did not say. */
  persona: string
  /** A short phrase when `persona` is "other". "" otherwise, including older events. */
  personaNote: string
  /** The key of the invitation the tester came in by. "" when there was none, including older events. */
  inviteKey?: string
}

export type TelemetryEventV2 = SessionStartV2 | FeedbackSubmittedV2 | FollowupAnswered

export const v2EventNames = ["session_start", "feedback_submitted", "followup_answered"] as const

const MAX_TEXT = 2_000
const MAX_PERSONA_NOTE = 80
const MAX_CHIPS = 8
/** The shape of an invitation key: upper-case letters and digits. The project's own alphabet is narrower. */
const INVITE_KEY = /^[A-Z0-9]{4,12}$/

export function parseV2(
  input: Record<string, unknown>,
  config: FeedbackConfig
): TelemetryEventV2 | null {
  if (input.type === "session_start") return started(input, config)
  if (input.type === "feedback_submitted") return submitted(input, config)
  if (input.type === "followup_answered") return followup(input, config)
  return null
}

function started(input: Record<string, unknown>, config: FeedbackConfig): SessionStartV2 | null {
  const sessionId = readId(input.sessionId)
  const testerName = typeof input.testerName === "string" ? cleanName(input.testerName) : null
  const feedbackLang = readLang(input.feedbackLang)
  const pageLang = readPageLang(input.pageLang)
  const viewport = readViewport(input.viewport)
  const theme = readTheme(input.theme)
  const variantRated = readOneOf(input.variantRated, config.variants.ids)
  const persona = readPersona(input.persona, config)
  const personaNote = readPersonaNote(input.personaNote)
  if (
    !sessionId ||
    testerName === null ||
    !feedbackLang ||
    !pageLang ||
    !viewport ||
    !theme ||
    typeof input.reducedMotion !== "boolean" ||
    variantRated === null ||
    persona === null ||
    personaNote === null
  ) {
    return null
  }
  return {
    schemaVersion: SCHEMA_V2,
    type: "session_start",
    sessionId,
    testerName,
    feedbackLang,
    pageLang,
    viewport,
    theme,
    reducedMotion: input.reducedMotion,
    variantRated,
    persona,
    personaNote,
    inviteKey: readOptionalKey(input.inviteKey, INVITE_KEY),
  }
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
  const persona = readPersona(input.persona, config)
  const personaNote = readPersonaNote(input.personaNote)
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
    personaNote === null ||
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
    personaNote,
    inviteKey: readOptionalKey(input.inviteKey, INVITE_KEY),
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

/** One of the config's personas, or "" for a tester who did not say. */
function readPersona(value: unknown, config: FeedbackConfig): string | null {
  return readOneOf(value, ["", ...config.personas.map((p) => p.id)])
}

/** Absent on events stored before the field existed. A non-string or an over-long note is refused. */
function readPersonaNote(value: unknown): string | null {
  if (value === undefined) return ""
  return readText(value, MAX_PERSONA_NOTE)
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
