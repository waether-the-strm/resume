import assert from "node:assert/strict"
import { test } from "node:test"
import { configProblems, defineFeedbackConfig, type FeedbackConfig } from "./config.ts"
import { testConfig } from "./fixture.ts"

function broken(change: (c: FeedbackConfig) => FeedbackConfig): string[] {
  return configProblems(change(structuredClone(testConfig) as FeedbackConfig))
}

test("a complete config has no problems", () => {
  assert.deepEqual(configProblems(testConfig), [])
})

test("defineFeedbackConfig returns the config it was given", () => {
  assert.equal(defineFeedbackConfig(testConfig), testConfig)
})

test("defineFeedbackConfig throws on a broken config", () => {
  assert.throws(() =>
    defineFeedbackConfig({ ...testConfig, defaultLanguage: "pl", languages: ["en"] })
  )
})

test("problems name the thing that is wrong", () => {
  assert.match(
    broken((c) => ({ ...c, milestones: ["a", "a"] })).join(),
    /milestones has a duplicate/
  )
  assert.match(
    broken((c) => ({ ...c, variants: { ids: ["x"], favorites: ["y"] } })).join(),
    /variant "x" is not a possible favourite/
  )
  assert.match(
    broken((c) => ({ ...c, scales: c.scales.map((s) => ({ ...s, min: 5, max: 5 })) })).join(),
    /no usable range/
  )
  assert.match(
    broken((c) => ({
      ...c,
      questions: [{ id: "q", kind: "scale", scale: "none", prompt: c.scales[0]!.label }],
    })).join(),
    /names a scale that does not exist/
  )
})

test("an empty optional part is a valid config", () => {
  assert.deepEqual(
    configProblems({ ...testConfig, personas: [], favoriteReasons: [], followups: [] }),
    []
  )
})
