import assert from "node:assert/strict"
import { test } from "node:test"
import { FLAG_LABELS, FLAG_RULES_TEXT, FLAG_SHORT } from "../feedback-labels.ts"
import {
  codesStyle,
  deviceIcon,
  flagBadge,
  letterMark,
  scoreTone,
  shortDate,
  shortDay,
  variantLetter,
} from "./codes.ts"
import { formatDate } from "./shared.ts"

test("a flag is a badge with the short form, the full name and the rule in the title", () => {
  assert.deepEqual(FLAG_SHORT, { "not-convinced": "UnC", "feels-junior": "FJ", "quick-scan": "QS" })
  const html = flagBadge("not-convinced")
  assert.match(html, /^<abbr class="fr-badge" title="/)
  assert.ok(html.includes(">UnC</abbr>"))
  assert.ok(html.includes(FLAG_LABELS["not-convinced"]))
  assert.ok(html.includes(FLAG_RULES_TEXT["not-convinced"]))
  assert.ok(flagBadge("feels-junior").includes(">FJ<"))
  assert.ok(flagBadge("quick-scan").includes(">QS<"))
})

test("the variant letter: Def for Default, up to 3 characters kept, longer cut to 3", () => {
  assert.equal(variantLetter("Default"), "Def")
  assert.equal(variantLetter("A"), "A")
  assert.equal(variantLetter("Bee"), "Bee")
  assert.equal(variantLetter("Gamma"), "Gam")
})

test("the letter mark names the variant in its title and escapes it", () => {
  assert.equal(letterMark("Default"), '<span class="fr-letter" title="Variant Default">Def</span>')
  const html = letterMark('<b>"x')
  assert.ok(!html.includes("<b>"))
  assert.ok(html.includes("&lt;b&gt;"))
})

test("a device icon is an inline svg with a label and a title, escaped", () => {
  for (const kind of ["phone", "tablet", "desktop"] as const) {
    const html = deviceIcon(kind, "iPhone & <Safari>")
    assert.match(html, /^<svg class="fr-ico"/)
    assert.ok(html.includes('role="img"'))
    assert.ok(html.includes('aria-label="iPhone &amp; &lt;Safari&gt;"'))
    assert.ok(html.includes("<title>iPhone &amp; &lt;Safari&gt;</title>"))
  }
  assert.notEqual(deviceIcon("phone", "t"), deviceIcon("tablet", "t"))
  assert.notEqual(deviceIcon("tablet", "t"), deviceIcon("desktop", "t"))
})

test("a short date has the same clock and zone as formatDate, without the year", () => {
  const iso = "2026-12-10T23:54:00Z" // 00:54 on the 11th in Oslo
  assert.equal(
    shortDate(iso),
    `<time datetime="${iso}" title="${formatDate(iso)}">11 Dec, 00:54</time>`
  )
  assert.equal(shortDay(iso), `<time datetime="${iso}" title="${formatDate(iso)}">11 Dec</time>`)
  assert.ok(formatDate(iso).includes("2026"))
})

test("a date that cannot be read says so and carries no datetime", () => {
  for (const html of [shortDate(""), shortDay("nonsense")]) {
    assert.ok(html.includes("unknown time"))
    assert.ok(!html.includes("datetime"))
  }
})

test("a score from 1 to 5 has a tone; out of range is clamped", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(scoreTone), ["26%", "40%", "56%", "76%", "100%"])
  assert.equal(scoreTone(0), "26%")
  assert.equal(scoreTone(9), "100%")
  assert.equal(scoreTone(Number.NaN), "26%")
})

test("the colour block writes each colour once", () => {
  for (const name of [
    "scale",
    "scale-0",
    "bar",
    "warn-fill",
    "warn-on",
    "warn-text",
    "danger-fill",
    "danger-on",
    "danger-text",
    "who",
    "ok",
  ]) {
    assert.equal(codesStyle.split(`--fr-${name}:`).length - 1, 1, name)
  }
})
