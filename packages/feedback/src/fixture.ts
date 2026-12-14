// A small config for the package's own tests. Not exported from the package.

import { defineFeedbackConfig } from "./config.ts"

export const testConfig = defineFeedbackConfig({
  project: "test",
  languages: ["en", "pl"],
  defaultLanguage: "en",
  languageParam: "fl",
  variants: { ids: ["", "a", "b"], favorites: ["one", "", "a", "b"] },
  milestones: ["start", "middle", "end"],
  scales: [
    {
      id: "clarity",
      label: { en: "Clear?", pl: "Jasno?" },
      anchors: { low: { en: "No", pl: "Nie" }, high: { en: "Yes", pl: "Tak" } },
      min: 1,
      max: 5,
    },
  ],
  questions: [
    { id: "clarity", kind: "scale", scale: "clarity", prompt: { en: "Clear?", pl: "Jasno?" } },
  ],
  personas: [
    { id: "hiring", label: { en: "Hiring", pl: "Rekrutuję" } },
    { id: "client", label: { en: "Client", pl: "Klient" } },
  ],
  favoriteReasons: [
    { id: "calm", label: { en: "Calm", pl: "Spokojnie" } },
    { id: "bold", label: { en: "Bold", pl: "Odważnie" } },
  ],
  followups: [
    {
      id: "level-gap",
      prompt: { en: "What made it feel junior?", pl: "Co sprawiło, że wyglądało juniorsko?" },
      chips: [{ id: "scope", label: { en: "Scope", pl: "Zakres" } }],
      text: true,
    },
  ],
  features: { persona: true, followUp: true, languageSwitch: true },
})
