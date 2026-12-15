// One mail to Jan after a stored feedback note (#175). The response never waits for it:
// the Worker passes the promise to `waitUntil`. A failed send is logged and swallowed.
//
// The key is the Worker secret RESEND_API_KEY. Set it with `wrangler secret put
// RESEND_API_KEY`. A preview does not inherit it:
// `wrangler preview secret put RESEND_API_KEY --name <preview>`.
// The value never lives in the repo. Without it, the note is stored and no mail is sent.
// Zoho still holds the domain's MX, so this cannot be Cloudflare `send_email` (#172).

import type { TelemetryEventV1, TelemetryEventV2 } from "@strm/feedback"
import { feedbackConfig } from "../testing/config.ts"
import { PHONE_MAX_WIDTH } from "./feedback-data.ts"
import { personaLine, reasonName, variantName } from "./feedback-labels.ts"
import { noteHtml } from "./feedback-mail-html.ts"

type StoredEvent = TelemetryEventV1 | TelemetryEventV2

interface MailDb {
  prepare(sql: string): {
    bind(...values: unknown[]): { run(): Promise<unknown> }
  }
}

/** Recommended cap from the feedback-review plan: one mail per session, and this many a day. */
export const DAILY_MAIL_CAP = 50

const RESEND_URL = "https://api.resend.com/emails"

/**
 * Claims the session and a slot in today's cap in one write. `changes` is 0 when this
 * session was already mailed or the day is full. Counted in D1, so it holds across isolates.
 * `sent_at` is SQLite `datetime('now')`, so the day starts at midnight UTC.
 */
export const CLAIM_MAIL = `INSERT INTO feedback_mail (session_id)
SELECT ?
WHERE (SELECT COUNT(*) FROM feedback_mail WHERE sent_at >= datetime('now', 'start of day')) < ?
  AND NOT EXISTS (SELECT 1 FROM feedback_mail WHERE session_id = ?)`

export interface MailEnv {
  /** Secret. Never written to the repo. */
  RESEND_API_KEY?: string
  /** Public var: the only address a note is sent to. */
  ADMIN_EMAIL?: string
  /** Public var: the sender Resend must have verified. */
  FEEDBACK_FROM?: string
}

export type MailPost = (url: string, init: RequestInit) => Promise<Response>

interface NoteView {
  sessionId: string
  testerName: string
  favorite: string
  scores: { label: string; value: number }[]
  favoriteReasons: string[]
  comment: string
  feedbackLang: string
  pageLang: string
  /** Set only for a v2 note. Names the note on the review page. */
  submissionId?: string
  /** Set only for a v2 note. */
  variantRated?: string
  /** Set only for a v2 note. English label when the config has one, otherwise the id. */
  persona?: string
  viewport: { w: number; h: number }
  theme: string
}

/**
 * The promise that sends the mail, or null when this event is not a note or mail is
 * not configured. The caller hands it to `waitUntil` and does not await it.
 */
export function enqueueFeedbackMail(
  event: StoredEvent,
  request: Request,
  env: MailEnv,
  db: MailDb,
  options: { log: (line: string) => void; post?: MailPost }
): Promise<void> | null {
  const note = noteView(event)
  if (!note) return null
  const from = sender(env.FEEDBACK_FROM)
  const to = recipient(env.ADMIN_EMAIL)
  const apiKey = env.RESEND_API_KEY?.trim() ?? ""
  if (!apiKey || !from || !to) {
    options.log(JSON.stringify({ mail: "skipped", reason: "unconfigured" }))
    return null
  }
  const post = options.post ?? defaultPost
  return deliver(note, request, db, { from, to, apiKey }, post, options.log)
}

/** Subject Jan wrote. An empty name drops `od` rather than inventing a Polish word for it. */
export function noteSubject(note: NoteView): string {
  const variant = variantName(note.favorite)
  const who = note.testerName ? `od ${note.testerName} ` : ""
  return `[strm.dev feedback] Nowa opinia ${who}(wariant: ${variant})`
}

function deviceName(note: NoteView): string {
  return note.viewport.w > 0 && note.viewport.w <= PHONE_MAX_WIDTH ? "Phone" : "Desktop"
}

export function noteBody(note: NoteView, reviewUrl: string): string {
  const device = deviceName(note)
  const comment = note.comment.length > 0 ? note.comment : "No comment."
  return [
    ...note.scores.map((score) => `${score.label}: ${score.value}`),
    `Favourite: ${variantName(note.favorite)}`,
    ...(note.favoriteReasons.length > 0
      ? [`Reasons: ${note.favoriteReasons.map((id) => reasonName(feedbackConfig, id)).join(", ")}`]
      : []),
    "",
    comment,
    "",
    `Feedback language: ${note.feedbackLang}`,
    `Page language: ${note.pageLang}`,
    ...(note.variantRated !== undefined
      ? [`Variant rated: ${variantName(note.variantRated)}`]
      : []),
    ...(note.persona !== undefined ? [`Persona: ${note.persona}`] : []),
    `Device: ${device}`,
    `Theme: ${note.theme}`,
    "",
    reviewUrl,
  ].join("\n")
}

/**
 * Where the mail sends Jan. A v2 note links to the note itself: `?note=<id>` for the server and
 * `#note-<id>` for the browser. The query is what survives a login redirect (Access drops a
 * fragment), and the server can use it to show a note a persona filter would hide. A v1 note has
 * no id and links to the review.
 */
export function reviewLink(request: Request, submissionId?: string): string {
  const url = new URL("/_feedback-review", request.url)
  if (submissionId === undefined) return url.href
  url.searchParams.set("note", submissionId)
  url.hash = `note-${submissionId}`
  return url.href
}

/** The HTML part: the same facts as `noteBody`, set in the site's look. */
export function noteMarkup(note: NoteView, reviewUrl: string): string {
  const v2 = note.submissionId !== undefined
  return noteHtml(
    {
      testerName: note.testerName,
      persona: note.persona,
      variantRated: note.variantRated !== undefined ? variantName(note.variantRated) : undefined,
      scores: note.scores,
      favorite: variantName(note.favorite),
      reasons: note.favoriteReasons.map((id) => reasonName(feedbackConfig, id)),
      comment: note.comment,
      device: deviceName(note),
      theme: note.theme,
      feedbackLang: note.feedbackLang,
      pageLang: note.pageLang,
    },
    reviewUrl,
    v2 ? "Open the note" : "Open the review"
  )
}

function noteView(event: StoredEvent): NoteView | null {
  if (event.type !== "feedback_submitted") return null
  if ("schemaVersion" in event) {
    return {
      sessionId: event.sessionId,
      testerName: event.testerName,
      favorite: event.favorite,
      scores: [
        { label: "Clarity", value: event.scores.clarity },
        { label: "Level", value: event.scores.level },
        { label: "Conviction", value: event.scores.conviction },
      ],
      favoriteReasons: event.favoriteReasons,
      comment: event.friction,
      submissionId: event.submissionId,
      variantRated: event.variantRated,
      persona: personaLine(feedbackConfig, event.persona, event.personaNote),
      feedbackLang: event.feedbackLang,
      pageLang: event.pageLang,
      viewport: event.viewport,
      theme: event.theme,
    }
  }
  return {
    sessionId: event.sessionId,
    testerName: event.testerName,
    favorite: event.favorite,
    scores: [
      { label: "Visuals", value: event.scores.visuals },
      { label: "Clarity", value: event.scores.clarity },
      { label: "Tone", value: event.scores.tone },
    ],
    favoriteReasons: [],
    comment: event.comment,
    feedbackLang: event.feedbackLang,
    pageLang: event.pageLang,
    viewport: event.viewport,
    theme: event.theme,
  }
}

async function deliver(
  note: NoteView,
  request: Request,
  db: MailDb,
  mail: { from: string; to: string; apiKey: string },
  post: MailPost,
  log: (line: string) => void
): Promise<void> {
  try {
    const claimed = await claim(db, note.sessionId)
    if (!claimed) {
      log(JSON.stringify({ mail: "skipped", reason: "cap", sessionId: note.sessionId }))
      return
    }
    const reviewUrl = reviewLink(request, note.submissionId)
    const response = await post(RESEND_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${mail.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: mail.from,
        to: [mail.to],
        subject: noteSubject(note),
        text: noteBody(note, reviewUrl),
        html: noteMarkup(note, reviewUrl),
      }),
    })
    await response.body?.cancel()
    if (!response.ok) throw new Error("send_failed")
  } catch {
    log(JSON.stringify({ mail: "failed", sessionId: note.sessionId }))
  }
}

async function claim(db: MailDb, sessionId: string): Promise<boolean> {
  try {
    const result = (await db
      .prepare(CLAIM_MAIL)
      .bind(sessionId, DAILY_MAIL_CAP, sessionId)
      .run()) as { meta?: { changes?: number } }
    return (result.meta?.changes ?? 0) > 0
  } catch (error) {
    const message = error instanceof Error ? error.message : ""
    if (message.includes("UNIQUE")) return false
    throw error
  }
}

function sender(value: string | undefined): string | null {
  if (!value) return null
  const from = value.trim()
  if (from.length === 0 || from.length > 200 || /[\r\n]/.test(from) || !from.includes("@")) {
    return null
  }
  return from
}

/** One address. A comma would be a second recipient, which this mail never has. */
function recipient(value: string | undefined): string | null {
  if (!value) return null
  const to = value.trim()
  if (!/^[^\s@,]+@[^\s@,]+$/.test(to)) return null
  return to
}

const defaultPost: MailPost = (url, init) => fetch(url, init)
