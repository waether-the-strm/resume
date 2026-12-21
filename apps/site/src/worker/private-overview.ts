// The Overview of /_/ (#496): one tile per live room that has a number, then the planned tiles
// (hidden until "Show planned"), then every room with its line. `loadOverview` reads D1 with the
// panel's readers; a read that fails is a "–" and "could not read", never a failed page.

import { roomIcon } from "../lib/private-icons.ts"
import { ROOMS, roomHref, type Room } from "../lib/private-rooms.ts"
import { d1Board, type BoardDb, type BoardStore } from "./board.ts"
import { loadReport, type FeedbackDb, type FeedbackReport } from "./feedback-data.ts"
import { loadInviteViews } from "./feedback.ts"
import { d1Invites, type InviteDb, type InviteStore } from "./invites.ts"
import { esc } from "./feedback-page/shared.ts"
import type { Counts } from "./private-frame.ts"
import type { Stage } from "./board.ts"
import type { UsageStore } from "./usage.ts"

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export interface OverviewData {
  counts: Counts
  /** The time of every note, for the script that counts those newer than this browser's last
   *  visit. Null when the notes could not be read. */
  noteTimes: string[] | null
  /** Visits to this stage in the last 7 days, for the Usage tile. `undefined`: not asked for;
   *  `null`: could not be read. Not a rail count. */
  visitsWeek: number | null | undefined
}

export interface OverviewSources {
  db?: FeedbackDb | undefined
  invites?: InviteStore | undefined
  board?: BoardStore | undefined
  report?: (() => Promise<FeedbackReport>) | undefined
  now?: Date
  /** Read the tiles' own numbers too (the Overview page only); the rail does not need them. */
  tiles?: boolean
  usage?: UsageStore | null | undefined
  stage?: Stage
}

/** A stored time as a Date: SQLite's "2026-12-21 10:00:00" is UTC, ISO strings carry their zone. */
export function storedTime(value: string): Date {
  const text = /[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value.replace(" ", "T")}Z`
  return new Date(text)
}

/** The rail's numbers from what a page has already read. A source that is `null` is a number that
 *  could not be read. The panel's pages use this with their own reads; the Overview reads first. */
export function countsOf(
  read: {
    noteTimes: string[] | null
    invites: { status: string }[] | null
    board: { hidden: boolean; at: string }[] | null
  },
  now: Date = new Date()
): Counts {
  const since = now.getTime() - WEEK_MS
  return {
    notesNew: read.noteTimes
      ? read.noteTimes.filter((at) => storedTime(at).getTime() >= since).length
      : null,
    // Open: a link in the field, not revoked and with no note yet.
    invitesOpen: read.invites
      ? read.invites.filter((v) => v.status === "created" || v.status === "opened").length
      : null,
    boardWeek: read.board
      ? read.board.filter((e) => !e.hidden && storedTime(e.at).getTime() >= since).length
      : null,
  }
}

/** Reads what the rail and the tiles count. Each number fails on its own. */
export async function loadOverview(sources: OverviewSources): Promise<OverviewData> {
  const now = sources.now ?? new Date()
  let noteTimes: string[] | null = null
  let report: FeedbackReport | null = null
  let invites: { status: string }[] | null = null
  let board: { hidden: boolean; at: string }[] | null = null
  try {
    const read = sources.report ?? (sources.db ? () => loadReport(sources.db!, now) : null)
    if (read) {
      report = await read()
      noteTimes = report.notes.map((note) => note.receivedAt)
    }
  } catch {
    report = null
  }
  try {
    const store =
      sources.invites ?? (sources.db ? d1Invites(sources.db as unknown as InviteDb) : null)
    if (store && report) invites = await loadInviteViews(store, report)
  } catch {
    invites = null
  }
  try {
    const store = sources.board ?? (sources.db ? d1Board(sources.db as unknown as BoardDb) : null)
    if (store) board = await store.all(50)
  } catch {
    board = null
  }
  let visitsWeek: number | null | undefined
  if (sources.tiles) {
    visitsWeek = null
    try {
      if (sources.usage)
        visitsWeek = await sources.usage.visits({ stage: sources.stage ?? "production", days: 7 })
    } catch {
      visitsWeek = null
    }
  }
  return { counts: countsOf({ noteTimes, invites, board }, now), noteTimes, visitsWeek }
}

interface Tile {
  room: Room
  /** The number's id when it is a live count. */
  count?: "notesNew" | "invitesOpen" | "boardWeek"
  /** A number the Overview reads for this tile alone. */
  own?: "visitsWeek"
  line: string
}

const TILES: Tile[] = [
  { room: byId("notes"), count: "notesNew", line: "notes in the last 7 days" },
  { room: byId("invitations"), count: "invitesOpen", line: "invitations open" },
  { room: byId("board"), count: "boardWeek", line: "board times this week" },
  { room: byId("usage"), own: "visitsWeek", line: "visits this week" },
  { room: byId("releases"), line: "commits on rebuild not yet released" },
  { room: byId("plan"), line: "days to the premiere" },
]

function byId(id: string): Room {
  const room = ROOMS.find((r) => r.id === id)
  if (!room) throw new Error(`no room ${id}`)
  return room
}

function tile(t: Tile, data: OverviewData, prefix: "" | "/_"): string {
  const planned = t.room.status === "planned"
  const value = t.count ? data.counts[t.count] : t.own ? data[t.own] : undefined
  const readable = typeof value === "number"
  const asked = Boolean(t.count) || (t.own !== undefined && value !== undefined)
  const shown = asked && readable ? String(value) : "–"
  const line = asked && !readable ? `${t.line}: could not read` : t.line
  const soon = t.room.status === "soon"
  const cls = `ui-stat${planned ? " is-planned" : soon ? " is-soon" : ""}`
  const mark = planned
    ? ` <span class="ui-tag ui-tag--planned">planned</span>`
    : soon
      ? ` <span class="ui-tag">soon</span>`
      : ""
  // The panel's order: the room's name on top (the CSS adds the arrow), the figure, the line.
  return `<li${planned ? ` class="is-planned"` : ""}><a class="${cls}" href="${esc(roomHref(t.room, prefix))}"><span class="ui-stat__room">${roomIcon(t.room.id, "ui-stat__icon")}${esc(t.room.title)}${mark}</span><span class="ui-stat__value"${t.count ? ` data-count-value="${t.count}"` : ""}>${shown}</span><span class="ui-stat__line"${t.count ? ` data-count-line="${t.count}" data-line="${esc(t.line)}"` : ""}>${esc(line)}</span></a></li>`
}

export function renderOverview(
  data: OverviewData,
  prefix: "" | "/_" = ""
): { body: string; script: string } {
  const tiles = TILES.map((t) => tile(t, data, prefix)).join("")
  const rooms = ROOMS.filter((room) => room.group !== null)
    .map((room) => {
      const cls =
        room.status === "planned"
          ? ` class="is-planned"`
          : room.status === "soon"
            ? ` class="is-soon"`
            : ""
      const mark =
        room.status === "soon"
          ? ` <span class="ui-tag">soon</span>`
          : room.status === "planned"
            ? ` <span class="ui-tag ui-tag--planned">planned</span>`
            : ""
      const title =
        room.status === "live"
          ? `<a href="${esc(roomHref(room, prefix))}">${esc(room.title)}</a>`
          : esc(room.title)
      return `<li${cls}><span>${roomIcon(room.id, "pf-rooms__icon")}${title}${mark}</span><p>${esc(room.line)}</p></li>`
    })
    .join("")
  const body = `<ul class="pf-tiles" aria-label="Rooms with a number">${tiles}</ul>
<h2 class="pf-h2">All rooms</h2>
<ul class="pf-rooms">${rooms}</ul>`
  return { body, script: renderScript(data) }
}

/** The notes tile and the rail's count become "new since your last visit" when this browser
 *  has visited the panel before (`fr-seen`, which the panel writes; this page only reads it). */
function renderScript(data: OverviewData): string {
  if (!data.noteTimes) return ""
  const times = JSON.stringify(data.noteTimes).replace(/</g, "\\u003c")
  return `{
  const times = ${times}
  let seen = null
  try { seen = localStorage.getItem("fr-seen") } catch {}
  const since = seen ? Date.parse(seen) : NaN
  if (!Number.isNaN(since)) {
    const fresh = times.filter((at) => Date.parse(/[zZ]|[+-]\\d\\d:?\\d\\d$/.test(at) ? at : at.replace(" ", "T") + "Z") > since).length
    for (const el of document.querySelectorAll('[data-count-value="notesNew"]')) el.textContent = String(fresh)
    for (const el of document.querySelectorAll('[data-count-line="notesNew"]')) el.textContent = "new notes since your last visit"
    const chip = document.querySelector('[data-count="notesNew"]')
    if (chip) {
      chip.querySelector("[data-n]").textContent = String(fresh)
      chip.hidden = fresh === 0
    }
  }
}`
}
