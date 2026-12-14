import assert from "node:assert/strict"
import { test } from "node:test"
import { configProblems } from "@strm/feedback"
import { testingCopy } from "../scripts/testing/copy.ts"
import { feedbackConfig } from "./config.ts"

test("the site config is valid", () => {
  assert.deepEqual(configProblems(feedbackConfig), [])
})

test("the scales match the wording the testing layer shows today", () => {
  for (const lang of feedbackConfig.languages) {
    const copy = testingCopy[lang]
    const scale = (id: string) => feedbackConfig.scales.find((s) => s.id === id)
    assert.equal(scale("visuals")?.label[lang], copy.visuals)
    assert.equal(scale("visuals")?.anchors.low[lang], copy.visualsLow)
    assert.equal(scale("visuals")?.anchors.high[lang], copy.visualsHigh)
    assert.equal(scale("clarity")?.label[lang], copy.clarity)
    assert.equal(scale("clarity")?.anchors.low[lang], copy.clarityLow)
    assert.equal(scale("clarity")?.anchors.high[lang], copy.clarityHigh)
    assert.equal(scale("tone")?.label[lang], copy.tone)
    assert.equal(scale("tone")?.anchors.low[lang], copy.toneLow)
    assert.equal(scale("tone")?.anchors.high[lang], copy.toneHigh)
    assert.equal(
      feedbackConfig.questions.find((q) => q.id === "favorite")?.prompt[lang],
      copy.favorite
    )
  }
})

test("the five personas are listed, in both languages", () => {
  assert.deepEqual(
    feedbackConfig.personas.map((p) => p.id),
    ["hiring", "founder", "design", "tech", "outside"]
  )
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
