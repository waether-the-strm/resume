// Tester identity and the feedback language. Both live in sessionStorage and ignore
// the page language. `?t=` is also the tour's progress (`?stage=2&t=0.5` in
// packages/narrative/src/url.ts), so that value is never read as a name.

import type { CopyId, FeedbackLang } from "../../testing/schema.ts"
import { cleanName } from "../../testing/text.ts"
import type { Memory } from "./active.ts"

export type { Memory }

export const testingKeys = {
  id: "strm.testing.id",
  name: "strm.testing.name",
  lang: "strm.testing.lang",
  welcomed: "strm.testing.welcomed",
  started: "strm.testing.started",
  variant: "strm.testing.variant",
  milestones: "strm.testing.milestones",
  place: "strm.testing.place",
  minimized: "strm.testing.minimized",
} as const

export interface TestingIdentity {
  sessionId: string
  name: string
  lang: FeedbackLang
  welcomed: boolean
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
    lang,
    welcomed: memory.getItem(testingKeys.welcomed) === "1",
  }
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

export interface WidgetPlace {
  x: number
  y: number
}

/** The last place the bar was dropped, or null when it still sits in the corner. */
export function readPlace(memory: Memory): WidgetPlace | null {
  const raw = memory.getItem(testingKeys.place)
  if (!raw) return null
  const match = /^(-?\d{1,5}),(-?\d{1,5})$/.exec(raw)
  if (!match || match[1] === undefined || match[2] === undefined) return null
  return { x: Number(match[1]), y: Number(match[2]) }
}

export function writePlace(memory: Memory, x: number, y: number): void {
  memory.setItem(testingKeys.place, `${Math.round(x)},${Math.round(y)}`)
}

export function readMinimized(memory: Memory): boolean {
  return memory.getItem(testingKeys.minimized) === "1"
}

export function writeMinimized(memory: Memory, minimized: boolean): void {
  memory.setItem(testingKeys.minimized, minimized ? "1" : "0")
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
