import type { Locale } from "../i18n/locales"

/**
 * The share card. 1200×630 is the size issue #144 asks for, the usual Open Graph
 * large image. It is not a measurement and not a number from the prototype.
 * `tests/share-image.ts` draws `public/share/<locale>.png` at this size, from the
 * sources in `tests/share-art/` (issue #156). One file per launched language.
 */
export const shareWidth = 1200
export const shareHeight = 630

/** Norwegian has no image of its own until that language is launched. */
export function shareLocale(locale: Locale): "en" | "pl" {
  return locale === "pl" ? "pl" : "en"
}

/**
 * The first ten hex digits of each file's SHA-256, put in the address as `?v=`. Platforms keep a
 * picture per address (Facebook for weeks), so a card redrawn under the same name kept showing
 * the old one beside the new (Jan, 19 Dec 2026, after `v2.0.2`). A new picture is a new address.
 * `tests/share-image.ts` prints these after a redraw; `share.test.ts` fails when they are stale.
 */
export const shareVersion = { en: "b4116c9c2b", pl: "1f58be01f5" } as const

/** The file, without the version. */
export function shareFilePath(locale: Locale): string {
  return `/share/${shareLocale(locale)}.png`
}

export function shareImagePath(locale: Locale): string {
  return `${shareFilePath(locale)}?v=${shareVersion[shareLocale(locale)]}`
}
