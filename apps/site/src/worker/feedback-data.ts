// Reads the testing events from D1 and turns them into notes with the context of their
// session (#174). Pure of HTTP and HTML: the handler and the page both build on this.

import {
  flagsFor,
  readStored,
  type FeedbackConfig,
  type FeedbackSubmittedV2,
  type FlagId,
  type ScoresV2,
} from "@strm/feedback"
import {
  NO_ENVIRONMENT,
  readSessionEnvironment,
  type SessionEnvironment,
} from "./feedback-environment.ts"
import { feedbackConfig, milestones, type CopyId, type FavoriteId } from "../testing/config.ts"

export interface FeedbackDb {
  prepare(sql: string): {
    all<T = unknown>(): Promise<{ results: T[] }>
    bind(...values: unknown[]): {
      run(): Promise<{ meta?: { changes?: number } }>
    }
  }
}

export interface Row {
  id: number
  received_at: string
  event: string
  session_id: string
  payload: string
}

export interface NoteContext {
  switches: { from: CopyId; to: CopyId }[]
  /** The variants the session showed, in order: the one it opened on, then each switch. */
  variantsSeen: string[]
  secondsToNote: number | null
  furthest: { milestone: string; depth: number } | null
  device: "phone" | "desktop"
  viewport: { w: number; h: number }
  feedbackLang: string
  pageLang: string
  theme: string
  reducedMotion: boolean
  /** Where and on what the session ran, when the tester shared it (#330). */
  environment: SessionEnvironment
}

/** The answer to the one follow-up question, when the tester gave it. */
export interface FollowupAnswer {
  questionId: string
  chips: string[]
  text: string
}

/** A schema v2 note: one rated variant, a persona, three scales, a favourite with reasons. */
export interface Note {
  sessionId: string
  submissionId: string
  receivedAt: string
  testerName: string
  signature: string
  variantRated: string
  persona: string
  /** The short phrase when `persona` is `other`. Empty otherwise. */
  personaNote: string
  /** The invitation the tester came in by. Empty without one, and on older notes. */
  inviteKey: string
  scores: ScoresV2
  favorite: string
  favoriteReasons: string[]
  friction: string
  followup: FollowupAnswer | null
  flags: FlagId[]
  context: NoteContext
}

/** A note from the first testing layer (no schemaVersion). Read-only, shown under Legacy. */
export interface LegacyNote {
  sessionId: string
  receivedAt: string
  testerName: string
  signature: string
  scores: { visuals: number; clarity: number; tone: number }
  favorite: FavoriteId
  comment: string
  copy: CopyId
  device: "phone" | "desktop"
}

export interface SilentSession {
  sessionId: string
  startedAt: string
  furthest: { milestone: string; depth: number } | null
  device: "phone" | "desktop" | null
  testerName: string
  /** The invitation the session came in by, from its start. Empty without one. */
  inviteKey: string
  environment: SessionEnvironment
}

export interface Summary {
  /** v2 notes. */
  notes: number
  sessions: number
  legacy: number
}

export interface FeedbackReport {
  generatedAt: string
  summary: Summary
  notes: Note[]
  legacy: LegacyNote[]
  silent: SilentSession[]
}

export const PHONE_MAX_WIDTH = 760
const SELECT = "SELECT id, received_at, event, session_id, payload FROM events ORDER BY id"
const DELETE = "DELETE FROM events WHERE session_id = ?"

export async function loadReport(
  db: FeedbackDb,
  now: Date = new Date(),
  config: FeedbackConfig = feedbackConfig
): Promise<FeedbackReport> {
  const { results } = await db.prepare(SELECT).all<Row>()
  return buildReport(results, now, config)
}

/**
 * What the rail reads of the notes (#508): each note's time, its key and the invitation it came
 * by, and each session without a note with its start. A structural part of `FeedbackReport`, so
 * a page that has the whole report passes it as it is.
 */
export interface RailNotes {
  notes: readonly { submissionId: string; receivedAt: string; inviteKey: string }[]
  silent: readonly { sessionId: string; startedAt: string }[]
}

/** Only the rows the rail needs: the starts, the notes, and each session's first row that
 *  `buildReport` can read (a JSON object: its time is the session's when it has no start). Not
 *  the scroll, switch and follow-up rows a room's page shows. It returns and parses fewer rows;
 *  D1 still scans the table to find them. */
export const RAIL_SELECT = `SELECT id, received_at, event, session_id, payload FROM events
  WHERE event IN ('session_start', 'feedback_submitted')
  OR id IN (
    SELECT MIN(id) FROM events
    WHERE CASE WHEN json_valid(payload) THEN json_type(payload) = 'object' ELSE 0 END
    GROUP BY session_id
  )
  ORDER BY id`

/**
 * The rail's read of the notes, for a page that does not show them (the Overview, Usage, a room
 * not built yet, the built pages' endpoint): the same notes and sessions as the whole report,
 * read by the same `buildReport`, from fewer rows. Only the times and keys are kept: the rest of
 * a note's context needs the rows left out.
 */
export async function loadRailNotes(
  db: FeedbackDb,
  config: FeedbackConfig = feedbackConfig
): Promise<RailNotes> {
  const { results } = await db.prepare(RAIL_SELECT).all<Row>()
  const report = buildReport(results, new Date(), config)
  return {
    notes: report.notes.map(({ submissionId, receivedAt, inviteKey }) => ({
      submissionId,
      receivedAt,
      inviteKey,
    })),
    silent: report.silent.map(({ sessionId, startedAt }) => ({ sessionId, startedAt })),
  }
}

export async function deleteSession(db: FeedbackDb, sessionId: string): Promise<number> {
  const result = await db.prepare(DELETE).bind(sessionId).run()
  return result.meta?.changes ?? 0
}

export function buildReport(
  rows: Row[],
  now: Date = new Date(),
  config: FeedbackConfig = feedbackConfig
): FeedbackReport {
  const bySession = new Map<string, Parsed[]>()
  for (const row of rows) {
    const payload = parse(row.payload)
    if (!payload) continue
    const list = bySession.get(row.session_id) ?? []
    list.push({ row, payload, at: toDate(row.received_at) })
    bySession.set(row.session_id, list)
  }

  const notes: Note[] = []
  const legacy: LegacyNote[] = []
  const silent: SilentSession[] = []
  for (const [sessionId, events] of bySession) {
    const start = events.find((event) => event.row.event === "session_start")
    const sent = events.filter((event) => event.row.event === "feedback_submitted")
    for (const event of sent) {
      const stored = readStored(event.row.payload, config)
      if (stored?.version === 2 && stored.event.type === "feedback_submitted") {
        notes.push(toNote(sessionId, stored.event, event, start, events, config))
      } else if (stored?.version === 1) {
        legacy.push(toLegacy(sessionId, event))
      }
    }
    if (sent.length === 0) silent.push(toSilent(sessionId, start, events, config))
  }
  notes.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
  legacy.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
  silent.sort((a, b) => b.startedAt.localeCompare(a.startedAt))

  return {
    generatedAt: now.toISOString(),
    summary: { notes: notes.length, sessions: bySession.size, legacy: legacy.length },
    notes,
    legacy,
    silent,
  }
}

interface Parsed {
  row: Row
  payload: Record<string, unknown>
  at: Date
}

function toNote(
  sessionId: string,
  event: FeedbackSubmittedV2,
  sent: Parsed,
  start: Parsed | undefined,
  all: Parsed[],
  config: FeedbackConfig
): Note {
  const viewport =
    event.viewport.w > 0 ? event.viewport : (readViewport(start?.payload.viewport) ?? zero)
  // Only what happened before the note belongs to its context.
  const before = all.filter((other) => other.row.id <= sent.row.id)
  const seen = switches(before)
  const secondsToNote = start
    ? Math.max(0, Math.round((sent.at.getTime() - start.at.getTime()) / 1000))
    : null
  const reached = furthest(before)
  return {
    sessionId,
    submissionId: event.submissionId,
    receivedAt: sent.at.toISOString(),
    testerName: event.testerName,
    signature: event.signature,
    variantRated: event.variantRated,
    persona: event.persona,
    personaNote: event.personaNote,
    inviteKey: event.inviteKey ?? "",
    scores: event.scores,
    favorite: event.favorite,
    favoriteReasons: event.favoriteReasons,
    friction: event.friction,
    followup: followupFor(event.submissionId, all, config),
    flags: flagsFor({
      scores: event.scores,
      secondsToNote,
      maxDepth: reached ? reached.depth : null,
    }),
    context: {
      switches: seen,
      variantsSeen: variantsSeen(start, seen, event.variantRated),
      secondsToNote,
      furthest: reached,
      device: viewport.w > 0 && viewport.w <= PHONE_MAX_WIDTH ? "phone" : "desktop",
      viewport,
      feedbackLang: event.feedbackLang,
      pageLang: event.pageLang,
      theme: event.theme,
      reducedMotion: event.reducedMotion,
      environment: start ? readSessionEnvironment(start.row.payload, config) : NO_ENVIRONMENT,
    },
  }
}

/** The last answer to a submission's follow-up, if any. It arrives after the note. */
function followupFor(
  submissionId: string,
  all: Parsed[],
  config: FeedbackConfig
): FollowupAnswer | null {
  let found: FollowupAnswer | null = null
  for (const event of all) {
    if (event.row.event !== "followup_answered") continue
    const stored = readStored(event.row.payload, config)
    if (stored?.version !== 2 || stored.event.type !== "followup_answered") continue
    if (stored.event.submissionId !== submissionId) continue
    found = {
      questionId: stored.event.questionId,
      chips: stored.event.chips,
      text: stored.event.text,
    }
  }
  return found
}

function variantsSeen(
  start: Parsed | undefined,
  seen: { from: CopyId; to: CopyId }[],
  rated: string
): string[] {
  const out: string[] = []
  const add = (id: string) => {
    if (!out.includes(id)) out.push(id)
  }
  // A v1 start names the variant it showed as `copy`; a v2 start, the one it assigned.
  if (start) add(copy(start.payload.copy ?? start.payload.variantRated))
  for (const step of seen) {
    add(step.from)
    add(step.to)
  }
  add(rated)
  return out
}

function toLegacy(sessionId: string, sent: Parsed): LegacyNote {
  const p = sent.payload
  const scores = record(p.scores)
  const viewport = readViewport(p.viewport) ?? zero
  return {
    sessionId,
    receivedAt: sent.at.toISOString(),
    testerName: text(p.testerName),
    signature: text(p.signature),
    scores: {
      visuals: num(scores.visuals),
      clarity: num(scores.clarity),
      tone: num(scores.tone),
    },
    favorite: favorite(p.favorite),
    comment: text(p.comment),
    copy: copy(p.copy),
    device: viewport.w > 0 && viewport.w <= PHONE_MAX_WIDTH ? "phone" : "desktop",
  }
}

function toSilent(
  sessionId: string,
  start: Parsed | undefined,
  all: Parsed[],
  config: FeedbackConfig
): SilentSession {
  const first = start ?? all[0]
  const viewport = readViewport(start?.payload.viewport)
  return {
    sessionId,
    startedAt: first ? first.at.toISOString() : "",
    furthest: furthest(all),
    device: viewport ? (viewport.w <= PHONE_MAX_WIDTH ? "phone" : "desktop") : null,
    testerName: text(start?.payload.testerName),
    inviteKey: readInviteKey(start?.payload.inviteKey),
    environment: readSessionEnvironment(start?.row.payload, config),
  }
}

function switches(events: Parsed[]): { from: CopyId; to: CopyId }[] {
  return events
    .filter((event) => event.row.event === "variant_switched")
    .map((event) => ({ from: copy(event.payload.from), to: copy(event.payload.to) }))
}

function furthest(events: Parsed[]): { milestone: string; depth: number } | null {
  let best = -1
  let depth = 0
  for (const event of events) {
    if (event.row.event !== "scroll_milestone") continue
    const index = milestones.indexOf(event.payload.milestone as (typeof milestones)[number])
    if (index > best) best = index
    depth = Math.max(depth, num(event.payload.depth))
  }
  const name = milestones[best]
  return name ? { milestone: name, depth } : null
}

const zero = { w: 0, h: 0 }

/** The key as the schema stores it: the package's reader already cleaned it. */
function readInviteKey(value: unknown): string {
  return typeof value === "string" && /^[A-Z0-9]{4,12}$/.test(value) ? value : ""
}

function readViewport(value: unknown): { w: number; h: number } | null {
  const v = record(value)
  const w = num(v.w)
  return w > 0 ? { w, h: num(v.h) } : null
}

function parse(json: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(json)
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {}
}

function text(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}

function copy(value: unknown): CopyId {
  return value === "a" || value === "b" || value === "c" || value === "d" ? value : ""
}

function favorite(value: unknown): FavoriteId {
  return value === "one" || value === "a" || value === "b" || value === "c" || value === "d"
    ? value
    : ""
}

/** D1 stores `datetime('now')`: UTC, without a zone. */
function toDate(stored: string): Date {
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(stored)
    ? `${stored.replace(" ", "T")}Z`
    : stored
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? new Date(0) : date
}
