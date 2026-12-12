// Copy for the temporary testing layer.
// English is written for the coherent testing UI (#180).
// Polish that Jan wrote on 23 Nov 2026 is kept where the sentence is still true.
// Polish that this pass changed is a draft for him: he writes Polish UI copy.
// The page's own strings stay in i18n/ui.ts. Nothing here is a claim about the work.

import type { CopyId } from "../../testing/schema.ts"

export type TestingLang = "pl" | "en"

export interface TestingPhrases {
  barLabel: string
  /** Accessible name: this switch is the form, not the page. */
  langLabel: string
  /** The short visible label beside the segmented control. */
  formLang: string
  title: string
  titleNamed: (name: string) => string
  honest: string
  language: string
  quick: string
  comparative: string
  respond: string
  stored: string
  dismiss: string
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
  versionName: (id: CopyId) => string
  visuals: string
  visualsLow: string
  visualsHigh: string
  clarity: string
  clarityLow: string
  clarityHigh: string
  tone: string
  toneHint: string
  toneLow: string
  toneHigh: string
  requiredScores: string
  favorite: string
  words: string
  wordsOptional: string
  wordsPlaceholder: string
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

const versionEn = (id: CopyId): string =>
  id === "" ? "The default" : `Version ${id.toUpperCase()}`
const versionPl = (id: CopyId): string =>
  id === "" ? "Wersja domyślna" : `Wersja ${id.toUpperCase()}`

export const testingCopy: Record<TestingLang, TestingPhrases> = {
  en: {
    barLabel: "Page testing",
    langLabel: "Form language, not the page",
    formLang: "Form",
    title: "This is a draft of the new site.",
    titleNamed: (name) => `Hi ${name}! Thanks for being here.`,
    honest:
      "An honest first impression matters, whatever your profession or how technical you are.",
    language:
      "At this stage only the English copy is being worked on: five variants, the default and A to D. The Polish page is still very early, so when you judge the texts, leave the page in English.",
    quick:
      "Quick (1 min): look at the page as it is and judge the visual impression and readability.",
    comparative:
      "Comparative (3 min): switch the five text versions in the menu at the bottom (only one will remain) and say which sounds best.",
    respond:
      "A short note, a Messenger message, an email, or a voice note: any of these is welcome.",
    stored:
      "What you send here (your name, your notes and how you move through the page) is used only to improve this site. If I ever want to use your feedback in any other way, I will tell you and ask for your consent first.",
    dismiss: "Got it",
    nameLabel: "Your name or nickname",
    namePlaceholder: "Your name or nickname",
    changeName: "Not you? Change name",
    feedback: "Leave feedback",
    fold: "Fold into the button",
    about: "About this test",
    move: "Move",
    hide: "Hide until the next visit",
    hiddenNote: "Hidden until the next visit. Reload the page to bring it back.",
    endLabel: "When you reach the end",
    endNote: "Feedback unlocks at the end. Until then nothing gets in your way.",
    achieved: "Achievement unlocked",
    achievedTitle: "You made it to the very end!",
    achievedNote: "Feedback is open. Tell me everything.",
    sentMark: "Sent",
    variantSentence: (id) =>
      id === ""
        ? "You are reading the default version of the text."
        : `You are reading version ${id.toUpperCase()} of the text.`,
    versionName: versionEn,
    visuals: "Visuals & flow",
    visualsLow: "Hard to look at",
    visualsHigh: "Calm and clear",
    clarity: "After scrolling, is it clear what I do?",
    clarityLow: "I still don't know",
    clarityHigh: "Clear straight away",
    tone: "How do the texts read?",
    toneHint: "This is about the English variants.",
    toneLow: "Stiff",
    toneHigh: "Natural",
    requiredScores: "The three scores are required.",
    favorite: "Which version do you prefer?",
    words: "A few words from you",
    wordsOptional: "Optional",
    wordsPlaceholder: "A sentence or two is enough.",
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
    title: "To szkic mojej nowej strony.",
    titleNamed: (name) => `Hej ${name}! Dzięki, że tu jesteś.`,
    honest:
      "Liczy się szczere pierwsze wrażenie – nieważne, czym się zajmujesz i czy patrzysz na to okiem specjalisty, czy zupełnie na luzie.",
    language:
      "Na razie szlifuję tylko angielskie teksty: masz do wyboru pięć wersji (domyślną oraz A–D). Polska wersja strony jest jeszcze w surowym szkicu, więc oceniając treść, zostań przy angielskiej.",
    quick:
      "Wersja szybka (1 min): przejrzyj stronę tak, jak się otworzyła, i daj znać, jak się na nią patrzy i czy wszystko jest czytelne.",
    // Draft for Jan: "w menu u góry" was wrong. The menu sits at the bottom.
    comparative:
      "Wersja porównawcza (3 min): przeklikaj pięć wersji tekstu w menu na dole (finalnie zostanie tylko jedna) i wskaż, która brzmi najlepiej.",
    // Draft for Jan. The welcome no longer names a button the reader has not seen.
    respond:
      "Krótka notatka, wiadomość na Messengerze, mail albo głosówka – każda forma jest tak samo dobra.",
    stored:
      "To, co tu wyślesz – imię, uwagi i to, jak przeglądasz stronę – posłuży mi wyłącznie do ulepszania tej strony. Gdybym chciał wykorzystać Twój feedback w inny sposób, najpierw Cię o tym poinformuję i zapytam o zgodę.",
    dismiss: "Jasne",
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
    // Draft for Jan.
    endLabel: "Kiedy dojdziesz do końca",
    // Draft for Jan.
    endNote: "Formularz odblokuje się na końcu. Do tego czasu nic nie będzie przeszkadzać.",
    // Draft for Jan.
    achieved: "Osiągnięcie odblokowane",
    // Draft for Jan.
    achievedTitle: "Udało się, cała strona przeczytana!",
    // Draft for Jan.
    achievedNote: "Formularz otwarty. Mów śmiało.",
    // Draft for Jan.
    sentMark: "Wysłane",
    // Draft for Jan.
    variantSentence: (id) =>
      id === "" ? "Czytasz domyślną wersję tekstu." : `Czytasz wersję ${id.toUpperCase()} tekstu.`,
    // Draft for Jan.
    versionName: versionPl,
    visuals: "Wygląd i wygoda",
    visualsLow: "Męcząco",
    visualsHigh: "Spokojnie i czytelnie",
    clarity: "Czy po przewinięciu rozumiesz, czym się zajmuję?",
    clarityLow: "Nadal nie wiem",
    clarityHigh: "Wiem od razu",
    tone: "Jak czyta Ci się te teksty?",
    toneHint: "Dotyczy wersji angielskich.",
    toneLow: "Sztucznie",
    toneHigh: "Naturalnie",
    // Draft for Jan.
    requiredScores: "Trzy oceny są wymagane.",
    favorite: "Która wersja najbardziej Ci leży?",
    words: "Kilka słów od siebie",
    // Draft for Jan.
    wordsOptional: "Opcjonalne",
    wordsPlaceholder: "Wystarczy zdanie albo dwa – co przykuło uwagę, a co zgrzyta?",
    // Draft for Jan. His word for the field was "Podpis".
    signed: (name) => `Podpis: ${name}`,
    // Draft for Jan.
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
