// The words the review page and its exports use for ids. English only: the review is for one
// reader. The variant names are this site's; personas, reasons and follow-ups come from the
// config, so a project's own vocabulary shows as it wrote it.

import type { FeedbackConfig, FlagId } from "@strm/feedback"

export const VARIANT_NAMES: Record<string, string> = {
  "": "Default",
  a: "A",
  b: "B",
  c: "C",
  d: "D",
  one: "Only viewed one",
}

export const FLAG_LABELS: Record<FlagId, string> = {
  "not-convinced": "Understands but not convinced",
  "feels-junior": "Feels junior",
  "quick-scan": "Quick scan",
}

/** The short form of a flag, for a badge. The full name and the rule go in its title. */
export const FLAG_SHORT: Record<FlagId, string> = {
  "not-convinced": "UnC",
  "feels-junior": "FJ",
  "quick-scan": "QS",
}

/** What each flag means in one line, for a tooltip and the export's legend. */
export const FLAG_RULES_TEXT: Record<FlagId, string> = {
  "not-convinced": "clarity 4 or more and conviction 3 or less",
  "feels-junior": "level 2 or less",
  "quick-scan": "furthest point under 50% or note sent within 20 s",
}

export const SCALE_NAMES: Record<string, string> = {
  clarity: "Clarity",
  level: "Level",
  conviction: "Conviction",
}

export function variantName(id: string): string {
  return VARIANT_NAMES[id] ?? id
}

export function personaName(config: FeedbackConfig, id: string): string {
  return config.personas.find((p) => p.id === id)?.label.en ?? id
}

/**
 * How a persona reads for Jan. `other` with a phrase is "Something else: analyst".
 * An empty phrase is the label alone, with no colon.
 */
export function personaLine(config: FeedbackConfig, id: string, note = ""): string {
  // The review and the mail keep this short name. The welcome chip says more.
  const name = id === "other" ? "Something else" : personaName(config, id)
  if (id !== "other") return name
  const phrase = note.trim()
  return phrase.length > 0 ? `${name}: ${phrase}` : name
}

export function reasonName(config: FeedbackConfig, id: string): string {
  return config.favoriteReasons.find((r) => r.id === id)?.label.en ?? id
}

export function followupPrompt(config: FeedbackConfig, id: string): string {
  return config.followups.find((q) => q.id === id)?.prompt.en ?? id
}

export function chipName(config: FeedbackConfig, questionId: string, chipId: string): string {
  const question = config.followups.find((q) => q.id === questionId)
  return question?.chips.find((c) => c.id === chipId)?.label.en ?? chipId
}

/**
 * The words of the Invitations view, in one place. English only, like the rest of the review.
 * The script gets the same object as JSON, so a sentence the server renders and one the script
 * writes cannot drift apart. `{name}` is replaced where a sentence names an invitation.
 */
export const INVITE_WORDS = {
  heading: "Invitations",
  empty: "No invitations yet.",
  unreadable: "The invitations could not be read.",
  none: "No invitations in this view.",
  autoPrefix: "Auto, next is ",
  split: "Testers per variant",
  next: "Next variant",
  open: "open",
  copyLink: "Copy link",
  copied: "Copied.",
  copyFailed: "Select the link and copy it.",
  revoke: "Revoke",
  created: "Created",
  firstOpened: "First opened",
  lastOpened: "Last opened",
  feedback: "Feedback",
  unknownTime: "unknown time",
  status: {
    revoked: "revoked",
  },
  /** The two views and the state filter of the first one (#532). The view tabs say Active and Revoked; the filter's first chip is "All" (Jan, 22 Dec). */
  views: { label: "Which invitations", active: "Active", revoked: "Revoked" },
  filterLabel: "Filter by state",
  anyState: "All",
  viewEmpty: { active: "No active invitations.", revoked: "No revoked invitations." },
  select: "Select {name}",
  selectEvery: "Select every invitation in this view",
  selectedBar: "Selected invitations",
  selected: "{n} selected",
  clear: "Clear selection",
  restore: "Restore",
  restored: "The link for {name} works again.",
  restoredMany: { one: "{n} link works again.", other: "{n} links work again." },
  restoreFailed: "Could not restore the link. Try again.",
  revoked: "The link for {name} is revoked.",
  revokedMany: { one: "{n} link revoked.", other: "{n} links revoked." },
  revokeManyTitle: { one: "Revoke {n} link?", other: "Revoke {n} links?" },
  revokeManyText: {
    one: "The link of the {n} selected invitation stops working. The invitation and its notes stay here.",
    other:
      "The links of the {n} selected invitations stop working. The invitations and their notes stay here.",
  },
  revokeManyOk: { one: "Revoke {n} link", other: "Revoke {n} links" },
  delete: "Delete",
  deletedLink: "Deleted",
  deletedHeading: "Deleted invitations",
  deletedEmpty: "Nothing deleted.",
  deletedOn: "Deleted",
  backToRevoked: "Back to revoked",
  deleted: "The invitation for {name} is deleted.",
  deletedMany: { one: "{n} invitation deleted.", other: "{n} invitations deleted." },
  deleteFailed: "Could not delete. Try again.",
  deleteTitle: {
    one: "Delete {n} invitation for good?",
    other: "Delete {n} invitations for good?",
  },
  deleteText: {
    one: "Its link never works again; its notes and sessions stay.",
    other: "Their links never work again; their notes and sessions stay.",
  },
  deleteOk: { one: "Delete {n} invitation", other: "Delete {n} invitations" },
  sessions: "Sessions",
  oneInvitation: "Showing one invitation: {name}.",
  unknownInvitation: "this key",
  withNotes: { one: "{n} note", other: "{n} notes" },
  withoutNote: { one: "{n} session without a note", other: "{n} sessions without a note" },
  noNoteHere: "No note from this invitation.",
  clearInvite: "Show every note",
  someFailed: { one: "{n} was not done. Try again.", other: "{n} were not done. Try again." },
  errors: {
    name: "A name is needed.",
    note: "The note is too long: 200 characters at most.",
    variant: "That variant is not available.",
    invalid: "The server could not read the form. Try again.",
    failed: "The request failed. No invitation was made.",
  },
  /** The one-line answer of the folded section and of the status block. `{n}` is a count. */
  summary: {
    none: "No invitations yet",
    invited: "{n} invited",
    created: "{n} not opened",
    opened: "{n} opened without a note",
    feedback: "{n} answered",
    revoked: "{n} revoked",
  },
  revokeTitle: "Revoke this link?",
  revokeText: "The link for {name} stops working. The invitation and its notes stay here.",
  revokeOk: "Revoke link",
  revokeFailed: "Could not revoke the link. Try again.",
} as const

/**
 * The words of the status block and of the folded sections' summaries. English only. The script
 * gets the `fresh` and `lines` parts as JSON, so what it writes after the page loads reads like
 * what the server rendered. `{n}` is a count, `{since}` a time.
 */
export const STATUS_WORDS = {
  heading: "Status",
  labels: {
    new: "New",
    variants: "Variants",
    people: "People",
    devices: "Devices",
    invitations: "Invitations",
  },
  variants: {
    noNotes: "Nobody rated a variant yet",
    noVotes: "No favourite named yet",
    most: "Most favourite votes",
    each: "each",
    of: "{n} of {total}",
    five: "{n} of {total} variants have five ratings",
  },
  people: {
    noNotes: "No notes yet",
    noFlags: "No note carries a flag",
    carry: "{n} of {total} notes carry a flag",
  },
  devices: {
    noSessions: "No sessions yet",
    noneRecorded: "No session recorded an environment",
    known: { one: "{n} known environment", other: "{n} known environments" },
    quickScans: "quick scans on {list}",
    recordedNone: { one: "{n} session recorded none", other: "{n} sessions recorded none" },
  },
  fresh: {
    first: "First visit on this device: nothing is marked as new",
    nothing: "Nothing new since {since}",
    since: "{parts} since {since}",
    notes: { one: "{n} new note", other: "{n} new notes" },
    sessions: {
      one: "{n} new session without a note",
      other: "{n} new sessions without a note",
    },
    invites: { one: "{n} invitation opened", other: "{n} invitations opened" },
    and: "and",
    heading: "{n} new",
    marker: "new",
  },
} as const
