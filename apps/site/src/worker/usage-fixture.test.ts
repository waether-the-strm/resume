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
      const parsed = parseBatch(batch)
      assert.ok(parsed, "a sample batch must parse")
      assert.deepEqual(parsed, batch)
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

test("the sample games end in more than one way", () => {
  const ends = new Set<string>()
  const exits = new Set<string>()
  const saves = new Set<string>()
  const merges = new Set<string>()
  const from = new Set<string>()
  let hiddenWithoutExit = 0
  let secondGames = 0
  for (const visit of usageFixture()) {
    const events = visit.batches.flatMap((batch) => batch.events)
    for (const event of events) {
      if (event.t === "game_end") ends.add(String(event.f.outcome))
      if (event.t === "game_exit") exits.add(String(event.f.after))
      if (event.t === "game_save") saves.add(String(event.f.result))
      if (event.t === "pill_merge") merges.add(String(event.f.via))
      if (event.t === "game_start") {
        from.add(String(event.f.from))
        if (event.f.game === 2) secondGames += 1
      }
    }
    const hidden = events.some((event) => event.t === "game_end" && event.f.outcome === "hidden")
    const exited = events.some((event) => event.t === "game_exit")
    if (hidden && !exited) hiddenWithoutExit += 1
  }
  assert.deepEqual([...ends].sort(), ["hidden", "left", "won"])
  assert.ok(exits.has("play") && exits.has("end"))
  assert.ok(saves.has("refused") && saves.has("failed") && saves.has("saved"))
  assert.ok(saves.has("removed"))
  assert.ok(merges.has("idle") && merges.size > 1)
  assert.ok(from.has("again") && secondGames > 0)
  assert.ok(hiddenWithoutExit > 0)
})

test("the sample games say their times in whole seconds, and saves both with the box and without", () => {
  const initial = new Set<unknown>()
  let ends = 0
  for (const visit of usageFixture()) {
    for (const event of visit.batches.flatMap((batch) => batch.events)) {
      if (event.t === "game_end") {
        ends += 1
        assert.equal(Number(event.f.playMs) % 1000, 0)
        assert.equal(Number(event.f.scoreMs) % 1000, 0)
      }
      if (event.t === "game_save") initial.add(event.f.initial)
    }
  }
  assert.ok(ends > 0)
  assert.deepEqual([...initial].sort(), [false, true])
})

test("a removal is said beside the saves: saved, removed, saved again, in one game", () => {
  let found = 0
  for (const visit of usageFixture()) {
    const events = visit.batches.flatMap((batch) => batch.events)
    const removal = events.find((e) => e.t === "game_save" && e.f.result === "removed")
    if (!removal) continue
    found += 1
    const results = events
      .filter((e) => e.t === "game_save" && e.f.game === removal.f.game)
      .map((e) => String(e.f.result))
    assert.deepEqual(results, ["saved", "removed", "saved"])
    // Never with a skip: something was said for that game.
    assert.ok(!results.includes("skipped"))
  }
  assert.equal(found, 1)
})

test("the sample visits carry a country, and some none", () => {
  const countries = usageFixture().map((visit) => visit.batches[0]?.events[0]?.f.country)
  const known = countries.filter((country) => country !== undefined)
  assert.ok(known.length > 0 && known.length < countries.length)
  for (const country of known) assert.match(String(country), /^[A-Z]{2}$/)
})
