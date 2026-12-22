import assert from "node:assert/strict"
import { test } from "node:test"
import {
  DOTS_MAX,
  deviceSplit,
  dotsOf,
  frameOf,
  renderUsage,
  renderUsageNumbers,
  usagePeriod,
  usageView,
} from "./private-usage.ts"
import { FIXTURE_END, usageFixtureRows } from "./usage-fixture.ts"
import { TREND_WORDS, findUsage, usageBrief, type DeviceFilter } from "./usage-findings.ts"
import { readUsage } from "./usage-reading.ts"

const NOW = FIXTURE_END + 3_600_000
const reading = readUsage(usageFixtureRows(), { days: 30, now: NOW })
const simple = (device: DeviceFilter = "all", rows = usageFixtureRows(), days = 7) => {
  const findings = findUsage(rows, { days, now: NOW, device })
  return renderUsage(findings, {
    days,
    stage: "production",
    device,
    brief: usageBrief(findings),
  })
}

test("the period comes from ?days=: 7, 30 or all; anything else is the room's 7", () => {
  const at = (q: string) => usagePeriod(new URL(`https://strm.dev/_/usage/${q}`))
  assert.equal(at(""), 7)
  assert.equal(at("?days=7"), 7)
  assert.equal(at("?days=30"), 30)
  assert.equal(at("?days=all"), 180)
  assert.equal(at("?days=9999"), 7)
  assert.equal(usageView(new URL("https://strm.dev/_/usage/?view=numbers")), "numbers")
  assert.equal(usageView(new URL("https://strm.dev/_/usage/?view=x")), "simple")
})

test("what to look at: cards, the path, the brief, the switches", () => {
  const { body, meta, tools, style, script } = simple()
  assert.match(
    meta,
    /^Read 19 Dec 2026, 14:00 \(Oslo\) · \d+ visits in the last 7 days · stage production$/
  )
  // The period and the device, each a nav with the current one marked; links keep the other.
  assert.match(tools, /<nav aria-label="Period">/)
  assert.match(tools, /<nav class="us-device" aria-label="Device">/)
  assert.match(tools, /href="\?" aria-current="page">7 days</)
  assert.match(tools, /href="\?" aria-current="page">All devices</)
  assert.match(tools, /href="\?device=phone">Phone</)
  const phone = simple("phone")
  assert.match(phone.tools, /href="\?days=30&amp;device=phone">30 days</)
  assert.match(phone.tools, /href="\?device=phone" aria-current="page">Phone</)
  assert.match(phone.meta, /\d+ phone visits in the last 7 days/)

  const cards = body.match(/<li class="us-card">/g) ?? []
  assert.ok(cards.length >= 1 && cards.length <= 3, String(cards.length))
  assert.equal(
    (body.match(/<svg class="us-sk us-sk--(phone|desktop)"/g) ?? []).length,
    cards.length
  )
  const words = [...body.matchAll(/<p class="us-trend__word">([^<]+)<\/p>/g)].map((m) => m[1])
  assert.equal(words.length, cards.length)
  for (const w of words) assert.ok((TREND_WORDS as readonly string[]).includes(w!), w)
  assert.equal((body.match(/<li class="us-path__step/g) ?? []).length, 5)
  assert.match(body, /most leave here/)
  assert.match(body, /<summary class="ui-expand__trigger">What will be copied<\/summary>/)
  assert.match(body, /<pre id="us-brief" tabindex="0">You are helping Jan/)
  assert.match(
    body,
    /<button type="button" class="us-copy" data-us-copy hidden>Copy for AI<\/button>/
  )
  assert.match(body, /href="\?view=numbers">Every count</)
  assert.match(script ?? "", /navigator\.clipboard\.writeText/)
  assert.doesNotMatch(body, /samplevisit/)
  assert.doesNotMatch(style, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(|--p-/i)

  // Desktop: the wider frame.
  assert.match(simple("desktop").body, /<svg class="us-sk us-sk--desktop"/)
  assert.match(simple("desktop").body, /<div class="us-card__body is-wide">/)
  // Affected dots in ink; the accent only for the spot and the loss.
  assert.match(
    style,
    /\.us-dots i\.is-hit \{ border-color: var\(--ink\); background: var\(--ink\); \}/
  )
})

test("a card says before only when the period before had visits in the base", () => {
  const cards = simple().body.split('<li class="us-card">').slice(1)
  const folded = cards.find((c) => c.includes("the pair closed by itself"))!
  const slow = cards.find((c) => c.includes("took over a second"))!
  assert.ok(folded && slow, "the fixture's week has both cards")
  // The pair: the week before had visits that saw it.
  assert.match(folded, /<dt>before<\/dt><dd>[^]*?6 of 25/)
  assert.match(folded, /<dt>now<\/dt>/)
  // The game: no game the week before, so no "before 0 of 0".
  assert.doesNotMatch(slow, /<dt>before<\/dt>/)
  assert.doesNotMatch(slow, /0 of 0/)
  assert.match(slow, /<dt>now<\/dt>/)
})

test("with all devices, the sketch is the device most affected visits used, and says so", () => {
  const now = (phone: number, desktop: number, other = 0) => ({
    x: phone + desktop + other,
    y: 20,
    byDevice: { phone, desktop, other },
  })
  assert.equal(frameOf(now(10, 1).byDevice), "phone")
  assert.equal(frameOf(now(1, 10).byDevice), "desktop")
  assert.equal(frameOf(now(3, 3).byDevice), "phone") // a tie
  assert.equal(frameOf(now(1, 2, 5).byDevice), "phone") // mostly other
  assert.equal(deviceSplit(now(10, 1)), "10 on phones, 1 on a desktop")
  assert.equal(deviceSplit(now(2, 7, 1)), "7 on desktops, 2 on phones, 1 other")
  assert.equal(deviceSplit(now(4, 0)), "All on phones")
  assert.equal(deviceSplit(now(0, 1)), "On a desktop")
  assert.equal(deviceSplit(now(0, 0, 3)), "All on other devices")

  // In the page: a caption under each sketch with all devices, none with a device chosen.
  const all = simple("all").body
  const cards = all.match(/<li class="us-card">/g)!.length
  assert.equal((all.match(/<p class="us-card__where">/g) ?? []).length, cards)
  assert.doesNotMatch(simple("phone").body, /us-card__where/)
  assert.doesNotMatch(simple("desktop").body, /us-card__where/)
})

test("dots: one per visit up to a hundred, then one per percent with a caption", () => {
  const small = dotsOf(3, 12)
  assert.equal((small.match(/<i/g) ?? []).length, 12)
  assert.equal((small.match(/is-hit/g) ?? []).length, 3)
  assert.doesNotMatch(small, /Each dot/)
  const large = dotsOf(50, 250)
  assert.equal((large.match(/<i/g) ?? []).length, DOTS_MAX)
  assert.equal((large.match(/is-hit/g) ?? []).length, 20)
  assert.match(large, /Each dot is 1% of the 250 visits\./)
})

test("states: could not read, no visits, too few", () => {
  const opts = { days: 7, stage: "production", device: "all" as const, brief: "" }
  assert.match(renderUsage(null, opts).body, /could not read/)
  const empty = findUsage([], { days: 7, now: NOW, device: "all" })
  assert.match(renderUsage(empty, opts).body, /No visits in this period\./)
  const few = usageFixtureRows().filter((r) => r.receivedAt >= "2026-12-19 06")
  const f = findUsage(few, { days: 7, now: NOW, device: "all" })
  assert.ok(f.visits > 0 && f.tooFew, `${f.visits} ${f.acted}`)
  const { body } = renderUsage(f, { ...opts, brief: usageBrief(f) })
  assert.match(body, /did anything in this period: too few to say what to look at\./)
  assert.doesNotMatch(body, /us-card"/)
  assert.equal((body.match(/<li class="us-path__step/g) ?? []).length, 5)
})

test("all the numbers: every section, the period marked, a way back", () => {
  const { body, style, meta, tools } = renderUsageNumbers(reading, {
    days: 30,
    stage: "production",
  })
  assert.equal(
    meta,
    "Read 19 Dec 2026, 14:00 (Oslo) · 216 visits in the last 30 days · stage production"
  )
  assert.match(tools, /href="\?days=30&amp;view=numbers" aria-current="page"/)
  assert.match(tools, /href="\?view=numbers">7 days</)
  assert.match(body, /<p class="us-back"><a href="\?days=30">Back to what to look at<\/a><\/p>/)
  assert.match(body, /<ul class="pf-tiles"/)
  assert.match(body, /<span class="ui-stat__value">216<\/span><span class="ui-stat__line">visits</)
  // The count first, then the share; "did anything" is the base.
  assert.match(
    body,
    /did anything<small>[^<]+<\/small><\/span><span class="us-bars__n">168<\/span><span class="us-bars__pct">base</
  )
  assert.match(
    body,
    /pressed the pill<small>[^<]+<\/small><\/span><span class="us-bars__n">117<\/span><span class="us-bars__pct">70%</
  )
  // "arrived" is above the base: no share.
  assert.match(
    body,
    /arrived<small>[^<]+<\/small><\/span><span class="us-bars__n">216<\/span><span class="us-bars__pct"><\/span>/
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

test("all the numbers: empty, failed and few", () => {
  const empty = readUsage([], { days: 7, now: FIXTURE_END })
  assert.match(
    renderUsageNumbers(empty, { days: 7, stage: "production" }).body,
    /No visits in this period\./
  )
  assert.match(renderUsageNumbers(null, { days: 7, stage: "production" }).body, /could not read/)
  const few = readUsage(
    usageFixtureRows().filter((r) => r.receivedAt >= "2026-12-19"),
    { days: 7, now: NOW }
  )
  assert.ok(few.visits > 0)
  assert.match(
    renderUsageNumbers(few, { days: 7, stage: "production" }).body,
    /Few visits did anything/
  )
  assert.match(
    renderUsageNumbers(reading, { days: 30, stage: "production", capped: true, cap: 20000 }).meta,
    /only the newest 20,000 rows were read/
  )
})
