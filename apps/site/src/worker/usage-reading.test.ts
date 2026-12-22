import assert from "node:assert/strict"
import { test } from "node:test"
import { FIXTURE_END, usageFixtureRows } from "./usage-fixture.ts"
import { deviceOf, readUsage, rowsOfDevice, share } from "./usage-reading.ts"
import type { StoredUsageRow } from "./usage.ts"

const NOW = FIXTURE_END + 3_600_000
const all = () => readUsage(usageFixtureRows(), { days: 30, now: NOW })
const step = (r: ReturnType<typeof all>, id: string) => r.funnel.find((s) => s.id === id)!.count

test("the funnel counts each visit once per step, in the fixture's numbers", () => {
  const r = all()
  assert.equal(r.visits, 216)
  assert.equal(step(r, "arrived"), 216)
  // 48 bounces never touched the page.
  assert.equal(step(r, "acted"), 168)
  assert.equal(step(r, "pressed"), 117)
  assert.equal(step(r, "split"), 107)
  assert.equal(step(r, "chose"), 76)
  // Five of the fun choices got no game (the visits added for the Usage room's frictions).
  assert.deepEqual(r.choices, { fun: 55, cv: 21 })
  assert.equal(step(r, "started"), 50)
  // Every step is at most the one before it, in this fixture.
  for (let i = 1; i < r.funnel.length; i++) {
    assert.ok(r.funnel[i]!.count <= r.funnel[i - 1]!.count, r.funnel[i]!.id)
  }
  assert.ok(step(r, "saved") > 0 && step(r, "saved") <= step(r, "finished"))
})

test("the hint: visits by how far the hint got before their first press", () => {
  const byMoment = Object.fromEntries(all().hint.byMoment.map((g) => [g.moment, g]))
  assert.deepEqual(byMoment.none, { moment: "none", pressed: 23, split: 23, chose: 7 })
  assert.deepEqual(byMoment.pssst, { moment: "pssst", pressed: 18, split: 18, chose: 0 })
  assert.deepEqual(byMoment.hold, { moment: "hold", pressed: 76, split: 66, chose: 66 })
  assert.equal(byMoment.twitch!.pressed, 0)
})

test("animations, device, control and friction are counted from the rows", () => {
  const r = all()
  const sum = (t: { count: number }[]) => t.reduce((a, b) => a + b.count, 0)
  assert.equal(sum(r.animations.split), 112)
  assert.ok(r.animations.strain.some((e) => e.key === "back" && e.count === 10))
  assert.ok(r.animations.merge.some((e) => e.key === "idle"))
  assert.equal(r.device.visits.phone + r.device.visits.desktop + r.device.visits.other, 216)
  assert.ok(r.device.visits.phone > 0 && r.device.visits.desktop > 0)
  for (const row of r.device.funnel) {
    assert.equal(row.counts.phone + row.counts.desktop + row.counts.other, step(r, row.id))
  }
  const finishedByControl = r.device.control.reduce((a, c) => a + c.finished, 0)
  assert.equal(finishedByControl, r.gamesFinished)
  assert.ok(r.friction.gamesStarted >= 50)
  assert.ok(r.friction.neverLaunched > 0)
  assert.ok(r.friction.neverMoved >= r.friction.neverLaunched)
  assert.ok(r.friction.leftEarly.length > 0)
  assert.equal(sum(r.friction.deadClicks), 4)
  assert.equal(sum(r.friction.errors), 6 + 4) // the error visits, and the lost contexts
  assert.ok(r.friction.errors.every((e) => e.browser === "unknown")) // the fixture has no browser
  assert.ok(r.friction.errorVisits > 0 && r.friction.errorVisits <= sum(r.friction.errors))
  assert.ok(sum(r.friction.cssFallback) >= 12)
  assert.deepEqual(
    r.friction.frameRate.map((e) => e.key),
    ["under30", "30to50", "over50"].filter((k) => r.friction.frameRate.some((e) => e.key === k))
  )
})

test("visits per day cover the period; countries are counts per code", () => {
  const r = all()
  assert.equal(r.perDay.length, 31) // 30 days back from the end, both ends' days
  assert.equal(
    r.perDay.reduce((a, d) => a + d.count, 0),
    216
  )
  const unknown = r.countries.find((c) => c.key === "unknown")
  assert.ok(unknown && unknown.count > 0)
  assert.ok(r.countries.every((c) => c.key === "unknown" || /^[A-Z]{2}$/.test(c.key)))
  assert.equal(
    r.countries.reduce((a, c) => a + c.count, 0),
    216
  )
  // "all": the series starts at the first visit's day, not 180 days back.
  const long = readUsage(usageFixtureRows(), { days: 180, now: NOW })
  assert.ok(long.perDay.length <= 16, String(long.perDay.length))
})

test("the period leaves out older and later rows; nothing names a visit", () => {
  const week = readUsage(usageFixtureRows(), { days: 7, now: NOW })
  assert.ok(week.visits > 0 && week.visits < 216)
  assert.equal(week.funnel[0]!.count, week.visits)
  const json = JSON.stringify(all())
  assert.doesNotMatch(json, /samplevisit/)
  const empty = readUsage([], { days: 7, now: NOW })
  assert.equal(empty.visits, 0)
  assert.equal(empty.perDay.length, 8)
})

test("the device rule and the share", () => {
  const row = (payload: StoredUsageRow["payload"]): StoredUsageRow => ({
    id: 1,
    receivedAt: "2026-12-19 10:00:00",
    stage: "production",
    visit: "x",
    page: "cover",
    type: "visit",
    atMs: 0,
    payload,
  })
  assert.equal(deviceOf(row({ pointer: "coarse", width: "360" })), "phone")
  assert.equal(deviceOf(row({ pointer: "coarse", width: "1024" })), "other")
  assert.equal(deviceOf(row({ pointer: "fine", width: "360" })), "desktop")
  assert.equal(deviceOf(undefined), "other")
  assert.equal(share(1, 3), 33)
  assert.equal(share(1, 0), null)
})

test("the rows of one device are its visits' rows, whole", () => {
  const rows = usageFixtureRows()
  assert.equal(rowsOfDevice(rows, "all"), rows)
  const phone = readUsage(rowsOfDevice(rows, "phone"), { days: 30, now: NOW })
  const desktop = readUsage(rowsOfDevice(rows, "desktop"), { days: 30, now: NOW })
  const r = all()
  assert.equal(phone.visits, r.device.visits.phone)
  assert.equal(desktop.visits, r.device.visits.desktop)
  assert.equal(phone.device.visits.desktop, 0)
  assert.equal(step(phone, "chose"), r.device.funnel.find((s) => s.id === "chose")!.counts.phone)
})
