import { test } from "node:test"
import assert from "node:assert/strict"
import { PREMIERE, daysUntil, writtenDate } from "./premiere.ts"

// Dates built from parts are local time, which is what the visitor's clock is.
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min)

test("the premiere is Monday 11 January 2027", () => {
  assert.equal(PREMIERE, "2027-01-11")
  assert.equal(writtenDate(), "Monday 11 January 2027")
})

test("weeks before: whole calendar days", () => {
  assert.equal(daysUntil(at(2026, 12, 16)), 26)
  assert.equal(daysUntil(at(2026, 12, 14, 0, 0)), 28)
})

test("the evening before is still 1, the morning of the day is 0", () => {
  assert.equal(daysUntil(at(2027, 1, 10, 23, 59)), 1)
  assert.equal(daysUntil(at(2027, 1, 10, 0, 1)), 1)
  assert.equal(daysUntil(at(2027, 1, 11, 0, 0)), 0)
})

test("the day itself and later give 0", () => {
  assert.equal(daysUntil(at(2027, 1, 11, 23, 59)), 0)
  assert.equal(daysUntil(at(2027, 1, 12)), 0)
  assert.equal(daysUntil(at(2030, 6, 1)), 0)
})

test("a clock change in between does not shift the count", () => {
  // Europe and the US both change clocks between these dates, whichever zone the test runs in.
  assert.equal(daysUntil(at(2026, 3, 1), "2026-04-05"), 35)
  assert.equal(daysUntil(at(2026, 10, 20, 23, 30), "2026-11-10"), 21)
  assert.equal(daysUntil(at(2026, 11, 1, 0, 30), "2026-11-02"), 1)
})

test("a date that is not a date stops", () => {
  assert.throws(() => daysUntil(new Date(), "soon"))
})

test("the written date does not depend on the build's locale", () => {
  assert.equal(writtenDate("2026-12-31"), "Thursday 31 December 2026")
})
