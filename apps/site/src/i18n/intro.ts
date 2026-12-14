// The opening question (#236): three lines, in the language of the page. Read by the intro's own
// module (scripts/intro.ts), which is fetched only where the intro plays, so the words are not in
// the page's document or its script. English is Jan's; the other languages are drafts for him.
import type { Locale } from "./locales"

const en = {
  question: "How to build a website?",
  stars: "There may be as many ways as there are stars in the sky.",
  invite: "Scroll to the end, and I'll show you how we could build one together.",
}

const pl: typeof en = {
  // DRAFT for Jan.
  question: "Jak zbudować stronę internetową?",
  stars: "Sposobów jest być może tyle, ile gwiazd na niebie.",
  invite: "Przewiń do końca, a pokażę Ci, jak moglibyśmy zrobić to razem.",
}

// Not launched: Norwegian reuses English until its copy is written.
const lines: Record<Locale, typeof en> = { en, pl, no: en }

export const introCopy = (locale: string): typeof en => lines[locale as Locale] ?? en
