// Events the testing layer posts. Builders stay pure so the Worker schema can
// accept them in a unit test. Sending uses fetch with keepalive, and sendBeacon
// when fetch cannot be called.

import {
  createHttpSink,
  postAndWait,
  type ClickEvent,
  type EnvironmentWithdrawn,
  type FeedbackLang,
  type FeedbackSubmittedV2,
  type FeedbackUnlocked,
  type ModalDismissed,
  type ScrollMilestone,
  type SessionStartV2,
  type ThemeName,
  type VariantSwitched,
  type Viewport,
} from "@strm/feedback"
import type { CopyId, FavoriteId, Milestone, PersonaId, ReasonId } from "../../testing/config.ts"

export interface PageContext {
  sessionId: string
  testerName: string
  feedbackLang: FeedbackLang
  /** The variant the tester rates (assigned in the link), not the one on screen. */
  copy: CopyId
  pageLang: string
  viewport: Viewport
  theme: ThemeName
  reducedMotion: boolean
  /** The key of the invitation in the tester's link. Absent without one. */
  inviteKey?: string
}

/** The v2 start of a session. `persona` is "" when the tester did not tap one. */
export function sessionStart(
  context: PageContext,
  persona: PersonaId | "",
  personaNote = ""
): SessionStartV2 {
  const { copy, ...rest } = context
  return {
    schemaVersion: 2,
    type: "session_start",
    ...rest,
    variantRated: copy,
    persona,
    personaNote: persona === "other" ? personaNote : "",
    inviteKey: context.inviteKey ?? "",
  }
}

/** The tester turned the device and the place off after the session started (#330). */
export function environmentWithdrawn(sessionId: string): EnvironmentWithdrawn {
  return { schemaVersion: 2, type: "environment_withdrawn", sessionId }
}

export function modalDismissed(sessionId: string, openMs: number): ModalDismissed {
  return { type: "modal_dismissed", sessionId, openMs: Math.max(0, Math.round(openMs)) }
}

export function variantSwitched(sessionId: string, from: CopyId, to: CopyId): VariantSwitched {
  return { type: "variant_switched", sessionId, from, to }
}

export function scrollMilestone(
  sessionId: string,
  milestone: Milestone,
  depth: number
): ScrollMilestone {
  return {
    type: "scroll_milestone",
    sessionId,
    milestone,
    depth: Math.max(0, Math.min(100, Math.round(depth))),
  }
}

export function clickEvent(sessionId: string, type: ClickEvent["type"]): ClickEvent {
  return { type, sessionId }
}

export function feedbackUnlocked(sessionId: string, elapsedMs: number): FeedbackUnlocked {
  return { type: "feedback_unlocked", sessionId, elapsedMs: Math.max(0, Math.round(elapsedMs)) }
}

export interface Answers {
  scores: FeedbackSubmittedV2["scores"]
  favorite: FavoriteId
  favoriteReasons: ReasonId[]
  friction: string
  signature: string
}

/** The v2 note. One `submissionId` per send; a follow-up answer points back to it. */
export function feedbackSubmitted(
  context: PageContext,
  persona: PersonaId | "",
  submissionId: string,
  answers: Answers,
  personaNote = ""
): FeedbackSubmittedV2 {
  const { copy, ...rest } = context
  return {
    schemaVersion: 2,
    type: "feedback_submitted",
    ...rest,
    submissionId,
    variantRated: copy,
    persona,
    personaNote: persona === "other" ? personaNote : "",
    inviteKey: context.inviteKey ?? "",
    ...answers,
  }
}

export const telemetryPath = "/api/telemetry"

const sink = createHttpSink(telemetryPath)

/** Posts one event. Does not wait, except when the caller needs the response. */
export function postTelemetry(payload: Parameters<typeof sink.send>[0]): void {
  void sink.send(payload)
}

export function postTelemetryAwait(payload: Parameters<typeof postAndWait>[1]): Promise<Response> {
  return postAndWait(telemetryPath, payload)
}
