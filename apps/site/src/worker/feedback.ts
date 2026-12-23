// The private review of testing notes (#174): GET /_/feedback/, GET /_/api/feedback-list,
// DELETE /_/api/feedback/<sessionId>. The invitations for testers (#291): GET and POST
// /_/api/invites, DELETE /_/api/invites/<key> (revoke), POST /_/api/invites/<key>/restore, and
// POST /_/api/invites/<key>/delete (a revoked one; 503 before migration 0007, ADR 0029), and POST
// /_/api/invites/revoke|restore|delete with `{ keys }` for many at once (#532). The usage rows
// (#414): GET /_/api/usage.json.
// Everything goes through `authorize` first, and every answer, errors included, carries the
// private headers.

import { cleanName, nextVariant, readText, type FeedbackConfig } from "@strm/feedback"
import { authorize, type AuthOptions, type FeedbackAuthEnv } from "./feedback-auth.ts"
import {
  deleteSession,
  loadReport,
  type FeedbackDb,
  type FeedbackReport,
  type RailNotes,
} from "./feedback-data.ts"
import { renderPage, type PanelRoom } from "./feedback-page.ts"
import { accessConfigured } from "./access.ts"
import { privatePrefix } from "../lib/stage.ts"
import {
  d1Invites,
  DeleteUnavailable,
  inviteStatus,
  readKey,
  type Invite,
  type InviteDb,
  type InviteStatus,
  type InviteStore,
} from "./invites.ts"
import type { Assets } from "./not-found.ts"
import { RAIL_BOARD_MAX, d1Board, stageOf, type BoardDb, type BoardStore } from "./board.ts"
import { feedbackConfig } from "../testing/config.ts"
import {
  d1Usage,
  handleUsageExport,
  USAGE_EXPORT_PATH,
  type UsageDb,
  type UsageStore,
} from "./usage.ts"

export interface FeedbackEnv extends FeedbackAuthEnv {
  TELEMETRY_DB?: FeedbackDb
  ASSETS?: Assets
}

export const PAGE_PATH = "/_/feedback/"
/** The rooms that were sections of the notes page (#496). */
export const INVITES_PAGE_PATH = "/_/feedback/invites/"
export const BOARD_PAGE_PATH = "/_/game/board/"
const PAGES: Record<string, PanelRoom> = {
  [PAGE_PATH]: "notes",
  [INVITES_PAGE_PATH]: "invites",
  [BOARD_PAGE_PATH]: "board",
}
export const LIST_PATH = "/_/api/feedback-list"
const DELETE_PREFIX = "/_/api/feedback/"
export const INVITES_PATH = "/_/api/invites"
const INVITES_PREFIX = "/_/api/invites/"
const MAX_INVITE_NOTE = 200
const MAX_BODY = 4_000
const NOT_MIGRATED = "Deleting is not available yet: migration 0007 has not been applied."
/** How many invitations one bulk request may name; the body limit follows from it. */
const MAX_KEYS = 500
const MAX_KEYS_BODY = 10_000
const BULK_ACTIONS = ["revoke", "restore", "delete"] as const
type BulkAction = (typeof BULK_ACTIONS)[number]
const PAST = { revoke: "revoked", restore: "restored", delete: "deleted" } as const

/** An invitation as the panel reads it: the row, its status and the time of its newest note. */
export type InviteView = Invite & { status: InviteStatus; feedbackAt: string | null }

/** True for the addresses this module answers. Used by the Worker entry to route. */
export function isFeedbackPath(pathname: string): boolean {
  return (
    pathname in PAGES ||
    pathname === LIST_PATH ||
    pathname === INVITES_PATH ||
    pathname.startsWith(DELETE_PREFIX) ||
    pathname.startsWith(INVITES_PREFIX) ||
    pathname === USAGE_EXPORT_PATH
  )
}

export interface FeedbackOptions extends AuthOptions {
  /** The config the notes are read with. Tests pass one with personas and reasons. */
  config?: FeedbackConfig
  /** The invitations. Defaults to D1 (`TELEMETRY_DB`); tests pass `memoryInvites()`. */
  invites?: InviteStore
  /** The game's board. Defaults to D1; tests pass `memoryBoard()`. */
  board?: BoardStore
  /** The usage rows. Defaults to D1; tests and the local preview pass `memoryUsage()`. */
  usage?: UsageStore
}

export async function handleFeedback(
  request: Request,
  env: FeedbackEnv,
  options: FeedbackOptions = {}
): Promise<Response> {
  return priv(await route(request, env, options))
}

async function route(
  request: Request,
  env: FeedbackEnv,
  options: FeedbackOptions
): Promise<Response> {
  const denied = await authorize(request, env, options)
  if (denied) return denied

  const url = new URL(request.url)
  if (url.pathname === USAGE_EXPORT_PATH) {
    const store =
      options.usage ?? (env.TELEMETRY_DB ? d1Usage(env.TELEMETRY_DB as unknown as UsageDb) : null)
    return handleUsageExport(request, env, store ? { store } : {})
  }

  const db = env.TELEMETRY_DB
  if (!db) return json(503, { error: "no database" })

  const room = PAGES[url.pathname]
  if (room) {
    if (request.method !== "GET" && request.method !== "HEAD") return json(405, { error: "method" })
    // An unknown persona is no filter, so a stale link still shows the notes.
    const raw = url.searchParams.get("persona")
    const config: FeedbackConfig = options.config ?? feedbackConfig
    const persona = config.personas.find((p) => p.id === raw)?.id ?? null
    const now = new Date()
    const report = await loadReport(db, now, config)
    const store = options.invites ?? d1Invites(db as unknown as InviteDb)
    const invites = await loadInviteViews(store, report)
    const boards = options.board ?? d1Board(db as unknown as BoardDb)
    const stage = stageOf(url)
    const board = await boards.all(50).catch(() => null)
    // The rail's badge reads this stage's newest times on its own (#508), as on every other page.
    const boardTimes = await boards.recent(stage, RAIL_BOARD_MAX).catch(() => null)
    const html = renderPage(report, {
      room,
      persona,
      focus: url.searchParams.get("note"),
      config,
      invites,
      board,
      boardTimes,
      stage,
      url,
      signOut: accessConfigured(env),
      prefix: privatePrefix(stage),
      stylesheet: await findStylesheet(request, env),
    })
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } })
  }

  if (url.pathname === LIST_PATH) {
    if (request.method !== "GET" && request.method !== "HEAD") return json(405, { error: "method" })
    return json(200, await loadReport(db, new Date(), options.config ?? feedbackConfig))
  }

  if (url.pathname === INVITES_PATH || url.pathname.startsWith(INVITES_PREFIX)) {
    return invitesRoute(request, url, db, options)
  }

  if (url.pathname.startsWith(DELETE_PREFIX)) {
    if (request.method !== "DELETE") return json(405, { error: "method" })
    // A browser sends Origin on a cross-site DELETE; refuse it.
    const origin = request.headers.get("origin")
    if (origin !== null && origin !== url.origin) return json(403, { error: "origin" })
    let sessionId: string
    try {
      sessionId = decodeURIComponent(url.pathname.slice(DELETE_PREFIX.length))
    } catch {
      return json(400, { error: "invalid" })
    }
    if (!/^[A-Za-z0-9._:-]{8,80}$/.test(sessionId)) return json(400, { error: "invalid" })
    const deleted = await deleteSession(db, sessionId)
    return json(deleted > 0 ? 200 : 404, { deleted })
  }

  return json(404, { error: "not found" })
}

async function invitesRoute(
  request: Request,
  url: URL,
  db: FeedbackDb,
  options: FeedbackOptions
): Promise<Response> {
  // The binding is the real D1, which has every method InviteDb names; `FeedbackDb` names fewer.
  const store = options.invites ?? d1Invites(db as unknown as InviteDb)
  const config = options.config ?? feedbackConfig

  if (url.pathname === INVITES_PATH) {
    if (request.method === "GET" || request.method === "HEAD") {
      const report = await loadReport(db, new Date(), config)
      const feedback = feedbackTimes(report)
      const invites = (await store.list())
        .filter((invite) => !invite.deletedAt)
        .map((invite) => view(invite, feedback))
      return json(200, { invites })
    }
    if (request.method !== "POST") return json(405, { error: "method" })
    if (foreignOrigin(request, url)) return json(403, { error: "origin" })
    const input = await readCreate(request, config)
    if ("error" in input) return json(400, { error: input.error })
    const report = await loadReport(db, new Date(), config)
    const feedback = feedbackTimes(report)
    const variant =
      input.variant || (await balancedVariant(store, report, feedback, config.variants.ids))
    const invite = await store.create({ name: input.name, variant, note: input.note })
    return json(201, { invite: view(invite, feedback) })
  }

  const [raw = "", action, ...rest] = url.pathname.slice(INVITES_PREFIX.length).split("/")
  if (rest.length > 0) return json(404, { error: "not found" })

  const bulk = BULK_ACTIONS.find((name) => name === raw)
  if (bulk && action === undefined) {
    if (request.method !== "POST") return json(405, { error: "method" })
    if (foreignOrigin(request, url)) return json(403, { error: "origin" })
    return bulkRoute(request, store, bulk)
  }

  if (action !== undefined && action !== "restore" && action !== "delete") {
    return json(404, { error: "not found" })
  }
  if (request.method !== (action === undefined ? "DELETE" : "POST")) {
    return json(405, { error: "method" })
  }
  if (foreignOrigin(request, url)) return json(403, { error: "origin" })
  let decoded = ""
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    // A malformed escape is an unknown key.
  }
  const key = readKey(decoded)
  const act: BulkAction = action ?? "revoke"
  try {
    if (!key || !(await store[act](key))) return json(404, { error: "not found" })
  } catch (error) {
    if (error instanceof DeleteUnavailable) return json(503, { error: NOT_MIGRATED })
    throw error
  }
  return json(200, { [PAST[act]]: true })
}

/** One request for many invitations. Answers which keys were done and which were not. */
async function bulkRoute(
  request: Request,
  store: InviteStore,
  action: BulkAction
): Promise<Response> {
  const keys = await readKeys(request)
  if (!keys) return json(400, { error: "invalid" })
  const done: string[] = []
  const failed: string[] = []
  for (const given of keys) {
    const key = readKey(given)
    let ok = false
    try {
      ok = key !== "" && (await store[action](key))
    } catch (error) {
      if (error instanceof DeleteUnavailable) return json(503, { error: NOT_MIGRATED })
      console.log(JSON.stringify({ error: `invite_${action}_failed` }))
    }
    if (ok) done.push(key)
    else failed.push(given)
  }
  return json(200, { done, failed })
}

/** `{ keys: [...] }`, or null when the body is anything else. */
async function readKeys(request: Request): Promise<string[] | null> {
  let body: unknown
  try {
    const text = await request.text()
    if (text.length > MAX_KEYS_BODY) return null
    body = JSON.parse(text)
  } catch {
    return null
  }
  const keys = (body as { keys?: unknown } | null)?.keys
  if (!Array.isArray(keys) || keys.length === 0 || keys.length > MAX_KEYS) return null
  if (!keys.every((key) => typeof key === "string")) return null
  return [...new Set(keys as string[])]
}

/** A browser sends Origin on a cross-site write; refuse it. */
function foreignOrigin(request: Request, url: URL): boolean {
  const origin = request.headers.get("origin")
  return origin !== null && origin !== url.origin
}

/** The time of the newest note per invitation key, from the report that is already built. */
function feedbackTimes(report: Pick<RailNotes, "notes">): Map<string, string> {
  const times = new Map<string, string>()
  for (const note of report.notes) {
    if (!note.inviteKey) continue
    const known = times.get(note.inviteKey)
    if (known === undefined || note.receivedAt > known) times.set(note.inviteKey, note.receivedAt)
  }
  return times
}

/**
 * The invitations for the page: one `list()`, the report is already loaded. `null` when they
 * cannot be read (the table is missing, a row is not an invitation), so the page can say so
 * and still render everything else.
 */
export async function loadInviteViews(
  store: InviteStore,
  report: Pick<RailNotes, "notes">
): Promise<InviteView[] | null> {
  try {
    const feedback = feedbackTimes(report)
    return (await store.list()).map((invite) => {
      if (typeof invite?.key !== "string" || !readKey(invite.key)) throw new Error("not an invite")
      return view(invite, feedback)
    })
  } catch {
    return null
  }
}

function view(invite: Invite, feedback: Map<string, string>): InviteView {
  const feedbackAt = feedback.get(invite.key) ?? null
  return { ...invite, status: inviteStatus(invite, feedbackAt), feedbackAt }
}

/**
 * The variant with the fewest testers: rated notes, plus links handed out that have not
 * come back (not revoked, no note yet). A link in the field is a tester still to come.
 */
async function balancedVariant(
  store: InviteStore,
  report: FeedbackReport,
  feedback: Map<string, string>,
  ids: readonly string[]
): Promise<string> {
  const counts: Record<string, number> = {}
  for (const note of report.notes) counts[note.variantRated] = (counts[note.variantRated] ?? 0) + 1
  for (const invite of await store.list()) {
    if (invite.revokedAt !== null || feedback.has(invite.key)) continue
    counts[invite.variant] = (counts[invite.variant] ?? 0) + 1
  }
  return nextVariant(counts, ids)
}

type CreateInput = { name: string; variant: string; note: string } | { error: string }

async function readCreate(request: Request, config: FeedbackConfig): Promise<CreateInput> {
  let body: unknown
  try {
    const text = await request.text()
    if (text.length > MAX_BODY) return { error: "invalid" }
    body = JSON.parse(text)
  } catch {
    return { error: "invalid" }
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { error: "invalid" }
  const input = body as Record<string, unknown>
  const name = typeof input.name === "string" ? cleanName(input.name) : ""
  if (!name) return { error: "name" }
  const note = readText(input.note ?? "", MAX_INVITE_NOTE)
  if (note === null) return { error: "note" }
  const variant = input.variant ?? ""
  if (typeof variant !== "string" || (variant !== "" && !config.variants.ids.includes(variant))) {
    return { error: "variant" }
  }
  return { name, variant, note }
}

/** The built strm-ui stylesheet, found in the home page's `<link>` (its name has a hash). */
export async function findStylesheet(request: Request, env: FeedbackEnv): Promise<string | null> {
  if (!env.ASSETS) return null
  try {
    const home = await env.ASSETS.fetch(new URL("/", request.url).href)
    if (!home.ok) return null
    const html = await home.text()
    const match = /<link[^>]*rel="stylesheet"[^>]*href="(\/_astro\/[^"]+\.css)"/.exec(html)
    return match?.[1] ?? null
  } catch {
    return null
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  })
}

function priv(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set("x-robots-tag", "noindex")
  headers.set("cache-control", "no-store")
  headers.set("referrer-policy", "no-referrer")
  return new Response(response.body, { status: response.status, headers })
}
