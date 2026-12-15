import assert from "node:assert/strict"
import { test } from "node:test"
import { configProblems, type FeedbackQuestion } from "@strm/feedback"
import { feedbackConfig } from "./config.ts"

test("the site config is valid", () => {
  assert.deepEqual(configProblems(feedbackConfig), [])
})

const questions: readonly FeedbackQuestion[] = feedbackConfig.questions

test("the form's wording is in the config, in both languages", () => {
  const form = ["clarity", "level", "conviction", "favorite", "reasons", "friction"]
  assert.deepEqual(
    feedbackConfig.questions.map((q) => q.id),
    form
  )
  for (const lang of feedbackConfig.languages) {
    for (const question of feedbackConfig.questions) {
      assert.ok(question.prompt[lang].length > 0, `${question.id} ${lang}`)
    }
    for (const scale of feedbackConfig.scales) {
      assert.ok(scale.label[lang].length > 0 && scale.anchors.low[lang].length > 0)
      assert.ok(scale.anchors.high[lang].length > 0)
    }
    for (const reason of feedbackConfig.favoriteReasons) assert.ok(reason.label[lang].length > 0)
    assert.ok((questions.find((q) => q.id === "friction")?.placeholder?.[lang] ?? "").length > 0)
  }
})

test("the English wording is the one Jan accepted in #257", () => {
  const scale = (id: string) => feedbackConfig.scales.find((s) => s.id === id)
  assert.equal(scale("clarity")?.label.en, "Do you know what I do, and what you'd come to me for?")
  assert.deepEqual(scale("clarity")?.anchors.low, { en: "Still guessing", pl: "Nadal zgaduję" })
  assert.equal(scale("clarity")?.anchors.high.en, "Crystal clear")
  assert.equal(scale("level")?.label.en, "How senior does this feel?")
  assert.equal(scale("level")?.anchors.low.en, "Someone who executes")
  assert.equal(scale("level")?.anchors.high.en, "Someone who shapes the product")
  assert.equal(scale("conviction")?.label.en, "Would you want to work with me?")
  assert.equal(scale("conviction")?.anchors.low.en, "Keep looking")
  assert.equal(scale("conviction")?.anchors.high.en, "I'd reach out now")
  const question = (id: string) => questions.find((q) => q.id === id)
  assert.equal(
    question("friction")?.prompt.en,
    "What was least clear, or where did your attention drop?"
  )
  assert.equal(
    question("friction")?.placeholder?.en,
    "A sentence, or a quote from the page that felt off…"
  )
  assert.deepEqual(
    feedbackConfig.favoriteReasons.map((r) => r.label.en),
    ["Concrete, no fluff", "Human, light tone", "Sounds most senior", "Explains the process best"]
  )
})

test("the scale of a question is the question's own wording, once", () => {
  for (const question of feedbackConfig.questions) {
    if (question.kind !== "scale") continue
    const scale = feedbackConfig.scales.find((s) => s.id === question.scale)
    assert.deepEqual(scale?.label, question.prompt, question.id)
  }
})

test("the Polish has no slash-gendered forms", () => {
  const all = [
    ...feedbackConfig.questions.map((q) => q.prompt.pl),
    ...feedbackConfig.scales.flatMap((s) => [s.label.pl, s.anchors.low.pl, s.anchors.high.pl]),
    ...feedbackConfig.favoriteReasons.map((r) => r.label.pl),
  ]
  for (const line of all) assert.doesNotMatch(line, /\w\/\w*(am|a)\b/)
})

test("the personas are listed, in both languages, including a free-text other", () => {
  assert.deepEqual(
    feedbackConfig.personas.map((p) => p.id),
    ["hiring", "founder", "design", "tech", "outside", "other"]
  )
  assert.equal(
    feedbackConfig.personas.find((p) => p.id === "other")?.label.en,
    "I do something else…"
  )
  assert.equal(feedbackConfig.personas.find((p) => p.id === "other")?.label.pl, "Robię coś innego…")
  for (const persona of feedbackConfig.personas) {
    for (const lang of feedbackConfig.languages) assert.ok(persona.label[lang].length > 0)
  }
})

test("a v2 session_start validates against the site config", async () => {
  const { parseEvent } = await import("@strm/feedback")
  const start = {
    schemaVersion: 2,
    type: "session_start",
    sessionId: "session-1",
    testerName: "Ada",
    feedbackLang: "en",
    pageLang: "en",
    viewport: { w: 390, h: 800 },
    theme: "light",
    reducedMotion: false,
    variantRated: "c",
    persona: "design",
  }
  assert.equal(parseEvent(start, feedbackConfig)?.version, 2)
  assert.equal(parseEvent({ ...start, persona: "nobody" }, feedbackConfig), null)
  assert.equal(parseEvent({ schemaVersion: 2, type: "followup_answered" }, feedbackConfig), null)
})
