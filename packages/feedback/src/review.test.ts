import assert from "node:assert/strict"
import { test } from "node:test"
import { testConfig } from "./fixture.ts"
import {
  filterByPersona,
  flagsFor,
  MIN_FOR_AVERAGE,
  nextVariant,
  summariseVariants,
  type FlagInput,
  type SummaryInput,
} from "./review.ts"

const input = (scores: [number, number, number], rest: Partial<FlagInput> = {}): FlagInput => ({
  scores: { clarity: scores[0], level: scores[1], conviction: scores[2] },
  secondsToNote: 120,
  maxDepth: 80,
  ...rest,
})

test("understands but not convinced: clarity 4 or more and conviction 3 or less", () => {
  assert.deepEqual(flagsFor(input([4, 4, 3])), ["not-convinced"])
  assert.deepEqual(flagsFor(input([5, 5, 1])), ["not-convinced"])
  assert.deepEqual(flagsFor(input([3, 4, 3])), [], "clarity 3 is not understanding")
  assert.deepEqual(flagsFor(input([4, 4, 4])), [], "conviction 4 is convinced")
})

test("feels junior: level 2 or less", () => {
  assert.deepEqual(flagsFor(input([3, 2, 4])), ["feels-junior"])
  assert.deepEqual(flagsFor(input([3, 1, 4])), ["feels-junior"])
  assert.deepEqual(flagsFor(input([3, 3, 4])), [])
})

test("quick scan: furthest point under 50 percent, or a note under 20 seconds", () => {
  assert.deepEqual(flagsFor(input([3, 3, 4], { maxDepth: 49 })), ["quick-scan"])
  assert.deepEqual(flagsFor(input([3, 3, 4], { maxDepth: 50 })), [])
  assert.deepEqual(flagsFor(input([3, 3, 4], { secondsToNote: 19 })), ["quick-scan"])
  assert.deepEqual(flagsFor(input([3, 3, 4], { secondsToNote: 20 })), [])
  assert.deepEqual(flagsFor(input([3, 3, 4], { maxDepth: 10, secondsToNote: 5 })), ["quick-scan"])
})

test("an unknown time or depth raises no flag", () => {
  assert.deepEqual(flagsFor(input([3, 3, 4], { maxDepth: null, secondsToNote: null })), [])
})

test("flags come in a fixed order and can stack", () => {
  assert.deepEqual(flagsFor(input([5, 1, 2], { maxDepth: 20 })), [
    "not-convinced",
    "feels-junior",
    "quick-scan",
  ])
})

test("the persona filter keeps one persona, or everyone for null", () => {
  const notes = [{ persona: "hiring" }, { persona: "client" }, { persona: "hiring" }]
  assert.equal(filterByPersona(notes, null).length, 3)
  assert.equal(filterByPersona(notes, "hiring").length, 2)
  assert.equal(filterByPersona(notes, "nobody").length, 0)
})

const note = (
  variantRated: string,
  favorite: string,
  favoriteReasons: string[],
  scores: [number, number, number]
): SummaryInput => ({
  variantRated,
  favorite,
  favoriteReasons,
  scores: { clarity: scores[0], level: scores[1], conviction: scores[2] },
})

test("a variant is summed by who rated it, who named it, and the scales as counts", () => {
  const summary = summariseVariants(
    [
      note("a", "a", ["calm", "bold"], [4, 3, 2]),
      note("a", "b", ["calm"], [4, 4, 5]),
      note("b", "a", ["calm"], [1, 2, 3]),
      note("", "one", [], [5, 5, 5]),
    ],
    testConfig
  )
  assert.deepEqual(
    summary.map((s) => s.variant),
    ["", "a", "b"]
  )
  const a = summary.find((s) => s.variant === "a")
  assert.ok(a)
  assert.equal(a.testers, 2)
  assert.equal(a.favoriteVotes, 2)
  assert.deepEqual(a.reasons, [
    { id: "calm", count: 2 },
    { id: "bold", count: 1 },
  ])
  const clarity = a.scales.find((s) => s.scale === "clarity")
  assert.deepEqual(clarity?.counts, [0, 0, 0, 2, 0])
  assert.equal(summary.find((s) => s.variant === "b")?.favoriteVotes, 1)
  assert.equal(summary.find((s) => s.variant === "")?.testers, 1)
})

test("an average appears only from five notes", () => {
  const few = Array.from({ length: MIN_FOR_AVERAGE - 1 }, () => note("a", "a", [], [4, 4, 4]))
  const fewA = summariseVariants(few, testConfig).find((s) => s.variant === "a")
  assert.ok(fewA?.scales.every((s) => s.average === null))
  const enough = [...few, note("a", "a", [], [5, 3, 2])]
  const a = summariseVariants(enough, testConfig).find((s) => s.variant === "a")
  assert.equal(a?.scales.find((s) => s.scale === "clarity")?.average, 4.2)
  assert.equal(a?.scales.find((s) => s.scale === "conviction")?.average, 3.6)
})

test("the balanced rotation hands out the least used variant, the first on a tie", () => {
  const order = ["", "a", "b"]
  assert.equal(nextVariant({}, order), "")
  assert.equal(nextVariant({ "": 2, a: 1, b: 1 }, order), "a")
  assert.equal(nextVariant({ "": 2, a: 2, b: 1 }, order), "b")
  assert.equal(nextVariant({ "": 1, a: 1, b: 1 }, order), "")
  // Rotating through it keeps the counts within one of each other.
  const counts: Record<string, number> = {}
  for (let i = 0; i < 10; i += 1) {
    const next = nextVariant(counts, order)
    counts[next] = (counts[next] ?? 0) + 1
  }
  const values = order.map((id) => counts[id] ?? 0)
  assert.ok(Math.max(...values) - Math.min(...values) <= 1)
})

test("the rotation survives being printed as source, which is how the page carries it", () => {
  const carried = new Function(`return (${nextVariant.toString()})`)() as typeof nextVariant
  assert.equal(carried({ "": 2, a: 1, b: 3 }, ["", "a", "b"]), "a")
})
