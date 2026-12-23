// The status block of the review page (#338): one short line for each question the reader
// comes with, counted from what the page already has. Pure of HTTP and HTML, so the page
// renders the lines and the tests read them as data. Plain facts; no metric is made up.

import { MIN_FOR_AVERAGE, summariseVariants, type FeedbackConfig } from "@strm/feedback"
import type { Note, SilentSession } from "./feedback-data.ts"
import type { InviteView } from "./feedback.ts"
import { FLAG_LABELS, INVITE_WORDS, STATUS_WORDS, variantName } from "./feedback-labels.ts"

export interface StatusLine {
  id: "new" | "variants" | "people" | "devices" | "invitations"
  label: string
  text: string
  /** An address on this page, or none. */
  href: string | null
  /** The script fills this line in. It is rendered hidden. */
  hidden: boolean
}

export interface StatusInput {
  /** The notes shown, after the persona filter. */
  notes: readonly Note[]
  /** The sessions without a note. */
  silent: readonly SilentSession[]
  /** The invitations, or null when they could not be read. */
  invites: readonly InviteView[] | null
  config: FeedbackConfig
}

const W = STATUS_WORDS

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""))
}

function plural(forms: { one: string; other: string }, n: number): string {
  return fill(n === 1 ? forms.one : forms.other, { n })
}

/** "A", "A and B", "A, B and C". */
function list(items: readonly string[], and: string): string {
  if (items.length <= 1) return items.join("")
  return `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`
}

/** The favourite votes and how many variants have enough ratings for an average. */
export function variantsLine(notes: readonly Note[], config: FeedbackConfig): string {
  const v = W.variants
  if (notes.length === 0) return v.noNotes
  const summaries = summariseVariants(notes, config)
  const top = Math.max(0, ...summaries.map((s) => s.favoriteVotes))
  const leaders = summaries.filter((s) => s.favoriteVotes === top && top > 0)
  const rated = summaries.filter((s) => s.testers >= MIN_FOR_AVERAGE).length
  const five = fill(v.five, { n: rated, total: summaries.length })
  if (leaders.length === 0) return `${v.noVotes} · ${five}`
  const names = list(
    leaders.map((s) => variantName(s.variant)),
    W.fresh.and
  )
  const votes = fill(v.of, { n: top, total: notes.length })
  const share = leaders.length > 1 ? `${votes} ${v.each}` : votes
  return `${v.most}: ${names} (${share}) · ${five}`
}

/** How many notes carry a flag, and which flags. */
export function peopleLine(notes: readonly Note[]): string {
  const p = W.people
  if (notes.length === 0) return p.noNotes
  const flagged = notes.filter((n) => n.flags.length > 0).length
  if (flagged === 0) return p.noFlags
  const tally = new Map<string, number>()
  for (const note of notes) {
    for (const flag of note.flags) tally.set(flag, (tally.get(flag) ?? 0) + 1)
  }
  const parts = [...tally]
    .sort((a, b) => b[1] - a[1])
    .map(([flag, n]) => `${FLAG_LABELS[flag as keyof typeof FLAG_LABELS] ?? flag} ${n}`)
  return `${fill(p.carry, { n: flagged, total: notes.length })}: ${parts.join(", ")}`
}

/** The environment of a session as one key, "phone · iOS · Safari"; empty when none was shared. */
function environmentKey(env: Note["context"]["environment"]): string {
  if (env.shared !== true || !env.environment) return ""
  const e = env.environment
  return [e.deviceType, e.os, e.browser].filter((part) => part && part.trim() !== "").join(" · ")
}

/** Environments the sessions shared, the ones with a quick scan, and the sessions with none. */
export function devicesLine(notes: readonly Note[], silent: readonly SilentSession[]): string {
  const d = W.devices
  const sessions = notes.length + silent.length
  if (sessions === 0) return d.noSessions
  const known = new Set<string>()
  const quick = new Set<string>()
  let none = 0
  for (const note of notes) {
    const key = environmentKey(note.context.environment)
    if (key === "") none += 1
    else known.add(key)
    if (key !== "" && note.flags.includes("quick-scan")) quick.add(key)
  }
  for (const session of silent) {
    const key = environmentKey(session.environment)
    if (key === "") none += 1
    else known.add(key)
  }
  if (known.size === 0) return d.noneRecorded
  const parts = [plural(d.known, known.size)]
  if (quick.size > 0) parts.push(fill(d.quickScans, { list: list([...quick], W.fresh.and) }))
  if (none > 0) parts.push(plural(d.recordedNone, none))
  return parts.join("; ")
}

/**
 * The invitations in one line: "14 invited: 5 not opened, 4 opened without a note, 3 answered,
 * 2 revoked". A count of none is left out.
 *
 * The page's script carries a copy of this function's source (`Function.toString`), so it
 * must stay free of imports and of anything outside its own body.
 */
export function inviteLine(
  counts: { created: number; opened: number; feedback: number; revoked: number },
  words: {
    none: string
    invited: string
    created: string
    opened: string
    feedback: string
    revoked: string
  }
): string {
  const total = counts.created + counts.opened + counts.feedback + counts.revoked
  if (total === 0) return words.none
  const parts: string[] = []
  if (counts.created > 0) parts.push(words.created.replace("{n}", String(counts.created)))
  if (counts.opened > 0) parts.push(words.opened.replace("{n}", String(counts.opened)))
  if (counts.feedback > 0) parts.push(words.feedback.replace("{n}", String(counts.feedback)))
  if (counts.revoked > 0) parts.push(words.revoked.replace("{n}", String(counts.revoked)))
  return words.invited.replace("{n}", String(total)) + ": " + parts.join(", ")
}

/** The invitations counted by status, for `inviteLine`. */
export function inviteCounts(invites: readonly Pick<InviteView, "status">[]): {
  created: number
  opened: number
  feedback: number
  revoked: number
} {
  const counts = { created: 0, opened: 0, feedback: 0, revoked: 0 }
  for (const invite of invites) counts[invite.status] += 1
  return counts
}

/**
 * What is new since the last visit, as a sentence. `since` is null on a first visit.
 * The page's script carries a copy of this function's source, like `inviteLine`.
 */
export function freshLine(
  counts: { notes: number; sessions: number; invites: number },
  since: string | null,
  words: {
    first: string
    nothing: string
    since: string
    notes: { one: string; other: string }
    sessions: { one: string; other: string }
    invites: { one: string; other: string }
    and: string
  }
): string {
  if (since === null) return words.first
  const parts: string[] = []
  const add = (n: number, forms: { one: string; other: string }): void => {
    if (n > 0) parts.push((n === 1 ? forms.one : forms.other).replace("{n}", String(n)))
  }
  add(counts.notes, words.notes)
  add(counts.sessions, words.sessions)
  add(counts.invites, words.invites)
  if (parts.length === 0) return words.nothing.replace("{since}", since)
  const joined =
    parts.length === 1
      ? parts[0]
      : parts.slice(0, -1).join(", ") + " " + words.and + " " + parts[parts.length - 1]
  return words.since.replace("{parts}", joined ?? "").replace("{since}", since)
}

/** The lines of the status block, in the order they are shown. */
export function statusLines(input: StatusInput): StatusLine[] {
  const invites =
    input.invites === null
      ? INVITE_WORDS.unreadable
      : inviteLine(inviteCounts(input.invites), INVITE_WORDS.summary)
  return [
    { id: "new", label: W.labels.new, text: "", href: null, hidden: true },
    {
      id: "variants",
      label: W.labels.variants,
      text: variantsLine(input.notes, input.config),
      href: "#variants",
      hidden: false,
    },
    {
      id: "people",
      label: W.labels.people,
      text: peopleLine(input.notes),
      href: "#notes-h",
      hidden: false,
    },
    {
      id: "devices",
      label: W.labels.devices,
      text: devicesLine(input.notes, input.silent),
      href: null,
      hidden: false,
    },
    {
      id: "invitations",
      label: W.labels.invitations,
      text: invites,
      href: "/_/feedback/invites/",
      hidden: false,
    },
  ]
}
