// What the rail's badges count (#545): the time of every entry, event or change in a room that
// can be news to Jan. Which of them are new is decided in the browser (lib/private-shell.ts,
// the frame's script), against the time that browser last saw the room. A total never goes here:
// totals are the Overview's tiles.

import type { Fresh } from "../lib/private-shell.ts"

/** An invitation as the badge reads it. */
export interface FreshInvite {
  key: string
  firstSeenAt: string | null
  feedbackAt: string | null
  revokedAt: string | null
  deletedAt?: string | null | undefined
}

/** The parts of a page's reads the badges need. `null`: could not be read. */
export interface FreshSources {
  /** The notes and the sessions without a note: both are rows of the Notes room. */
  report: {
    notes: readonly { receivedAt: string; submissionId: string }[]
    silent: readonly { startedAt: string; sessionId: string }[]
  } | null
  invites: FreshInvite[] | null
  /** The visible times of the request's stage, newest first (`BoardStore.recent`, #508). */
  board: { at: string; id: number }[] | null
}

/** The key of a row, the same in the badges' data and on the row (`freshAttr`), so a row whose
 *  mark was cleared is taken off the badge only while it is still in the data. */
export const freshKey = {
  note: (id: string): string => `note:${id}`,
  session: (id: string): string => `session:${id}`,
  invite: (key: string): string => `invite:${key}`,
  board: (id: number): string => `board:${id}`,
}

/** A stored time as ISO: SQLite's "2026-12-21 10:00:00" is UTC (as `storedTime` reads it). */
export function freshTime(value: string): string | null {
  const text = /[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value.replace(" ", "T")}Z`
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** An invitation's latest change made by its tester: the link opened for the first time, or its
 *  first note. Jan's own changes (made, revoked, restored, deleted) are no news to him, and a
 *  revoked or deleted invitation has none. */
export function inviteFreshAt(invite: FreshInvite): string | null {
  if (invite.revokedAt !== null || invite.deletedAt) return null
  const times = [invite.firstSeenAt, invite.feedbackAt]
    .filter((t): t is string => t !== null)
    .map(freshTime)
    .filter((t): t is string => t !== null)
  return times.sort().at(-1) ?? null
}

/** The badges' data from what a page has already read: nothing is read twice. */
export function freshOf(read: FreshSources, now: Date, keep = true): Fresh {
  const list = (values: [string | null, string][]): [string, string][] =>
    values.filter((pair): pair is [string, string] => pair[0] !== null)
  return {
    at: now.toISOString(),
    keep,
    times: {
      notes: read.report
        ? list([
            ...read.report.notes.map((n): [string | null, string] => [
              freshTime(n.receivedAt),
              freshKey.note(n.submissionId),
            ]),
            ...read.report.silent.map((s): [string | null, string] => [
              freshTime(s.startedAt),
              freshKey.session(s.sessionId),
            ]),
          ])
        : null,
      invitations: read.invites
        ? list(read.invites.map((v) => [inviteFreshAt(v), freshKey.invite(v.key)]))
        : null,
      board: read.board
        ? list(read.board.map((e) => [freshTime(e.at), freshKey.board(e.id)]))
        : null,
    },
  }
}

/** A row's ` data-fresh-at` and ` data-fresh-key` attributes: the frame's script marks the row
 *  when it is newer than the room's last visit, and remembers by its key, for the rest of the
 *  visit, a row whose mark was cleared. Empty for a time that cannot be read or no time. */
export function freshAttr(value: string | null, key: string): string {
  const at = value === null ? null : freshTime(value)
  return at === null ? "" : ` data-fresh-at="${at}" data-fresh-key="${escAttr(key)}"`
}

function escAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")
}
