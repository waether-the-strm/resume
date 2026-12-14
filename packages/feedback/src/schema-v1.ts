// Schema v1: the events the first testing layer sends. They carry no `schemaVersion`;
// the absence is what marks a row as v1. Variant ids and milestones are the project's,
// read from the config, so the types here are plain strings.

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

export const eventNames = [
  "session_start",
  "modal_dismissed",
  "variant_switched",
  "scroll_milestone",
  "skip_to_card_clicked",
  "cta_clicked",
  "feedback_unlocked",
  "feedback_submitted",
] as const

export type EventName = (typeof eventNames)[number]

export interface SessionStart {
  type: "session_start"
  sessionId: string
  testerName: string
  feedbackLang: FeedbackLang
  copy: string
  pageLang: string
  viewport: Viewport
  theme: ThemeName
  reducedMotion: boolean
}

export interface ModalDismissed {
  type: "modal_dismissed"
  sessionId: string
  openMs: number
}

export interface VariantSwitched {
  type: "variant_switched"
  sessionId: string
  from: string
  to: string
}

export interface ScrollMilestone {
  type: "scroll_milestone"
  sessionId: string
  milestone: string
  depth: number
}

export interface ClickEvent {
  type: "skip_to_card_clicked" | "cta_clicked"
  sessionId: string
}

/** The end of one full pass. `elapsedMs` is the time since the testing session started. */
export interface FeedbackUnlocked {
  type: "feedback_unlocked"
  sessionId: string
  elapsedMs: number
}

export interface FeedbackScores {
  visuals: number
  clarity: number
  tone: number
}

export interface FeedbackSubmitted {
  type: "feedback_submitted"
  sessionId: string
  testerName: string
  feedbackLang: FeedbackLang
  copy: string
  pageLang: string
  viewport: Viewport
  theme: ThemeName
  reducedMotion: boolean
  scores: FeedbackScores
  favorite: string
  comment: string
  signature: string
}

export type TelemetryEventV1 =
  | SessionStart
  | ModalDismissed
  | VariantSwitched
  | ScrollMilestone
  | ClickEvent
  | FeedbackUnlocked
  | FeedbackSubmitted

export const MAX_BODY = 8_000
const MAX_COMMENT = 2_000
const MAX_OPEN_MS = 86_400_000
/** A testing session can sit open; a month is the longest elapsed time we store. */
const MAX_ELAPSED_MS = 30 * MAX_OPEN_MS

type Variants = Pick<FeedbackConfig, "variants" | "milestones">

export function parseV1(input: Record<string, unknown>, config: Variants): TelemetryEventV1 | null {
  const type = input.type
  if (type === "session_start") return sessionStart(input, config)
  if (type === "modal_dismissed") return modalDismissed(input)
  if (type === "variant_switched") return variantSwitched(input, config)
  if (type === "scroll_milestone") return scrollMilestone(input, config)
  if (type === "skip_to_card_clicked" || type === "cta_clicked") return clickEvent(input, type)
  if (type === "feedback_unlocked") return feedbackUnlocked(input)
  if (type === "feedback_submitted") return feedback(input, config)
  return null
}

function sessionStart(input: Record<string, unknown>, config: Variants): SessionStart | null {
  const context = readContext(input, config)
  if (!context) return null
  return { type: "session_start", ...context }
}

function modalDismissed(input: Record<string, unknown>): ModalDismissed | null {
  const sessionId = readId(input.sessionId)
  const openMs = readInt(input.openMs, 0, MAX_OPEN_MS)
  if (!sessionId || openMs === null) return null
  return { type: "modal_dismissed", sessionId, openMs }
}

function variantSwitched(input: Record<string, unknown>, config: Variants): VariantSwitched | null {
  const sessionId = readId(input.sessionId)
  const from = readOneOf(input.from, config.variants.ids)
  const to = readOneOf(input.to, config.variants.ids)
  if (!sessionId || from === null || to === null) return null
  return { type: "variant_switched", sessionId, from, to }
}

function scrollMilestone(input: Record<string, unknown>, config: Variants): ScrollMilestone | null {
  const sessionId = readId(input.sessionId)
  const depth = readInt(input.depth, 0, 100)
  const milestone = readOneOf(input.milestone, config.milestones)
  if (!sessionId || depth === null || milestone === null) return null
  return { type: "scroll_milestone", sessionId, milestone, depth }
}

function clickEvent(input: Record<string, unknown>, type: ClickEvent["type"]): ClickEvent | null {
  const sessionId = readId(input.sessionId)
  if (!sessionId) return null
  return { type, sessionId }
}

function feedbackUnlocked(input: Record<string, unknown>): FeedbackUnlocked | null {
  const sessionId = readId(input.sessionId)
  const elapsedMs = readInt(input.elapsedMs, 0, MAX_ELAPSED_MS)
  if (!sessionId || elapsedMs === null) return null
  return { type: "feedback_unlocked", sessionId, elapsedMs }
}

function feedback(input: Record<string, unknown>, config: Variants): FeedbackSubmitted | null {
  const context = readContext(input, config)
  const scores = readScores(input.scores)
  const favorite = readOneOf(input.favorite, config.variants.favorites)
  const comment = readText(input.comment, MAX_COMMENT)
  const signature = typeof input.signature === "string" ? cleanName(input.signature) : null
  if (!context || !scores || favorite === null || comment === null || signature === null)
    return null
  return { type: "feedback_submitted", ...context, scores, favorite, comment, signature }
}

interface Context {
  sessionId: string
  testerName: string
  feedbackLang: FeedbackLang
  copy: string
  pageLang: string
  viewport: Viewport
  theme: ThemeName
  reducedMotion: boolean
}

function readContext(input: Record<string, unknown>, config: Variants): Context | null {
  const sessionId = readId(input.sessionId)
  const testerName = typeof input.testerName === "string" ? cleanName(input.testerName) : null
  const feedbackLang = readLang(input.feedbackLang)
  const copy = readOneOf(input.copy, config.variants.ids)
  const pageLang = readPageLang(input.pageLang)
  const viewport = readViewport(input.viewport)
  const theme = readTheme(input.theme)
  if (
    !sessionId ||
    testerName === null ||
    !feedbackLang ||
    copy === null ||
    !pageLang ||
    !viewport ||
    !theme ||
    typeof input.reducedMotion !== "boolean"
  ) {
    return null
  }
  return {
    sessionId,
    testerName,
    feedbackLang,
    copy,
    pageLang,
    viewport,
    theme,
    reducedMotion: input.reducedMotion,
  }
}

function readScores(value: unknown): FeedbackScores | null {
  if (!isRecord(value)) return null
  const visuals = readInt(value.visuals, 1, 5)
  const clarity = readInt(value.clarity, 1, 5)
  const tone = readInt(value.tone, 1, 5)
  if (visuals === null || clarity === null || tone === null) return null
  return { visuals, clarity, tone }
}
