// Reads the testing events from D1 and turns them into notes with the context of their
// session (#174). Pure of HTTP and HTML: the handler and the page both build on this.

import { milestones, type CopyId, type FavoriteId } from "../testing/schema.ts"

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
  secondsToNote: number | null
  furthest: { milestone: string; depth: number } | null
  device: "phone" | "desktop"
  viewport: { w: number; h: number }
  feedbackLang: string
  pageLang: string
  theme: string
  reducedMotion: boolean
}

export interface Note {
  sessionId: string
  receivedAt: string
  testerName: string
  signature: string
  scores: { visuals: number; clarity: number; tone: number }
  favorite: FavoriteId
  comment: string
  copy: CopyId
  context: NoteContext
}

export interface SilentSession {
  sessionId: string
  startedAt: string
  furthest: { milestone: string; depth: number } | null
  device: "phone" | "desktop" | null
  testerName: string
}

export interface Summary {
  notes: number
  sessions: number
  /** Keys are favourite ids: "" is Default, "one" is "only viewed one". */
  favorites: Record<string, number>
  averages: { visuals: number; clarity: number; tone: number } | null
}

export interface FeedbackReport {
  generatedAt: string
  summary: Summary
  notes: Note[]
  silent: SilentSession[]
}

export const PHONE_MAX_WIDTH = 760
const SELECT = "SELECT id, received_at, event, session_id, payload FROM events ORDER BY id"
const DELETE = "DELETE FROM events WHERE session_id = ?"

export async function loadReport(db: FeedbackDb, now: Date = new Date()): Promise<FeedbackReport> {
  const { results } = await db.prepare(SELECT).all<Row>()
  return buildReport(results, now)
}

export async function deleteSession(db: FeedbackDb, sessionId: string): Promise<number> {
  const result = await db.prepare(DELETE).bind(sessionId).run()
  return result.meta?.changes ?? 0
}

export function buildReport(rows: Row[], now: Date = new Date()): FeedbackReport {
  const bySession = new Map<string, Parsed[]>()
  for (const row of rows) {
    const payload = parse(row.payload)
    if (!payload) continue
    const list = bySession.get(row.session_id) ?? []
    list.push({ row, payload, at: toDate(row.received_at) })
    bySession.set(row.session_id, list)
  }

  const notes: Note[] = []
  const silent: SilentSession[] = []
  for (const [sessionId, events] of bySession) {
    const start = events.find((event) => event.row.event === "session_start")
    const sent = events.filter((event) => event.row.event === "feedback_submitted")
    for (const event of sent) notes.push(toNote(sessionId, event, start, events))
    if (sent.length === 0) silent.push(toSilent(sessionId, start, events))
  }
  notes.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt))
  silent.sort((a, b) => b.startedAt.localeCompare(a.startedAt))

  return {
    generatedAt: now.toISOString(),
    summary: summarise(notes, bySession.size),
    notes,
    silent,
  }
}

interface Parsed {
  row: Row
  payload: Record<string, unknown>
  at: Date
}

function toNote(sessionId: string, sent: Parsed, start: Parsed | undefined, all: Parsed[]): Note {
  const p = sent.payload
  const scores = record(p.scores)
  const viewport = readViewport(p.viewport) ?? readViewport(start?.payload.viewport) ?? zero
  // Only what happened before the note belongs to its context.
  const before = all.filter((event) => event.row.id <= sent.row.id)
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
    context: {
      switches: switches(before),
      secondsToNote: start
        ? Math.max(0, Math.round((sent.at.getTime() - start.at.getTime()) / 1000))
        : null,
      furthest: furthest(before),
      device: viewport.w > 0 && viewport.w <= PHONE_MAX_WIDTH ? "phone" : "desktop",
      viewport,
      feedbackLang: text(p.feedbackLang),
      pageLang: text(p.pageLang),
      theme: text(p.theme),
      reducedMotion: p.reducedMotion === true,
    },
  }
}

function toSilent(sessionId: string, start: Parsed | undefined, all: Parsed[]): SilentSession {
  const first = start ?? all[0]
  const viewport = readViewport(start?.payload.viewport)
  return {
    sessionId,
    startedAt: first ? first.at.toISOString() : "",
    furthest: furthest(all),
    device: viewport ? (viewport.w <= PHONE_MAX_WIDTH ? "phone" : "desktop") : null,
    testerName: text(start?.payload.testerName),
  }
}

function summarise(notes: Note[], sessions: number): Summary {
  const favorites: Record<string, number> = { "": 0, a: 0, b: 0, c: 0, d: 0, one: 0 }
  for (const note of notes) favorites[note.favorite] = (favorites[note.favorite] ?? 0) + 1
  if (notes.length === 0) return { notes: 0, sessions, favorites, averages: null }
  const mean = (pick: (note: Note) => number): number =>
    Math.round((notes.reduce((sum, note) => sum + pick(note), 0) / notes.length) * 10) / 10
  return {
    notes: notes.length,
    sessions,
    favorites,
    averages: {
      visuals: mean((n) => n.scores.visuals),
      clarity: mean((n) => n.scores.clarity),
      tone: mean((n) => n.scores.tone),
    },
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
