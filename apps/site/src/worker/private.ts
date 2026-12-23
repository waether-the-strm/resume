// The private part of the site, /_/ (ADR 0025): Jan's panels and the pages that are on
// production but not yet public. `handlePrivate` is the one way in: it asks the gate
// (`authorize`: Cloudflare Access on strm.dev, the panel's password on previews) before it looks
// at the address, and every answer it gives, refusals and misses included, carries the same
// private headers. So an outsider gets the same answer from every address under /_/ and learns
// nothing, not even which ones exist.
//
//   /_/                 the Overview: a number for each room, the way into every one
//   /_/usage/           the Usage room: what to look at in this stage's usage rows (#415),
//                       ?days=, ?device=; ?view=numbers is every count
//   /_/docs/ …         a room that is not built yet: the frame and a placeholder (private-rooms.ts)
//   /_/feedback/        the notes (was /_feedback-review), in the frame
//   /_/feedback/invites/, /_/game/board/  the invitations and the board, rooms of their own
//   /_/api/fresh.json   what the rail's badges count, for the built pages' frame (#508)
//   /_/api/...          the panel's API (feedback.ts, board.ts)
//   /_/lab/, /_/ui/, /_/work/  the private pages a production build moves here (ADR 0025)
//   anything else       a file of the build, or the 404 page, only after the gate

import { HIDE_PREFIX, handleBoard, stageOf, type BoardEnv } from "./board.ts"
import { privatePrefix } from "../lib/stage.ts"
import { APP_CSS_PATH, ROOMS, type Room } from "../lib/private-rooms.ts"
import { FRESH_PATH } from "../lib/private-shell.ts"
import { accessConfigured } from "./access.ts"
import { authorize, type AuthOptions, type FeedbackAuthEnv } from "./feedback-auth.ts"
import { findStylesheet, handleFeedback, isFeedbackPath, type FeedbackEnv } from "./feedback.ts"
import type { RailNotes } from "./feedback-data.ts"
import type { InviteStore } from "./invites.ts"
import type { BoardStore } from "./board.ts"
import { renderFrame } from "./private-frame.ts"
import { loadOverview, renderOverview } from "./private-overview.ts"
import { PLACEHOLDER_STYLE, placeholderMeta, renderPlaceholder } from "./private-placeholder.ts"
import {
  renderUsage,
  renderUsageNumbers,
  usagePeriod,
  usageTab,
  usageView,
  type UsagePage,
} from "./private-usage.ts"
import { deviceFilter, findUsage, usageBrief, type UsageFindings } from "./usage-findings.ts"
import { DAY_MS, readUsage, rowsOfDevice, type UsageReading } from "./usage-reading.ts"
import {
  DAYS_MAX,
  READ_CAP,
  d1Usage,
  type StoredUsageRow,
  type UsageDb,
  type UsageStore,
} from "./usage.ts"
import { handle, type Env as NotFoundEnv } from "./not-found.ts"

export type PrivateEnv = FeedbackAuthEnv & FeedbackEnv & BoardEnv & NotFoundEnv

export const PRIVATE_ROOT = "/_/"

/** The gate's options, and where the Overview's numbers come from (tests pass memory stores). */
export interface PrivateOptions extends AuthOptions {
  invites?: InviteStore
  board?: BoardStore
  /** The notes as the rail reads them (`loadRailNotes`); tests pass a whole report. */
  report?: () => Promise<RailNotes>
  /** The usage rows the Usage room reads (tests pass a memory store), and its clock. */
  usage?: UsageStore
  now?: () => number
}
const LEGACY_PANEL = "/_feedback-review"

/** True for every address this module answers: `/_`, all of `/_/` and the old panel's. */
export function isPrivatePath(pathname: string): boolean {
  return pathname === "/_" || pathname.startsWith(PRIVATE_ROOT) || pathname.startsWith(LEGACY_PANEL)
}

export async function handlePrivate(
  request: Request,
  env: PrivateEnv,
  options: PrivateOptions = {}
): Promise<Response> {
  // The app layer of strm-ui is served before the gate (#415): it is built from the public
  // repository and holds nothing private. Behind the gate, every page load counted twice
  // against FEEDBACK_LIMIT (the page and this), and a refused stylesheet was a page without
  // its layout.
  const path = new URL(request.url).pathname
  if (path === APP_CSS_PATH && (request.method === "GET" || request.method === "HEAD")) {
    return appCss(request, env)
  }
  try {
    return priv(await route(request, env, options))
  } catch (error) {
    // Only a request that passed the gate gets this far into a handler, but a failure still
    // answers with the private headers and without the stack.
    console.error("private_failed", error)
    return priv(
      new Response("Something failed.", { status: 500, headers: { "content-type": "text/plain" } })
    )
  }
}

async function route(
  request: Request,
  env: PrivateEnv,
  options: PrivateOptions
): Promise<Response> {
  const url = new URL(request.url)
  // The old address keeps working for links in old mails; it reveals nothing, so no gate.
  if (url.pathname === LEGACY_PANEL || url.pathname === `${LEGACY_PANEL}/`) {
    return redirect(new URL(`/_/feedback/${url.search}`, url))
  }

  const denied = await authorize(request, env, options)
  if (denied) return url.pathname === FRESH_PATH ? unchallenged(denied) : denied
  const passed = { ...options, passed: true }

  if (
    url.pathname === "/_" ||
    url.pathname === "/_/feedback" ||
    url.pathname === "/_/feedback/invites" ||
    url.pathname === "/_/game/board"
  ) {
    return redirect(new URL(`${url.pathname}/${url.search}`, url))
  }
  const room = pageRoom(url.pathname)
  if (room) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } })
    }
    return renderRoom(request, env, options, url, room)
  }
  if (url.pathname === FRESH_PATH) return freshJson(request, env, options, url)
  if (isFeedbackPath(url.pathname)) return handleFeedback(request, env, passed)
  if (url.pathname.startsWith(HIDE_PREFIX)) return handleBoard(request, env, { passed: true })
  return handle(request, env)
}

/**
 * The rail's badges for a built page (the Lab, the Design system), which has no server to read
 * them (#508): the times a Worker page carries in its `#pf-fresh`, read the same way for the
 * request's stage, without the rows' keys. The frame's script asks once per page view; it draws nothing when this fails.
 */
async function freshJson(
  request: Request,
  env: PrivateEnv,
  options: PrivateOptions,
  url: URL
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } })
  }
  const data = await loadOverview({
    stage: stageOf(url),
    db: env.TELEMETRY_DB,
    invites: options.invites,
    board: options.board,
    report: options.report,
  })
  const fresh = data.fresh
  // Times only. The keys name a note, a session or an invitation (an invitation's key is the
  // secret in a tester's link); a built page never marks a row, so it never needs them and they
  // do not travel further than the gated Worker pages that do (#568).
  const times = Object.fromEntries(
    Object.entries(fresh?.times ?? {}).map(([id, list]) => [
      id,
      list ? list.map(([t]): [string, string] => [t, ""]) : null,
    ])
  )
  return new Response(JSON.stringify({ at: fresh?.at, times }), {
    headers: { "content-type": "application/json; charset=utf-8" },
  })
}

/**
 * A refusal without the password's challenge. The endpoint is asked by a script on the built
 * pages, and on a preview those are outside the gate: a challenge there would open the browser's
 * password prompt over a public page. A browser that has the password sends it unasked.
 */
function unchallenged(denied: Response): Response {
  if (!denied.headers.has("www-authenticate")) return denied
  return new Response(null, { status: denied.status })
}

function redirect(to: URL): Response {
  return new Response(null, { status: 301, headers: { location: to.toString() } })
}

/**
 * The stylesheet, from the built assets. Its name has no content hash, so it is cached for a
 * minute only: the clicks of one visit reuse it, and a deploy shows within a minute.
 */
async function appCss(request: Request, env: PrivateEnv): Promise<Response> {
  const response = await handle(request, env)
  if (response.status !== 200 && response.status !== 304) return response
  const headers = new Headers(response.headers)
  headers.set("cache-control", APP_CSS_CACHE)
  headers.set("x-robots-tag", "noindex, nofollow")
  return new Response(response.body, { status: response.status, headers })
}

export const APP_CSS_CACHE = "public, max-age=60"

/** Never cached by anyone else, never indexed, never framed. */
function priv(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set("cache-control", "private, no-store")
  headers.set("x-robots-tag", "noindex, nofollow")
  headers.set("x-frame-options", "DENY")
  headers.set("referrer-policy", "no-referrer")
  return new Response(response.body, { status: response.status, headers })
}

/** The rooms the Worker draws itself, besides those not built yet. A room that turns `live`
 *  stops being a placeholder here: it needs its own route (a feedback page, a branch in
 *  `renderRoom`) or it falls through to the 404 (the private-dashboard skill, "Adding a room"). */
const WORKER_ROOMS = new Set(["overview", "usage"])

/** The room a Worker page answers for: the Overview, Usage, and the rooms not built yet. */
function pageRoom(pathname: string): Room | null {
  const bare = pathname.replace(/\/$/, "")
  const room = ROOMS.find(
    (r) =>
      !r.page &&
      !r.path.includes("#") &&
      (WORKER_ROOMS.has(r.id) || r.status !== "live") &&
      r.path.replace(/\/$/, "") === bare
  )
  return room ?? null
}

async function renderRoom(
  request: Request,
  env: PrivateEnv,
  options: PrivateOptions,
  url: URL,
  room: Room
): Promise<Response> {
  if (!url.pathname.endsWith("/")) {
    return redirect(new URL(`${url.pathname}/${url.search}`, url))
  }
  const prefix = privatePrefix(stageOf(url))
  const stage = stageOf(url)
  const overview = room.id === "overview"
  const data = await loadOverview({
    tiles: overview,
    usage: overview ? usageStoreOf(env, options) : undefined,
    stage,
    db: env.TELEMETRY_DB,
    invites: options.invites,
    board: options.board,
    report: options.report,
  })
  const page =
    room.id === "overview"
      ? renderOverview(data, prefix)
      : room.id === "usage"
        ? await usagePage(env, options, url)
        : { body: renderPlaceholder(room), meta: placeholderMeta(room), style: PLACEHOLDER_STYLE }
  const html = renderFrame({
    url,
    room,
    title: room.title,
    ...page,
    stylesheet: await findStylesheet(request, env),
    fresh: data.fresh,
    signOut: accessConfigured(env),
    prefix,
  })
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } })
}

function usageStoreOf(env: PrivateEnv, options: PrivateOptions): UsageStore | null {
  return (
    options.usage ?? (env.TELEMETRY_DB ? d1Usage(env.TELEMETRY_DB as unknown as UsageDb) : null)
  )
}

/** The Usage room: this stage's rows of the chosen period and the period before it, read
 *  through the usage store. A read that fails is "could not read", never a failed page. */
async function usagePage(env: PrivateEnv, options: PrivateOptions, url: URL): Promise<UsagePage> {
  const stage = stageOf(url)
  const days = usagePeriod(url)
  const view = usageView(url)
  const device = deviceFilter(url)
  const store = usageStoreOf(env, options)
  const now = (options.now ?? Date.now)()
  // Twice the period, to compare with the one before; never past the store's window.
  const compare = 2 * days <= DAYS_MAX
  let rows: StoredUsageRow[] | null = null
  if (store) {
    try {
      rows = await store.read({ stage, days: compare ? 2 * days : DAYS_MAX })
    } catch {
      rows = null
    }
  }
  const capped = rows !== null && rows.length >= READ_CAP
  const findings: UsageFindings | null = rows
    ? findUsage(rows, { days, now, device, compare })
    : null
  if (view === "numbers") {
    // Both periods, read the same way; the findings give the counts per visit.
    const mine = rows ? rowsOfDevice(rows, device) : null
    const reading: UsageReading | null = mine ? readUsage(mine, { days, now }) : null
    const before: UsageReading | null =
      mine && compare ? readUsage(mine, { days, now: now - days * DAY_MS }) : null
    return renderUsageNumbers(reading, {
      days,
      stage,
      device,
      tab: usageTab(url),
      before,
      findings,
      capped,
      cap: READ_CAP,
    })
  }
  return renderUsage(findings, {
    days,
    stage,
    device,
    capped,
    cap: READ_CAP,
    brief: findings ? usageBrief(findings, stage) : "",
  })
}
