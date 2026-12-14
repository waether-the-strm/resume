// The site's feedback config: the one place that names this project's copy variants,
// scroll milestones, scales and languages. @strm/feedback holds none of it.
//
// This is the v1 form: the three scales and the favourite question the testing layer asks
// today. Personas, reasons and follow-ups are empty until F1 to F3 add them; with none
// listed, the Worker rejects a v2 event instead of guessing. The wording below mirrors
// scripts/testing/copy.ts (a test keeps them equal); that file stays the source of the
// UI's text until the form reads from this config (F2).

import { defineFeedbackConfig } from "@strm/feedback"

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
      id: "visuals",
      label: { en: "Visuals & flow", pl: "Wygląd i wygoda" },
      anchors: {
        low: { en: "Hard to look at", pl: "Męcząco" },
        high: { en: "Calm and clear", pl: "Spokojnie i czytelnie" },
      },
      min: 1,
      max: 5,
    },
    {
      id: "clarity",
      label: {
        en: "After scrolling, is it clear what I do?",
        pl: "Czy po przewinięciu rozumiesz, czym się zajmuję?",
      },
      anchors: {
        low: { en: "I still don't know", pl: "Nadal nie wiem" },
        high: { en: "Clear straight away", pl: "Wiem od razu" },
      },
      min: 1,
      max: 5,
    },
    {
      id: "tone",
      label: { en: "How do the texts read?", pl: "Jak czyta Ci się te teksty?" },
      anchors: {
        low: { en: "Stiff", pl: "Sztucznie" },
        high: { en: "Natural", pl: "Naturalnie" },
      },
      min: 1,
      max: 5,
    },
  ],
  questions: [
    {
      id: "visuals",
      kind: "scale",
      scale: "visuals",
      prompt: { en: "Visuals & flow", pl: "Wygląd i wygoda" },
    },
    {
      id: "clarity",
      kind: "scale",
      scale: "clarity",
      prompt: {
        en: "After scrolling, is it clear what I do?",
        pl: "Czy po przewinięciu rozumiesz, czym się zajmuję?",
      },
    },
    {
      id: "tone",
      kind: "scale",
      scale: "tone",
      prompt: { en: "How do the texts read?", pl: "Jak czyta Ci się te teksty?" },
    },
    {
      id: "favorite",
      kind: "choice",
      prompt: { en: "Which version do you prefer?", pl: "Która wersja najbardziej Ci leży?" },
    },
  ],
  personas: [],
  favoriteReasons: [],
  followups: [],
  features: { persona: false, followUp: false, languageSwitch: true },
})

export type CopyId = (typeof feedbackConfig.variants.ids)[number]
export type FavoriteId = (typeof feedbackConfig.variants.favorites)[number]
export type Milestone = (typeof feedbackConfig.milestones)[number]

export const milestones = feedbackConfig.milestones
