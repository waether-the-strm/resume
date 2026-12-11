import { buildStage, launchedLocales } from "../lib/stage.ts"

// Three languages in the structure. Which are launched depends on the stage of the build
// (lib/stage.ts, ADR 0013): production is English, previews and local builds add Polish.
// Norwegian follows after v2.0.0.
export const locales = ["en", "pl", "no"] as const
export type Locale = (typeof locales)[number]

export const defaultLocale: Locale = "en"
export const launched: readonly Locale[] = launchedLocales(buildStage())

/** The launched languages that live under a prefix (`/pl/`): the routes of `pages/[locale]`. */
export const prefixedLaunched: readonly Locale[] = launched.filter((l) => l !== defaultLocale)

export const localeNames: Record<Locale, string> = {
  en: "English",
  pl: "Polski",
  no: "Norsk",
}

/** The path of a page in a locale. English lives at the root. */
export function localePath(locale: Locale, path = "/"): string {
  const clean = path.startsWith("/") ? path : `/${path}`
  return locale === defaultLocale ? clean : `/${locale}${clean === "/" ? "/" : clean}`
}
