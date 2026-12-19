import { test } from "node:test"
import assert from "node:assert/strict"
import { USAGE_EVENTS, parseBatch } from "../lib/usage.ts"
import { usageFixture } from "./usage-fixture.ts"

test("every sample batch parses unchanged", () => {
  const visits = usageFixture()
  assert.ok(visits.length >= 190 && visits.length <= 220, String(visits.length))
  for (const visit of visits) {
    assert.ok(visit.batches.length > 0)
    for (const batch of visit.batches) {
      assert.deepEqual(parseBatch(batch), batch)
    }
  }
  // Same seed, same visits.
  assert.deepEqual(usageFixture(), visits)
})

test("every event type of the contract appears in the sample visits", () => {
  const seen = new Set<string>()
  for (const visit of usageFixture()) {
    for (const batch of visit.batches) {
      for (const event of batch.events) seen.add(event.t)
    }
  }
  for (const type of Object.keys(USAGE_EVENTS)) {
    assert.ok(seen.has(type), type)
  }
})
