// Copy for the temporary testing layer.
// English is written for the coherent testing UI (#180).
// Polish that Jan wrote on 23 Nov 2026 is kept where the sentence is still true.
// Polish that this pass changed is a draft for him: he writes Polish UI copy.
// The welcome (modal and phone sheet) is his, EN and PL, from his 14 Dec 2026 prototype.
// The page's own strings stay in i18n/ui.ts. Nothing here is a claim about the work.
// The form's questions, scale anchors, personas and reason tags are not here: they are
// read from testing/config.ts, the single source of that wording.

import type { CopyId } from "../../testing/config.ts"

export type TestingLang = "pl" | "en"

export interface TestingPhrases {
  barLabel: string
  /** Accessible name: this switch is the form, not the page. */
  langLabel: string
  /** The short visible label beside the segmented control. */
  formLang: string
  title: string
  titleNamed: (name: string) => string
  /** Quiet line in the welcome's title bar. */
  eyebrow: string
  beforeLabel: string
  /** `{EN}` is drawn as the page-language badge. */
  beforeNote: string
  /** The welcome's first line: what feedback is wanted, and that praise is not it. */
  antiPraise: string
  /** The welcome asks who is reading. The options come from the config's personas. */
  personaLabel: string
  waysLabel: string
  quickTitle: string
  quickTime: string
  quickBody: string
  comparativeTitle: string
  comparativeTime: string
  comparativeBody: string
  /** One line under the welcome. The full sentence is `stored`, on About. */
  privacy: string
  /** The disclosure under the welcome that opens the details of what is recorded. */
  environmentMore: string
  /** The small heading of the device and place block, on About. */
  environmentTitle: string
  /** What is recorded of the device and the place, and why. Never the IP address. */
  environmentBody: string
  /** The label of the switch that turns recording the device and place on or off. */
  environmentSwitch: string
  /** Shown under the switch while it is off. */
  environmentOff: string
  /** Leaves the welcome. It does not return in this browser. */
  start: string
  howLabel: string
  notesLabel: string
  reachLabel: string
  reach: readonly string[]
  /** Returns from About to the form. */
  back: string
  stored: string
  nameLabel: string
  namePlaceholder: string
  changeName: string
  feedback: string
  /** Folds the panel back into the feedback button. */
  fold: string
  /** Accessible name of the panel's reference control. The view itself is a later issue. */
  about: string
  move: string
  /** Accessible name of hide. The toast says how the button comes back. */
  hide: string
  /** The toast once the button is hidden for this visit. */
  hiddenNote: string
  /** Welcome: the lock, and when feedback appears. */
  endLabel: string
  endNote: string
  /** The achievement card. English is fixed; Polish is a draft for Jan. */
  achieved: string
  achievedTitle: string
  achievedNote: string
  sentMark: string
  variantSentence: (id: CopyId) => string
  /** The one line that says the scales refer to the variant from the link, not the one on screen. */
  ratedSentence: (id: CopyId) => string
  versionName: (id: CopyId) => string
  requiredScores: string
  /** Quiet note beside a question the tester may skip. */
  optional: string
  /** Placeholder inside the "other" chip once it is the field. Draft for Jan. */
  personaOtherPlaceholder: string
  signed: (name: string) => string
  /** Visible word in "Signed: Ada · change". */
  changeSignature: string
  /** Accessible name of that control. */
  changeSignatureLabel: string
  send: string
  missingScores: string
  missingFavorite: string
  sendFailed: string
  thanks: string
  thanksNamed: (name: string) => string
  /** The control on the thank-you state. Opens a fresh note. */
  another: string
}

/**
 * A duration that stays with its title: a non-breaking space before the minute
 * figure, and before "min", so neither wraps onto the next line.
 */
export function withMinuteSpace(time: string): string {
  const glued = time.replaceAll(" ", "\u00A0")
  return glued.startsWith("\u00A0") ? glued : `\u00A0${glued}`
}

const versionEn = (id: CopyId): string =>
  id === "" ? "The default" : `Version ${id.toUpperCase()}`
const versionPl = (id: CopyId): string =>
  id === "" ? "Wersja domyślna" : `Wersja ${id.toUpperCase()}`

export const testingCopy: Record<TestingLang, TestingPhrases> = {
  en: {
    barLabel: "Page testing",
    langLabel: "Form language, not the page",
    formLang: "Form",
    title: "Thanks for testing.",
    titleNamed: (name) => `Hi ${name}, thanks for testing.`,
    eyebrow: "strm.dev redesign",
    beforeLabel: "Before you start",
    beforeNote:
      "Both English and Polish versions of the site are live, though I'm currently focusing on the {EN} copy – that's the one I'd most love your take on.",
    antiPraise:
      "Imagine you don't know me and just landed here for the first time. I'm not looking for praise – honest notes on anything that feels unclear, dull, or wouldn't convince you to reach out are what help most.",
    personaLabel: "Who you are",
    waysLabel: "Two ways to test",
    quickTitle: "Quick",
    quickTime: "2–3 min",
    quickBody: "Read the page as it is. Judge the look and how easy it is to read.",
    comparativeTitle: "Comparative",
    comparativeTime: "5–7 min",
    comparativeBody:
      "Switch between the available text versions in the menu at the bottom (three different ones are available right now – I'll pick the best one after gathering feedback) and tell which one sounds best.",
    privacy:
      "Your notes – and general details of the device and place you read from – are used only to improve this site.",
    environmentMore: "What I record",
    environmentTitle: "Your device and place",
    environmentBody:
      "I record the type of device, the system and browser with their versions, the screen size, and the country, city and network you connect from – never your IP address. It tells me whether the site shows correctly on different devices, and whether something breaks under some conditions. None of it is shared.",
    environmentSwitch: "Record my device and place",
    environmentOff: "Off. Only your notes are recorded.",
    start: "Start reading",
    howLabel: "How to test",
    notesLabel: "What happens with your notes",
    reachLabel: "Other ways to reach me",
    reach: [
      "A message on Messenger",
      "An email to jan@strm.dev",
      "A voice note, if that is easier",
    ],
    back: "Back to the form",
    stored:
      "What you send (your name, your notes, how you move through the page and, if you agree, general details of your device and place) is used only to improve this site. If I ever want to use it another way, I will ask you first.",
    nameLabel: "Your name or nickname",
    namePlaceholder: "Your name or nickname",
    changeName: "Not you? Change name",
    feedback: "Leave feedback",
    fold: "Fold into the button",
    about: "About this test",
    move: "Move",
    hide: "Hide until the next visit",
    hiddenNote: "Hidden until the next visit. Reload the page to bring it back.",
    endLabel: "Once you've viewed the page",
    endNote:
      "At the bottom of the page, a feedback button will appear – click it to leave your notes. If you close it, it will come back when you reload the page.",
    achieved: "Achievement unlocked",
    achievedTitle: "You made it to the very end!",
    achievedNote: "Feedback is open. Tell me everything.",
    sentMark: "Sent",
    variantSentence: (id) =>
      id === ""
        ? "You are reading the default version of the text."
        : `You are reading version ${id.toUpperCase()} of the text.`,
    versionName: versionEn,
    ratedSentence: (id) =>
      `The scores are about ${id === "" ? "the default version" : `version ${id.toUpperCase()}`}, the one you started with.`,
    requiredScores: "The three scores are required.",
    optional: "Optional",
    // Draft for Jan.
    personaOtherPlaceholder: "What I do…",
    signed: (name) => `Signed: ${name}`,
    changeSignature: "change",
    changeSignatureLabel: "Change the signature",
    send: "Send the note",
    missingScores: "Choose a score on each of the three scales.",
    missingFavorite: "Choose which version you prefer.",
    sendFailed: "That didn't send. Try again in a moment.",
    thanks: "Thanks. You can leave another note.",
    thanksNamed: (name) => `Thanks, ${name}. You can leave another note.`,
    another: "Leave another note",
  },
  pl: {
    barLabel: "Panel testowy strony",
    // Draft for Jan. His line was "Język formularza".
    langLabel: "Język formularza, nie strony",
    // Draft for Jan.
    formLang: "Formularz",
    // Draft for Jan. Replaces "To szkic mojej nowej strony."
    title: "Dzięki za sprawdzenie strony.",
    titleNamed: (name) => `Hej ${name}! Dzięki, że tu jesteś.`,
    eyebrow: "Redesign strm.dev",
    beforeLabel: "Zanim zaczniesz",
    beforeNote:
      "Strona ma już polską i angielską wersję, ale szlifuję teraz przede wszystkim teksty {EN} i to na ich ocenie najbardziej mi zależy.",
    antiPraise:
      "Wyobraź sobie, że mnie nie znasz i trafiasz tu pierwszy raz. Nie szukam pochwał – najbardziej pomogą mi szczere uwagi, gdzie coś jest niejasne, nudne albo nie przekonałoby Cię do napisania.",
    personaLabel: "Kim jesteś",
    waysLabel: "Dwa sposoby testowania",
    quickTitle: "Szybki",
    quickTime: "2–3 min",
    quickBody:
      "Przejrzyj stronę tak, jak się otworzyła. Daj znać, jak wygląda i czy dobrze się ją czyta.",
    comparativeTitle: "Porównawczy",
    comparativeTime: "5–7 min",
    comparativeBody:
      "Przeklikaj dostępne wersje tekstu w menu na dole (obecnie dostępne są trzy różne, po zebraniu opinii wybiorę najlepszą) i wskaż, która brzmi najlepiej.",
    // Jan's wording, 17 Dec 2026: "ogólne dane", so it does not read as using the device.
    privacy:
      "Twoje uwagi – a także ogólne dane o urządzeniu i miejscu, z którego czytasz – posłużą wyłącznie do ulepszania tej strony.",
    // Draft for Jan.
    environmentMore: "Co zapisuję",
    // Draft for Jan.
    environmentTitle: "Urządzenie i miejsce",
    // Draft for Jan.
    environmentBody:
      "Zapisuję rodzaj urządzenia, system i przeglądarkę z wersjami, rozmiar ekranu oraz kraj, miasto i sieć, przez którą się łączysz – nigdy adresu IP. Dzięki temu widzę, czy strona wyświetla się poprawnie na różnych urządzeniach i czy w jakichś warunkach coś się psuje. Nikomu tego nie udostępniam.",
    // Draft for Jan.
    environmentSwitch: "Zapisuj urządzenie i miejsce",
    // Draft for Jan.
    environmentOff: "Wyłączone. Zapisuję tylko Twoje uwagi.",
    start: "Ołkidołki",
    // Draft for Jan.
    howLabel: "Jak testować",
    // Draft for Jan.
    notesLabel: "Co się dzieje z Twoimi uwagami",
    // Draft for Jan.
    reachLabel: "Inne sposoby kontaktu",
    // Draft for Jan.
    reach: [
      "Wiadomość na Messengerze",
      "Mail na jan@strm.dev",
      "Notatka głosowa, jeśli tak wygodniej",
    ],
    // Draft for Jan.
    back: "Wróć do formularza",
    // Draft for Jan.
    // Jan's sentence; the clause on the device and place (17 Dec 2026) is a draft for him.
    stored:
      "To, co wyślesz (imię, uwagi, sposób, w jaki przeglądasz stronę, a jeśli się zgodzisz – także ogólne dane o urządzeniu i miejscu), posłuży mi wyłącznie do ulepszania tej strony. Gdybym chciał użyć tego inaczej, najpierw zapytam.",
    nameLabel: "Twoje imię lub ksywka",
    namePlaceholder: "Twoje imię lub ksywka",
    changeName: "To nie Ty? Zmień",
    feedback: "Oceń stronę",
    // Draft for Jan.
    fold: "Zwiń do przycisku",
    // Draft for Jan.
    about: "O tym teście",
    move: "Przesuń",
    // Draft for Jan.
    hide: "Ukryj do następnej wizyty",
    // Draft for Jan.
    hiddenNote: "Ukryte do następnej wizyty. Odśwież stronę, żeby wróciło.",
    endLabel: "Kiedy obejrzysz całą stronę",
    endNote:
      "Na dole strony pojawi się przycisk formularza opinii – kliknij go, żeby przejść do oceny. Jeśli go zamkniesz, powróci po przeładowaniu strony.",
    // Jan, 15 Dec 2026.
    achieved: "Osiągnięcie odblokowane",
    // Jan, 15 Dec 2026.
    achievedTitle: "Koniec trasy. Szacun!",
    // Jan, 15 Dec 2026. The space after the one-letter "w" does not wrap.
    achievedNote: "Teraz Twoja kolej – nie gryź się w\u00A0język.",
    // Draft for Jan.
    sentMark: "Wysłane",
    // Draft for Jan.
    variantSentence: (id) =>
      id === ""
        ? "Czytasz domyślną wersję tekstu."
        : `Czytasz teraz wersję ${id.toUpperCase()} tekstu.`,
    // Draft for Jan.
    versionName: versionPl,
    // Draft for Jan.
    ratedSentence: (id) =>
      `Oceny dotyczą ${id === "" ? "wersji domyślnej" : `wersji ${id.toUpperCase()}`}, od której zaczęła się ta wizyta.`,
    // Draft for Jan.
    requiredScores: "Zaznacz trzy oceny poniżej.",
    optional: "Opcjonalnie",
    // Draft for Jan.
    personaOtherPlaceholder: "Co robię…",
    // Jan's: "{imię} · zmień".
    signed: (name) => name,
    changeSignature: "zmień",
    changeSignatureLabel: "Zmień podpis",
    send: "Wyślij opinię",
    missingScores: "Zaznacz ocenę na wszystkich trzech skalach.",
    // Draft for Jan.
    missingFavorite: "Wybierz wersję, którą wolisz.",
    sendFailed: "Nie udało się wysłać. Spróbuj za chwilę.",
    // Draft for Jan.
    thanks: "Dzięki. Możesz zostawić kolejną opinię.",
    thanksNamed: (name) => `Dzięki, ${name}. Możesz zostawić kolejną opinię.`,
    // Draft for Jan.
    another: "Zostaw kolejną opinię",
  },
}
