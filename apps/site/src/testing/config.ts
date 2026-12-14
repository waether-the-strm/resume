// The site's feedback config: the one place that names this project's copy variants,
// scroll milestones, scales and languages. @strm/feedback holds none of it.
//
// The scales and the favourite question are still the v1 form's (F2 replaces them). The
// personas are F1's: the welcome asks once, and the id travels with `session_start`.
// Reasons and follow-ups stay empty until F2 and F3 add them; a v2 event naming an id the
// config does not list is rejected by the Worker. Persona wording (EN) is Jan's from
// issue #256; the Polish persona wording is his too, from the 14 Dec 2026 welcome prototype.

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
  favoriteReasons: [],
  followups: [],
  features: { persona: true, followUp: false, languageSwitch: true },
})

export type CopyId = (typeof feedbackConfig.variants.ids)[number]
export type FavoriteId = (typeof feedbackConfig.variants.favorites)[number]
export type Milestone = (typeof feedbackConfig.milestones)[number]

export type PersonaId = (typeof feedbackConfig.personas)[number]["id"]

export const milestones = feedbackConfig.milestones
