import assert from "node:assert/strict"
import { test } from "node:test"
import { renderUsage, usagePeriod } from "./private-usage.ts"
import { FIXTURE_END, usageFixtureRows } from "./usage-fixture.ts"
import { readUsage } from "./usage-reading.ts"

const reading = readUsage(usageFixtureRows(), { days: 30, now: FIXTURE_END + 3_600_000 })

test("the period comes from ?days=: 7, 30 or all; anything else is 30", () => {
  const at = (q: string) => usagePeriod(new URL(`https://strm.dev/_/usage/${q}`))
  assert.equal(at(""), 30)
  assert.equal(at("?days=7"), 7)
  assert.equal(at("?days=all"), 180)
  assert.equal(at("?days=9999"), 30)
})

test("the room: tiles, the funnel with its base, every section, the period marked", () => {
  const { body, style, meta, tools } = renderUsage(reading, { days: 30, stage: "production" })
  assert.equal(
    meta,
    "Read 19 Dec 2026, 14:00 (Oslo) · 200 visits in the last 30 days · stage production"
  )
  assert.match(tools, /href="\?days=30" aria-current="page"/)
  assert.match(body, /<ul class="pf-tiles"/)
  assert.match(body, /<span class="ui-stat__value">200<\/span><span class="ui-stat__line">visits</)
  assert.doesNotMatch(tools, /href="\?days=7" aria-current/)
  assert.doesNotMatch(body, /us-periods/)
  // The count first, then the share; "did anything" is the base.
  assert.match(
    body,
    /did anything<small>[^<]+<\/small><\/span><span class="us-bars__n">152<\/span><span class="us-bars__pct">base</
  )
  assert.match(
    body,
    /pressed the pill<small>[^<]+<\/small><\/span><span class="us-bars__n">110<\/span><span class="us-bars__pct">72%</
  )
  // "arrived" is above the base: no share.
  assert.match(
    body,
    /arrived<small>[^<]+<\/small><\/span><span class="us-bars__n">200<\/span><span class="us-bars__pct"><\/span>/
  )
  for (const h of [
    "The funnel",
    "Device and control",
    "The hint",
    "Animations played",
    "Friction",
    "Visits per day",
    "Visits by country",
  ]) {
    assert.match(body, new RegExp(`<h2 class="pf-h2" id="us-[a-z]+">${h}</h2>`), h)
  }
  assert.match(body, /by itself \(idle\)/)
  assert.doesNotMatch(body, /samplevisit/)
  // Tier-2 tokens only: no raw colour, no primitive.
  assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(|--p-/i)
})

test("empty, failed and few", () => {
  const empty = readUsage([], { days: 7, now: FIXTURE_END })
  assert.match(
    renderUsage(empty, { days: 7, stage: "production" }).body,
    /No visits in this period\./
  )
  assert.match(renderUsage(null, { days: 7, stage: "production" }).body, /could not read/)
  const few = readUsage(
    usageFixtureRows().filter((r) => r.receivedAt >= "2026-12-19"),
    {
      days: 7,
      now: FIXTURE_END + 3_600_000,
    }
  )
  assert.ok(few.visits > 0)
  assert.match(renderUsage(few, { days: 7, stage: "production" }).body, /Few visits did anything/)
  assert.match(
    renderUsage(reading, { days: 30, stage: "production", capped: true, cap: 20000 }).meta,
    /only the newest 20,000 rows were read/
  )
})
