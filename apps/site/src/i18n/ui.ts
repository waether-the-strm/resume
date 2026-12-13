// Interface strings. English is the source: its shape is the type every other locale must
// satisfy, so a missing key is a type error and fails the build.
import type { Locale } from "./locales"

const en = {
  "site.title": "Jan Mirecki, design engineer",
  "site.description":
    "Jan Mirecki, design engineer in Oslo. 15 years designing for the web, 11 years building it.",
  // Alt text for the share image. The same words as the site title; Jan rewrites
  // the image and this line together. The image is a proposal, not a final look.
  "share.alt": "Jan Mirecki, design engineer",
  "nav.skip": "Skip to the card",
  "nav.paths": "Ways in",
  "nav.language": "Language",
  "work.heading": "Selected work",
  "notFound.title": "Page not found",
  "notFound.lead": "This address is not a page.",
  "notFound.home": "Back to the start",
  // CV chrome. The page is not translated: /pl/cv reuses these English strings.
  "cv.nav": "Page",
  "cv.back": "← Back",
  "cv.download": "Download PDF",
  "cv.live": "live",
  // The rail (#34). The prototype's names for the nav and the two arrows (v0.16.0).
  "rail.label": "Tour steps",
  "rail.previous": "previous stop",
  "rail.next": "next stop",
  // The tldr link under the rail's arrows (#235): the words of its hover label.
  "rail.tldr": "tldr · about me & contact",
  // The arrow keys beside the blob (#235).
  "keys.label": "Steps",
  "keys.up": "Previous step",
  "keys.down": "Next step",
  // The blob (#35). `tldr` is the word Jan chose. The accessible name contains it and
  // says where the link goes.
  "blob.landmark": "Where you are, and a few controls",
  "blob.sound": "sound",
  "blob.on": "on",
  "blob.off": "off",
  "blob.start": "the start",
  "blob.work": "the work",
  "blob.cv": "the CV",
  "blob.pdf": "the PDF",
  // The settings (#127, ADR 0012): a row that unfolds a strip. Lower case, like
  // the rest of the blob; the footer's switch keeps its own capitalised words.
  "blob.settings": "settings",
  "blob.theme": "theme",
  "blob.theme.system": "system",
  "blob.theme.light": "light",
  "blob.theme.dark": "dark",
  "blob.language": "language",
  // Temporary (#163): the copy-variant switch. It goes away when one version is chosen.
  "blob.copy": "copy",
  "blob.tldr.long": "tldr, go to the card",
  // The name row. The name is a fact; the role and the city are the words the card
  // already keeps in English.
  "blob.name": "Jan Mirecki",
  "blob.signature": " · design engineer · Oslo",
}

export type UiKey = keyof typeof en

const pl: Record<UiKey, string> = {
  "site.title": "Jan Mirecki, design engineer",
  "site.description":
    "Jan Mirecki, design engineer z Oslo. 15 lat projektowania dla sieci, 11 lat jej budowania.",
  // DRAFT for Jan: English repeated until the Polish is written.
  "share.alt": "Jan Mirecki, design engineer",
  "nav.skip": "Przejdź do wizytówki",
  "nav.paths": "Wejścia",
  "nav.language": "Język",
  // DRAFT for Jan: English repeated until the Polish is written.
  "work.heading": "Wybrane prace",
  "notFound.title": "Nie ma takiej strony",
  "notFound.lead": "Pod tym adresem nie ma strony.",
  "notFound.home": "Wróć na początek",
  // Untranslated: the CV page falls back to English.
  "cv.nav": "Page",
  "cv.back": "← Back",
  "cv.download": "Download PDF",
  "cv.live": "live",
  // DRAFT for Jan: the prototype's English, repeated until the Polish is written.
  "rail.label": "Tour steps",
  "rail.previous": "previous stop",
  "rail.next": "next stop",
  // DRAFT for Jan: the tldr hover label and the names of the arrow keys (#235).
  "rail.tldr": "tldr · o mnie i kontakt",
  "keys.label": "Kroki",
  "keys.up": "Poprzedni krok",
  "keys.down": "Następny krok",
  // The blob. Visible words stay the prototype's English until Jan writes them.
  "blob.landmark": "Where you are, and a few controls",
  "blob.sound": "sound",
  "blob.on": "on",
  "blob.off": "off",
  "blob.start": "the start",
  "blob.work": "the work",
  "blob.cv": "the CV",
  "blob.pdf": "the PDF",
  "blob.settings": "settings",
  "blob.theme": "theme",
  "blob.theme.system": "system",
  "blob.theme.light": "light",
  "blob.theme.dark": "dark",
  "blob.language": "language",
  // DRAFT for Jan: English repeated until the Polish is written.
  "blob.copy": "copy",
  // DRAFT for Jan: the accessible name. The visible text stays "tldr". The rest reuses
  // `nav.skip` ("Przejdź do wizytówki"), so the name says where the link goes.
  "blob.tldr.long": "tldr, przejdź do wizytówki",
  // The same words as English. The card keeps "design engineer" and "Oslo"; Jan rewrites
  // them if he wants them in Polish.
  "blob.name": "Jan Mirecki",
  "blob.signature": " · design engineer · Oslo",
}

// Not launched: Norwegian reuses English until its copy is written. Listed here on purpose,
// so the fallback is visible in the source and not silent.
const dictionaries: Record<Locale, Record<UiKey, string>> = { en, pl, no: en }

export function t(locale: Locale, key: UiKey): string {
  return dictionaries[locale][key]
}
