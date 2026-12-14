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

test("v2 events are rejected until the site lists personas and reasons", async () => {
  const { parseEvent } = await import("@strm/feedback")
  assert.equal(parseEvent({ schemaVersion: 2, type: "followup_answered" }, feedbackConfig), null)
})
