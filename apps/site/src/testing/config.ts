// The site's feedback config: the one place that names this project's copy variants,
// scroll milestones, scales and languages. @strm/feedback holds none of it.
//
// This file is the single source of the form's wording: the form reads its questions,
// scale anchors, personas and reason tags from here, in both languages (the layer's own
// copy.ts holds only the chrome around them). English is Jan's from #256 and #257;
// the Polish is a draft for him, except the personas' and the welcome's, which are his. Follow-ups stay empty until F3; a v2 event naming an id
// the config does not list is rejected by the Worker.

import { defineFeedbackConfig, type Localized } from "@strm/feedback"

// Each scale's question is its label too; written once.
const clarityPrompt: Localized = {
  en: "Do you know what I do, and what you'd come to me for?",
  pl: "Czy wiadomo już, czym się zajmuję i z czym można do mnie przyjść?",
}
const levelPrompt: Localized = {
  en: "How senior does this feel?",
  pl: "Jak bardzo seniorsko to wygląda?",
}
const convictionPrompt: Localized = {
  en: "Would you want to work with me?",
  pl: "Czy chcesz ze mną pracować?",
}

export const feedbackConfig = defineFeedbackConfig({
  project: "strm.dev",
  languages: ["en", "pl"],
  defaultLanguage: "en",
  languageParam: "fl",
  variants: {
    // "" is the default copy; a to d are the English drafts. "one" is "only saw one".
    ids: ["", "a", "b", "c", "d"],
    favorites: ["one", "", "a", "b", "c", "d"],
  },
  milestones: ["equation", "words", "structure", "look", "card", "work", "depth"],
  scales: [
    {
      id: "clarity",
      label: clarityPrompt,
      anchors: {
        low: { en: "Still guessing", pl: "Nadal zgaduję" },
        high: { en: "Crystal clear", pl: "Jasne jak słońce" },
      },
      min: 1,
      max: 5,
    },
    {
      id: "level",
      label: levelPrompt,
      anchors: {
        low: { en: "Someone who executes", pl: "Ktoś, kto wykonuje" },
        high: { en: "Someone who shapes the product", pl: "Ktoś, kto kształtuje produkt" },
      },
      min: 1,
      max: 5,
    },
    {
      id: "conviction",
      label: convictionPrompt,
      anchors: {
        low: { en: "Keep looking", pl: "Szukam dalej" },
        high: { en: "I'd reach out now", pl: "Odzywam się od razu" },
      },
      min: 1,
      max: 5,
    },
  ],
  questions: [
    {
      id: "clarity",
      kind: "scale",
      scale: "clarity",
      prompt: clarityPrompt,
    },
    {
      id: "level",
      kind: "scale",
      scale: "level",
      prompt: levelPrompt,
    },
    {
      id: "conviction",
      kind: "scale",
      scale: "conviction",
      prompt: convictionPrompt,
    },
    {
      id: "favorite",
      kind: "choice",
      prompt: { en: "Which version do you prefer?", pl: "Która wersja najbardziej Ci leży?" },
    },
    {
      id: "reasons",
      kind: "choice",
      prompt: { en: "Why that one?", pl: "Dlaczego ta?" },
    },
    {
      id: "friction",
      kind: "text",
      prompt: {
        en: "What was least clear, or where did your attention drop?",
        pl: "Co było najmniej jasne albo w którym miejscu uwaga Ci siadła?",
      },
      placeholder: {
        en: "A sentence, or a quote from the page that felt off…",
        pl: "Zdanie albo cytat ze strony, który zgrzytał…",
      },
    },
  ],
  personas: [
    {
      id: "hiring",
      label: { en: "Hiring / leading a team", pl: "Rekrutacja / prowadzenie zespołu" },
    },
    { id: "founder", label: { en: "Founder / business", pl: "Własna firma / biznes" } },
    { id: "design", label: { en: "Design / product", pl: "Design / produkt" } },
    { id: "tech", label: { en: "Tech / dev", pl: "Tech / programowanie" } },
    { id: "outside", label: { en: "Outside tech", pl: "Spoza branży IT" } },
  ],
  favoriteReasons: [
    { id: "concrete", label: { en: "Concrete, no fluff", pl: "Konkretnie, bez waty" } },
    { id: "human", label: { en: "Human, light tone", pl: "Po ludzku, lekki ton" } },
    { id: "senior", label: { en: "Sounds most senior", pl: "Brzmi najbardziej seniorsko" } },
    {
      id: "process",
      label: { en: "Explains the process best", pl: "Najlepiej tłumaczy proces" },
    },
  ],
  followups: [],
  features: { persona: true, followUp: false, languageSwitch: true },
})

export type CopyId = (typeof feedbackConfig.variants.ids)[number]
export type FavoriteId = (typeof feedbackConfig.variants.favorites)[number]
export type Milestone = (typeof feedbackConfig.milestones)[number]

export type PersonaId = (typeof feedbackConfig.personas)[number]["id"]

export const milestones = feedbackConfig.milestones

export type ScaleId = (typeof feedbackConfig.scales)[number]["id"]
export type ReasonId = (typeof feedbackConfig.favoriteReasons)[number]["id"]
