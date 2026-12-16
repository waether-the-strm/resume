// Tester identity and the feedback language. Both live in sessionStorage and ignore
// the page language. `?t=` is also the tour's progress (`?stage=2&t=0.5` in
// packages/narrative/src/url.ts), so that value is never read as a name.

import { cleanName, type FeedbackLang } from "@strm/feedback"
import { feedbackConfig, type CopyId, type PersonaId } from "../../testing/config.ts"
import { readKey } from "../../lib/invite-key.ts"
import { activeKeys, type Memory } from "./active.ts"

function parsePlace(raw: string | null): WidgetPlace | null {
  if (!raw) return null
  const match = /^(-?\d{1,5}),(-?\d{1,5})$/.exec(raw)
  if (!match || match[1] === undefined || match[2] === undefined) return null
  return { x: Number(match[1]), y: Number(match[2]) }
}

export type { Memory }

export const testingKeys = {
  id: "strm.testing.id",
  name: "strm.testing.name",
  /** The invitation key of the tester's link (#291), from `?k=`. Sent with the events. */
  invite: activeKeys.invite,
  lang: "strm.testing.lang",
  welcomed: "strm.testing.welcomed",
  /** Set once the reader has reached the end. Lives in localStorage with `welcomed`. */
  unlocked: "strm.testing.unlocked",
  started: "strm.testing.started",
  /** Epoch ms of the first testing hit in this tab. Elapsed time is measured from here. */
  startedAt: "strm.testing.startedAt",
  variant: "strm.testing.variant",
  /** The variant the tester is asked to rate. Fixed on the first hit; `-` is the default. */
  rated: "strm.testing.rated",
  /** Who the tester said they are, in the welcome. Absent until they tap one. */
  persona: "strm.testing.persona",
  /** The short phrase typed when the persona is "other". */
  personaNote: "strm.testing.personaNote",
  milestones: "strm.testing.milestones",
  place: "strm.testing.place",
  // Which copy variants this session has actually shown. The single `variant` key
  // stays the last one (watch.ts); this set is only for the "which version" question.
  seen: "strm.testing.seen",
  // Where the feedback panel was dropped. The bar keeps `place`.
  panel: "strm.testing.panel",
  // The size of that panel, so a later visit clamps the same rectangle.
  panelBox: "strm.testing.panel-box",
} as const

export interface TestingIdentity {
  sessionId: string
  name: string
  /** The invitation key, or "" when the link carried none (a preview, a local build). */
  invite: string
  lang: FeedbackLang
  welcomed: boolean
  /** The variant the link assigned for rating. Does not follow the reader's switching. */
  rated: CopyId
  /** "" until the welcome's one tap. */
  persona: PersonaId | ""
}

export function readIdentity(
  search: string,
  memory: Memory,
  createId: () => string
): TestingIdentity {
  const named = testerFromSearch(search)
  let name = memory.getItem(testingKeys.name) ?? ""
  if (named !== null) {
    name = named
    memory.setItem(testingKeys.name, name)
  }

  let invite = readKey(memory.getItem(testingKeys.invite))
  const keyed = inviteFromSearch(search)
  if (keyed !== "") {
    invite = keyed
    memory.setItem(testingKeys.invite, invite)
  }

  let lang = asLang(memory.getItem(testingKeys.lang)) ?? "en"
  const fromUrl = langFromSearch(search)
  if (fromUrl) {
    lang = fromUrl
    memory.setItem(testingKeys.lang, lang)
  }

  let sessionId = memory.getItem(testingKeys.id)
  if (!sessionId || !/^[A-Za-z0-9._:-]{8,80}$/.test(sessionId)) {
    sessionId = createId()
    memory.setItem(testingKeys.id, sessionId)
  }

  return {
    sessionId,
    name,
    invite,
    lang,
    welcomed: memory.getItem(testingKeys.welcomed) === "1",
    rated: readRated(memory, search),
    persona: readPersona(memory),
  }
}

/**
 * The variant to rate. The first testing address of the session decides it (`?copy=` in
 * the tester's link; none means the default) and it is stored, so switching variants on
 * the 3-minute path, or a reload on another one, never changes what the scales refer to.
 * TODO(#259): the link generator that hands out balanced `?copy=` values lives in the
 * review page, not here.
 */
export function readRated(memory: Memory, search: string): CopyId {
  const stored = memory.getItem(testingKeys.rated)
  if (stored !== null) {
    const id = stored === "-" ? "" : stored
    if (isCopyId(id)) return id
  }
  const rated = copyVariant(search)
  memory.setItem(testingKeys.rated, rated === "" ? "-" : rated)
  return rated
}

export function readPersona(memory: Memory): PersonaId | "" {
  const stored = memory.getItem(testingKeys.persona)
  return isPersona(stored) ? stored : ""
}

export function writePersona(memory: Memory, persona: PersonaId): void {
  memory.setItem(testingKeys.persona, persona)
}

const PERSONA_NOTE_MAX = 80

export function readPersonaNote(memory: Memory): string {
  return cleanName(memory.getItem(testingKeys.personaNote) ?? "")
}

export function writePersonaNote(memory: Memory, note: string): void {
  memory.setItem(testingKeys.personaNote, cleanName(note).slice(0, PERSONA_NOTE_MAX))
}

export function isPersona(value: string | null): value is PersonaId {
  return feedbackConfig.personas.some((persona) => persona.id === value)
}

function isCopyId(value: string): value is CopyId {
  return feedbackConfig.variants.ids.some((id) => id === value)
}

export function writeName(memory: Memory, name: string): void {
  memory.setItem(testingKeys.name, cleanName(name))
}

export function writeLang(memory: Memory, lang: FeedbackLang): void {
  memory.setItem(testingKeys.lang, lang)
}

export function writeWelcomed(memory: Memory, welcomed: boolean): void {
  memory.setItem(testingKeys.welcomed, welcomed ? "1" : "0")
}

export function readUnlocked(memory: Memory): boolean {
  return memory.getItem(testingKeys.unlocked) === "1"
}

export function writeUnlocked(memory: Memory, unlocked: boolean): void {
  memory.setItem(testingKeys.unlocked, unlocked ? "1" : "0")
}

export interface WidgetPlace {
  x: number
  y: number
}

/**
 * The last place the feedback button was dropped, or null when it still sits clear of
 * the blob and the rail. The layer stores this in localStorage so a later visit keeps it.
 */
export function readPlace(memory: Memory): WidgetPlace | null {
  return parsePlace(memory.getItem(testingKeys.place))
}

export function writePlace(memory: Memory, x: number, y: number): void {
  memory.setItem(testingKeys.place, `${Math.round(x)},${Math.round(y)}`)
}

/**
 * The last place the feedback panel was dropped, or null when it still opens beside the
 * button. The layer stores this in localStorage, apart from the button.
 */
export function readPanelPlace(memory: Memory): WidgetPlace | null {
  return parsePlace(memory.getItem(testingKeys.panel))
}

export function writePanelPlace(memory: Memory, x: number, y: number): void {
  memory.setItem(testingKeys.panel, `${Math.round(x)},${Math.round(y)}`)
}

/** The size of the panel when it was dropped, so a later visit clamps the same rectangle. */
export function readPanelBox(memory: Memory): { w: number; h: number } | null {
  const match = /^(\d{1,5}),(\d{1,5})$/.exec(memory.getItem(testingKeys.panelBox) ?? "")
  if (!match || match[1] === undefined || match[2] === undefined) return null
  return { w: Number(match[1]), h: Number(match[2]) }
}

export function writePanelBox(memory: Memory, w: number, h: number): void {
  memory.setItem(testingKeys.panelBox, `${Math.round(w)},${Math.round(h)}`)
}

/**
 * Copy variants this session has shown, in first-seen order.
 * The default variant is stored as `-`, because the id itself is an empty string.
 */
export function readSeen(memory: Memory): CopyId[] {
  const raw = memory.getItem(testingKeys.seen)
  if (!raw) return []
  const seen: CopyId[] = []
  for (const part of raw.split(",")) {
    const id = part === "-" ? "" : part
    if ((id === "" || id === "a" || id === "b" || id === "c" || id === "d") && !seen.includes(id)) {
      seen.push(id)
    }
  }
  return seen
}

/** Records `id` if it is new and returns every variant seen so far. */
export function rememberSeen(memory: Memory, id: CopyId): CopyId[] {
  const seen = readSeen(memory)
  if (!seen.includes(id)) {
    seen.push(id)
    memory.setItem(testingKeys.seen, seen.map((item) => (item === "" ? "-" : item)).join(","))
  }
  return seen
}

/** The "which version" question applies only after a second variant was on screen. */
export function asksFavorite(seen: readonly CopyId[]): boolean {
  return seen.length > 1
}

/**
 * The name from the URL, or null when the URL does not set one.
 * Only `tester`: `t` belongs to the tour's links (`?stage=2&t=0.5`).
 */
export function testerFromSearch(search: string): string | null {
  const params = new URLSearchParams(search)
  if (params.has("tester")) return cleanName(params.get("tester") ?? "")
  return null
}

/** The invitation key from the URL (`k`), upper-cased; "" when there is none or it is malformed. */
export function inviteFromSearch(search: string): string {
  return readKey(new URLSearchParams(search).get("k"))
}

/**
 * The way back (ADR 0015): a clean query string with only `tester`, `k` and `copy`, each when
 * present, e.g. `tester=Ada&k=7KQ2MX&copy=b`. "" without a key. The cover sends a browser that
 * remembers it to `/t/?` plus this.
 */
export function wayBackQuery(identity: Pick<TestingIdentity, "name" | "invite" | "rated">): string {
  if (identity.invite === "") return ""
  const params = new URLSearchParams()
  if (identity.name !== "") params.set("tester", identity.name)
  params.set("k", identity.invite)
  if (identity.rated !== "") params.set("copy", identity.rated)
  return params.toString()
}

/** `feedbackLang` wins over the `fl` alias. Anything else is ignored. */
export function langFromSearch(search: string): FeedbackLang | null {
  const params = new URLSearchParams(search)
  return asLang(params.get("feedbackLang")) ?? asLang(params.get("fl"))
}

export function copyVariant(search: string): CopyId {
  const value = new URLSearchParams(search).get("copy")
  if (value === "a" || value === "b" || value === "c" || value === "d") return value
  return ""
}

export function replaceQuery(href: string, mutate: (params: URLSearchParams) => void): string {
  const url = new URL(href, "https://strm.dev")
  mutate(url.searchParams)
  return `${url.pathname}${url.search}${url.hash}`
}

function asLang(value: string | null): FeedbackLang | null {
  if (value === "pl" || value === "en") return value
  return null
}
