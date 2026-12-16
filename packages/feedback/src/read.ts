// Small readers shared by both schema versions. Each returns null for anything it does not
// accept; nothing is coerced.

import type { FeedbackLang } from "./config.ts"

export type ThemeName = "light" | "dark" | "system"

export interface Viewport {
  w: number
  h: number
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function readId(value: unknown): string | null {
  if (typeof value !== "string" || !/^[A-Za-z0-9._:-]{8,80}$/.test(value)) return null
  return value
}

export function readInt(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null
  if (value < min || value > max) return null
  return value
}

export function readText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim()
  if (cleaned.length > max) return null
  return cleaned
}

export function readPageLang(value: unknown): string | null {
  if (typeof value !== "string" || !/^[a-z]{2}(-[A-Za-z0-9]{2,8})?$/.test(value)) return null
  return value
}

export function readLang(value: unknown): FeedbackLang | null {
  if (value === "pl" || value === "en") return value
  return null
}

export function readTheme(value: unknown): ThemeName | null {
  if (value === "light" || value === "dark" || value === "system") return value
  return null
}

export function readViewport(value: unknown): Viewport | null {
  if (!isRecord(value)) return null
  const w = readInt(value.w, 0, 10_000)
  const h = readInt(value.h, 0, 10_000)
  if (w === null || h === null) return null
  return { w, h }
}

/** A value that must be one of the ids a config lists. */
export function readOneOf(value: unknown, allowed: readonly string[]): string | null {
  return typeof value === "string" && allowed.includes(value) ? value : null
}

/**
 * An optional key that a link carries. Absent on events stored before the field existed, so
 * `undefined` is "". A value that is not a string matching `pattern` is also "": a bad key
 * never rejects the event that carries it.
 */
export function readOptionalKey(value: unknown, pattern: RegExp): string {
  return typeof value === "string" && pattern.test(value) ? value : ""
}
