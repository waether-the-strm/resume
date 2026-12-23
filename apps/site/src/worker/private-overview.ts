// The Overview of /_/ (#496): one tile per live room that has a number, then the planned tiles
// (hidden until "Show planned"), then every room with its line. `loadOverview` reads D1 with the
// panel's readers; a read that fails is a "–" and "could not read", never a failed page.

import { roomIcon } from "../lib/private-icons.ts"
import { ROOMS, roomHref, type Room } from "../lib/private-rooms.ts"
import {
  RAIL_BOARD_MAX,
  d1Board,
  sqliteTime,
  type BoardDb,
  type BoardStore,
  type BoardTime,
} from "./board.ts"
import { loadRailNotes, type FeedbackDb, type RailNotes } from "./feedback-data.ts"
import { loadInviteViews } from "./feedback.ts"
import { d1Invites, type InviteDb, type InviteStore } from "./invites.ts"
import { esc } from "./feedback-page/shared.ts"
import type { Fresh } from "./private-frame.ts"
import { freshOf } from "./private-fresh.ts"
import type { Stage } from "./board.ts"
import type { UsageStore } from "./usage.ts"

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/** A number of an Overview tile: a total, never "new" (that is the rail's badge, #545). */
export type CountId = "notesWeek" | "invitesOpen" | "boardWeek"
/** The tiles' numbers. `null` is a number that could not be read. */
export type Counts = Partial<Record<CountId, number | null>>

export interface OverviewData {
  counts: Counts
  /** What the rail's badges count, from the same reads. */
  fresh?: Fresh
  /** Visits to this stage in the last 7 days, for the Usage tile. `undefined`: not asked for;
   *  `null`: could not be read. Not a rail count. */
  visitsWeek: number | null | undefined
}

export interface OverviewSources {
  db?: FeedbackDb | undefined
  invites?: InviteStore | undefined
  board?: BoardStore | undefined
  /** The notes as the rail reads them; tests pass a whole report, which is one. */
  report?: (() => Promise<RailNotes>) | undefined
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

/** The tiles' totals. Each source is the rail's own read of it (#508), and `null` is a number
 *  that could not be read: the notes' times, the invitations with their status, and the board's
 *  count, a `COUNT(*)` of this stage's visible times of the week (`BoardStore.countSince`). */
export function countsOf(
  read: {
    noteTimes: readonly string[] | null
    invites: readonly { status: string }[] | null
    boardWeek: number | null
  },
  now: Date = new Date()
): Counts {
  const since = now.getTime() - WEEK_MS
  return {
    notesWeek: read.noteTimes
      ? read.noteTimes.filter((at) => storedTime(at).getTime() >= since).length
      : null,
    // Open: a link in the field, not revoked and with no note yet.
    invitesOpen: read.invites
      ? read.invites.filter((v) => v.status === "created" || v.status === "opened").length
      : null,
    boardWeek: read.boardWeek,
  }
}

/**
 * Reads what the rail and the tiles count (#508), for the request's stage: the notes and the
 * sessions without a note (only the rows the rail needs, `loadRailNotes`), the invitations, and
 * the board's newest times of this stage. The board's tile is a count query of its own, read
 * only when the tiles are asked for. Each number fails on its own. The notes and the invitations
 * have no stage yet (#441): every stage reads the same ones.
 */
export async function loadOverview(sources: OverviewSources): Promise<OverviewData> {
  const now = sources.now ?? new Date()
  const stage = sources.stage ?? "production"
  let notes: RailNotes | null = null
  let invites: Awaited<ReturnType<typeof loadInviteViews>> = null
  let boardTimes: BoardTime[] | null = null
  let boardWeek: number | null = null
  try {
    const read = sources.report ?? (sources.db ? () => loadRailNotes(sources.db!) : null)
    if (read) notes = await read()
  } catch {
    notes = null
  }
  try {
    const store =
      sources.invites ?? (sources.db ? d1Invites(sources.db as unknown as InviteDb) : null)
    if (store && notes) invites = await loadInviteViews(store, notes)
  } catch {
    invites = null
  }
  const board = sources.board ?? (sources.db ? d1Board(sources.db as unknown as BoardDb) : null)
  if (board) {
    try {
      boardTimes = await board.recent(stage, RAIL_BOARD_MAX)
    } catch {
      boardTimes = null
    }
    if (sources.tiles) {
      try {
        boardWeek = await board.countSince(stage, sqliteTime(new Date(now.getTime() - WEEK_MS)))
      } catch {
        boardWeek = null
      }
    }
  }
  let visitsWeek: number | null | undefined
  if (sources.tiles) {
    visitsWeek = null
    try {
      if (sources.usage) visitsWeek = await sources.usage.visits({ stage, days: 7 })
    } catch {
      visitsWeek = null
    }
  }
  return {
    counts: countsOf(
      { noteTimes: notes ? notes.notes.map((note) => note.receivedAt) : null, invites, boardWeek },
      now
    ),
    fresh: freshOf({ report: notes, invites, board: boardTimes }, now),
    visitsWeek,
  }
}

interface Tile {
  room: Room
  /** The number's id when it is a live count. */
  count?: CountId
  /** A number the Overview reads for this tile alone. */
  own?: "visitsWeek"
  line: string
}

const TILES: Tile[] = [
  { room: byId("notes"), count: "notesWeek", line: "notes in the last 7 days" },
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

export function renderOverview(data: OverviewData, prefix: "" | "/_" = ""): { body: string } {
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
  return { body }
}
