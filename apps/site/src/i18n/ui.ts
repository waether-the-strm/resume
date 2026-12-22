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
  // Draft for Jan. The section is built only on previews; these say what it will hold.
  "work.note": "This part is still being built. It will show examples of my work and projects.",
  "work.placeholder.title": "Example",
  "work.placeholder.text": "A project goes here, with what I did and why.",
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
  // The tldr link under the rail's arrows (#235): its visible label, and its accessible name.
  "rail.tldr": "tldr · about me & contact",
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
  "blob.motion": "motion",
  "blob.language": "language",
  // Temporary (#163): the copy-variant switch. It goes away when one version is chosen.
  "blob.copy": "copy",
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
  // Draft for Jan.
  "work.note": "Ta część jest jeszcze w budowie. Pokażę tu przykłady mojej pracy i projektów.",
  "work.placeholder.title": "Przykład",
  "work.placeholder.text": "Tu będzie projekt: co zrobiłem i dlaczego.",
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
  // DRAFT for Jan: English repeated until the Polish is written.
  "rail.tldr": "tldr · about me & contact",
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
  "blob.motion": "motion",
  "blob.language": "language",
  // DRAFT for Jan: English repeated until the Polish is written.
  "blob.copy": "copy",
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
