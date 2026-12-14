// Events the testing layer posts. Builders stay pure so the Worker schema can
// accept them in a unit test. Sending uses fetch with keepalive, and sendBeacon
// when fetch cannot be called.

import {
  createHttpSink,
  postAndWait,
  type ClickEvent,
  type FeedbackLang,
  type FeedbackSubmitted,
  type FeedbackUnlocked,
  type ModalDismissed,
  type ScrollMilestone,
  type SessionStart,
  type ThemeName,
  type VariantSwitched,
  type Viewport,
} from "@strm/feedback"
import type { CopyId, Milestone } from "../../testing/config.ts"

export interface PageContext {
  sessionId: string
  testerName: string
  feedbackLang: FeedbackLang
  copy: CopyId
  pageLang: string
  viewport: Viewport
  theme: ThemeName
  reducedMotion: boolean
}

export function sessionStart(context: PageContext): SessionStart {
  return { type: "session_start", ...context }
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

export function feedbackSubmitted(
  context: PageContext,
  scores: FeedbackSubmitted["scores"],
  favorite: FeedbackSubmitted["favorite"],
  comment: string,
  signature: string
): FeedbackSubmitted {
  return { type: "feedback_submitted", ...context, scores, favorite, comment, signature }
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
