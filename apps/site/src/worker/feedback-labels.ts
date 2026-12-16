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
  nameLabel: "Name",
  noteLabel: "Note, optional",
  noteHint: "Who they are, where the link went. 200 characters at most.",
  variantLabel: "Variant",
  autoPrefix: "Auto, next is ",
  create: "Create invitation",
  split: "Testers per variant",
  next: "Next variant",
  open: "open",
  linkFor: "Link for {name}",
  copy: "Copy",
  copyLink: "Copy link",
  copied: "Copied.",
  copyFailed: "Select the link and copy it.",
  revoke: "Revoke",
  seeNote: "See the note",
  created: "Created",
  firstOpened: "First opened",
  lastOpened: "Last opened",
  feedback: "Feedback",
  unknownTime: "unknown time",
  status: {
    created: "created",
    opened: "opened",
    feedback: "feedback",
    revoked: "revoked",
  },
  filters: {
    all: "All",
    pending: "No feedback yet",
    feedback: "Feedback",
    revoked: "Revoked",
  },
  errors: {
    name: "A name is needed.",
    note: "The note is too long: 200 characters at most.",
    variant: "That variant is not available.",
    invalid: "The server could not read the form. Try again.",
    failed: "The request failed. No invitation was made.",
  },
  revokeTitle: "Revoke this link?",
  revokeText: "The link for {name} stops working. The invitation and its notes stay here.",
  revokeOk: "Revoke link",
  revokeFailed: "Could not revoke the link. Try again.",
} as const
