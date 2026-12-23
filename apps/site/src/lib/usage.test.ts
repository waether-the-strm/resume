import { TAG_FORM, TAG_MAX } from "./campaigns.ts"
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  BATCH_MAX,
  TYPE_MAX,
  USAGE_CAPS,
  USAGE_EVENTS,
  WIDTHS,
  cleanFields,
  cleanValue,
  parseBatch,
  referrerKind,
  widthClass,
} from "./usage.ts"

const VISIT = "0b9c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3"
const batch = (events: unknown[], more: Record<string, unknown> = {}) => ({
  v: 1,
  visit: VISIT,
  page: "cover",
  events,
  ...more,
})

const TAG_FIELDS = ["visit.source", "visit.medium", "visit.campaign"]

test("the list keeps to its own rules: words, bounded numbers, yes or no", () => {
  const free: string[] = []
  for (const [type, fields] of Object.entries(USAGE_EVENTS)) {
    for (const [name, spec] of Object.entries(fields)) {
      if (spec === "bool") continue
      if (Array.isArray(spec) && TAG_FIELDS.includes(`${type}.${name}`)) {
        // A link's tags are the registry's words, which may be longer (a campaign's date).
        assert.ok(spec.length > 0 && spec.every((w) => TAG_FORM.test(w) && w.length <= TAG_MAX))
      } else if (Array.isArray(spec)) {
        assert.ok(spec.length > 0 && spec.every((word) => /^[a-z0-9-]{1,12}$/i.test(word)), name)
      } else if ("int" in spec) {
        assert.ok(spec.int[0] <= spec.int[1])
      } else if ("text" in spec) {
        assert.ok(spec.text <= 120)
        free.push(`${type}.${name}`)
      } else assert.fail(`${type}.${name} is none of the kinds`)
    }
  }
  // Free text is the exception; a new one is a decision (ADR 0022), not an edit.
  // The country (ADR 0022, amended 19 Dec 2026) is two letters the Worker writes.
  assert.deepEqual(free, [
    "visit.browser",
    "visit.os",
    "visit.country",
    "error.message",
    "error.source",
  ])
  assert.deepEqual(USAGE_EVENTS.visit.country, { text: 2 })
})

test("a cap names a type of the list, and the width classes are the bounds", () => {
  for (const [type, max] of Object.entries(USAGE_CAPS)) {
    assert.ok(Object.hasOwn(USAGE_EVENTS, type), type)
    assert.ok(Number.isInteger(max) && max >= 1 && max < TYPE_MAX)
  }
  assert.deepEqual(USAGE_EVENTS.visit.width, WIDTHS.map(String))
})

test("a value is kept only as the list allows it", () => {
  assert.equal(cleanValue(["a", "b"], "b"), "b")
  assert.equal(cleanValue(["a", "b"], "c"), undefined)
  assert.equal(cleanValue(["a", "b"], 1), undefined)
  assert.equal(cleanValue("bool", true), true)
  assert.equal(cleanValue("bool", "true"), undefined)
  assert.equal(cleanValue({ int: [0, 10] }, 3.6), 4)
  assert.equal(cleanValue({ int: [0, 10] }, 99), 10)
  assert.equal(cleanValue({ int: [0, 10] }, -5), 0)
  assert.equal(cleanValue({ int: [0, 10] }, Number.NaN), undefined)
  assert.equal(cleanValue({ int: [0, 10] }, "3"), undefined)
  assert.equal(cleanValue({ text: 10 }, "  x is not\n defined  "), "x is not d")
  assert.equal(cleanValue({ text: 40 }, 'mail <a@b.c> "q"'), "mail a b.c q")
  assert.equal(cleanValue({ text: 10 }, "   "), undefined)
})

test("fields the list does not name are dropped", () => {
  assert.deepEqual(
    cleanFields("pill_press", {
      pointer: "mouse",
      hint: "pssst",
      name: "Ada",
      n: 2,
      ip: "1.2.3.4",
    }),
    { pointer: "mouse", hint: "pssst", n: 2 }
  )
  assert.deepEqual(cleanFields("first_input", "touch"), {})
})

test("a save says whether the box was ticked, yes or no, and nothing about the name", () => {
  assert.equal(USAGE_EVENTS.game_save.initial, "bool")
  assert.deepEqual(
    cleanFields("game_save", { game: 1, result: "saved", place: 3, initial: true, name: "M" }),
    { game: 1, result: "saved", place: 3, initial: true }
  )
  assert.deepEqual(cleanFields("game_save", { game: 1, result: "skipped", initial: "yes" }), {
    game: 1,
    result: "skipped",
  })
})

test("a batch is parsed: unknown events and fields go, the rest stays", () => {
  const parsed = parseBatch(
    batch([
      { t: "visit", at: 12.4, f: { width: "760", tall: false, ref: "search", city: "Oslo" } },
      { t: "page_view", at: 20, f: {} },
      { t: "pill_split", at: 900, f: { via: "press", layout: "row", n: 1 } },
      { t: "leave", at: "soon", f: {} },
      "nonsense",
    ])
  )
  assert.deepEqual(parsed, {
    v: 1,
    visit: VISIT,
    page: "cover",
    events: [
      { t: "visit", at: 12, f: { width: "760", tall: false, ref: "search" } },
      { t: "pill_split", at: 900, f: { via: "press", layout: "row", n: 1 } },
    ],
  })
})

test("what is not a batch is refused", () => {
  const one = [{ t: "first_input", at: 1, f: { kind: "key" } }]
  assert.equal(parseBatch(null), null)
  assert.equal(parseBatch([]), null)
  assert.equal(parseBatch(batch(one, { v: 2 })), null)
  assert.equal(parseBatch(batch(one, { visit: "Ada Lovelace" })), null)
  assert.equal(parseBatch(batch(one, { visit: "short" })), null)
  assert.equal(parseBatch(batch(one, { page: "cv" })), null)
  assert.equal(parseBatch(batch([])), null)
  assert.equal(parseBatch(batch([{ t: "nothing", at: 1 }])), null)
  assert.equal(parseBatch(batch(Array.from({ length: BATCH_MAX + 1 }, () => one[0]))), null)
  assert.ok(parseBatch(batch(one)))
})

test("the width class is the lower bound of its range", () => {
  assert.equal(widthClass(320), "0")
  assert.equal(widthClass(390), "360")
  assert.equal(widthClass(759), "480")
  assert.equal(widthClass(760), "760")
  assert.equal(widthClass(1440), "1440")
  assert.equal(widthClass(3840), "1440")
})

test("where a visit came from is a kind, never an address", () => {
  assert.equal(referrerKind("", "strm.dev"), "direct")
  assert.equal(referrerKind("https://strm.dev/cv/", "strm.dev"), "internal")
  assert.equal(referrerKind("https://www.google.com/search?q=x", "strm.dev"), "search")
  assert.equal(referrerKind("https://duckduckgo.com/", "strm.dev"), "search")
  assert.equal(referrerKind("https://www.linkedin.com/feed/", "strm.dev"), "social")
  assert.equal(referrerKind("https://lnkd.in/abc", "strm.dev"), "social")
  assert.equal(referrerKind("https://example.org/a?b=c", "strm.dev"), "other")
  assert.equal(referrerKind("not an address", "strm.dev"), "other")
})
