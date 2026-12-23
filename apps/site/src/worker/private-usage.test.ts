import assert from "node:assert/strict"
import { test } from "node:test"
import {
  DOTS_MAX,
  JUDGED_COLOURS,
  TABS,
  deviceSplit,
  dotsOf,
  frameOf,
  renderUsage,
  renderUsageNumbers,
  usagePeriod,
  usageTab,
  usageView,
} from "./private-usage.ts"
import { FIXTURE_END, usageFixtureRows } from "./usage-fixture.ts"
import { TREND_WORDS, findUsage, usageBrief, type DeviceFilter } from "./usage-findings.ts"
import { DAY_MS, readUsage, rowsOfDevice } from "./usage-reading.ts"
import { STANDARD, rule } from "./usage-standard.ts"

const NOW = FIXTURE_END + 3_600_000

/** The room's styles use tier-2 tokens only, apart from the one named block of the code's two
 *  colours (a debt to #351), which holds nothing but those two. */
function assertTier2(style: string): void {
  assert.ok(style.includes(JUDGED_COLOURS))
  assert.doesNotMatch(style.replace(JUDGED_COLOURS, ""), /#[0-9a-f]{3,8}\b|rgb\(|hsl\(|--p-/i)
  const declared = [...JUDGED_COLOURS.matchAll(/(--[a-z-]+):/g)].map((m) => m[1])
  assert.deepEqual(declared, ["--us-bad", "--us-good"])
}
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
  assert.match(
    tools,
    /<nav class="ui-segs ui-segs--m ui-segs--secondary us-seg" aria-label="Period">/
  )
  assert.match(
    tools,
    /<nav class="ui-segs ui-segs--m ui-segs--secondary us-seg" aria-label="Device">/
  )
  assert.match(tools, /href="\?" aria-current="page" aria-label="7 days"/)
  assert.match(tools, /href="\?" aria-current="page" aria-label="All devices"/)
  assert.match(tools, /href="\?device=phone" aria-label="Phone"/)
  const phone = simple("phone")
  assert.match(phone.tools, /href="\?days=30&amp;device=phone" aria-label="30 days"/)
  assert.match(phone.tools, /href="\?device=phone" aria-current="page" aria-label="Phone"/)
  assert.match(phone.meta, /\d+ phone visits in the last 7 days/)

  const cards = body.match(/<li class="us-card">/g) ?? []
  assert.ok(cards.length >= 1 && cards.length <= 3, String(cards.length))
  assert.equal(
    (body.match(/<svg class="us-sk us-sk--(phone|desktop)"/g) ?? []).length,
    cards.length
  )
  const words = [
    ...body.matchAll(/<p class="us-trend__word(?: is-(good|bad))?">([^<]+)<\/p>/g),
  ].map((m) => {
    // Better is green, worse is red, the other two in ink.
    assert.equal(m[1], m[2] === "better" ? "good" : m[2] === "worse" ? "bad" : undefined)
    return m[2]
  })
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
  assertTier2(style)
  assert.match(simple("phone").body, /href="\?device=phone&amp;view=numbers">Every count</)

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

const numbers = (tab: (typeof TABS)[number]["id"], device: DeviceFilter = "all", days = 30) => {
  const rows = rowsOfDevice(usageFixtureRows(), device)
  return renderUsageNumbers(readUsage(rows, { days, now: NOW }), {
    days,
    stage: "production",
    device,
    tab,
    before: readUsage(rows, { days, now: NOW - days * DAY_MS }),
    findings: findUsage(usageFixtureRows(), { days, now: NOW, device }),
  })
}

test("the tab comes from ?tab=; anything else is the first, Path", () => {
  const at = (q: string) => usageTab(new URL(`https://strm.dev/_/usage/?view=numbers${q}`))
  assert.equal(at(""), "path")
  assert.equal(at("&tab=game"), "game")
  assert.equal(at("&tab=nope"), "path")
  assert.deepEqual(
    TABS.map((t) => t.label),
    ["Path", "Cover", "Game", "Audience and health"]
  )
})

test("all the numbers: four tabs, one drawn; links keep the tab, the period and the device", () => {
  const { body, style, meta, tools } = numbers("path")
  assert.equal(
    meta,
    "Read 19 Dec 2026, 14:00 (Oslo) · 216 visits in the last 30 days · stage production"
  )
  assert.match(tools, /href="\?days=30&amp;view=numbers" aria-current="page"/)
  assert.match(tools, /href="\?view=numbers" aria-label="7 days"/)
  assert.match(
    tools,
    /href="\?days=30&amp;view=numbers" aria-current="page" aria-label="All devices"/
  )
  assert.match(tools, /href="\?days=30&amp;device=phone&amp;view=numbers" aria-label="Phone"/)
  assert.match(body, /<p class="us-back"><a href="\?days=30">Back to what to look at<\/a><\/p>/)
  assert.match(body, /<nav class="us-tabs" aria-label="Sections">/)
  assert.match(body, /href="\?days=30&amp;view=numbers" aria-current="page">Path</)
  assert.match(body, /href="\?days=30&amp;view=numbers&amp;tab=cover">Cover</)
  assert.match(body, /class="us-legend"/)
  assert.match(body, /<span class="ui-stat__value">216<\/span><span class="ui-stat__line">visits</)
  assert.match(body, /<h2 class="pf-h2" id="us-funnel">The funnel<\/h2>/)
  assert.doesNotMatch(body, /id="us-hint"|id="us-days"/)
  // "did anything" is the base; a later step is judged on the step before.
  assert.match(body, /did anything<small>[^<]+<\/small><\/span><span class="us-bars__n">168</)
  // One row, one share: the bar is the percent, of the row above.
  assert.match(
    body,
    /pressed the pill<small>a pill_press<\/small><\/span><span class="us-bars__n">117 <small>of 168<\/small><\/span><span class="us-bars__pct">70%<\/span>[\s\S]*?inline-size: 69\.6%/
  )
  assert.match(body, /the game started<small>[^<]+; of the visits that chose fun</)
  assert.match(body, /did anything<small>[^<]+<\/small>[\s\S]*?inline-size: 100\.0%/)
  assertTier2(style)

  const game = numbers("game", "phone")
  assert.match(
    game.tools,
    /href="\?days=30&amp;device=phone&amp;view=numbers&amp;tab=game" aria-current="page" aria-label="30 days"/
  )
  assert.match(
    game.tools,
    /href="\?days=30&amp;view=numbers&amp;tab=game" aria-label="All devices"/
  )
  assert.match(game.body, /<p class="us-back"><a href="\?days=30&amp;device=phone">Back/)
  assert.match(game.meta, /\d+ phone visits in the last 30 days/)
  assert.match(game.body, /aria-current="page">Game</)

  for (const [tab, heads] of [
    ["cover", ["Where the cover catches", "The hint", "Animations played"]],
    ["game", ["Where the game catches", "In detail", "Controls"]],
    [
      "audience",
      ["Visits and health", "Visits per day", "Where from, and where to", "Script errors"],
    ],
  ] as const) {
    const b = numbers(tab).body
    for (const h of heads)
      assert.match(b, new RegExp(`<h2 class="pf-h2" id="us-[a-z-]+">${h}</h2>`), h)
    assert.doesNotMatch(b, /id="us-funnel"/)
    assert.doesNotMatch(b, /samplevisit/)
  }
  assert.match(numbers("cover").body, /by itself \(idle\)/)
})

test("all the numbers: a judged row carries its mark and words; too few carries none", () => {
  const body = numbers("game").body
  const rows =
    body.match(/<li(?: class="[^"]*")?><span class="us-bars__label">[\s\S]*?<\/li>/g) ?? []
  const judged = rows.filter((r) => /class="is-(good|bad)"/.test(r))
  assert.ok(judged.length > 0)
  for (const r of judged) {
    if (r.startsWith('<li class="is-bad"')) {
      assert.match(
        r,
        /<span class="us-flag is-bad"><span aria-hidden="true">!<\/span><span class="ui-visually-hidden">look at this<\/span>/
      )
    } else {
      assert.match(
        r,
        /<span class="us-flag is-good"><span aria-hidden="true"><svg class="us-tick"[^]*?<\/svg><\/span><span class="ui-visually-hidden">good<\/span>/
      )
    }
  }
  // The last day alone: too few games for any share.
  const last = usageFixtureRows().filter((r) => r.receivedAt >= "2026-12-19")
  const few = renderUsageNumbers(readUsage(last, { days: 7, now: NOW }), {
    days: 7,
    stage: "production",
    tab: "game",
  }).body
  const fewRows = few.match(/<li class="is-few">[\s\S]*?<\/li>/g) ?? []
  assert.ok(fewRows.length > 0)
  for (const r of fewRows) assert.doesNotMatch(r, /us-flag is-|look at this|>good</)
})

test("all the numbers: moves since the period before, and none without one", () => {
  const body = numbers("path", "all", 7).body
  assert.match(body, /<span class="us-move[^"]*"><span aria-hidden="true">[↑↓]/)
  const alone = renderUsageNumbers(readUsage(usageFixtureRows(), { days: 7, now: NOW }), {
    days: 7,
    stage: "production",
    before: null,
  }).body
  assert.doesNotMatch(alone, /<span class="us-move[^"]*"><span aria-hidden/)
  assert.doesNotMatch(alone, /visually-hidden">[^<]*period before/)
  // A period before with no visits (the rows start inside it): no moves either.
  const empty = renderUsageNumbers(readUsage(usageFixtureRows(), { days: 7, now: NOW }), {
    days: 7,
    stage: "production",
    before: readUsage([], { days: 7, now: NOW - 7 * DAY_MS }),
  }).body
  assert.doesNotMatch(empty, /<span class="us-move[^"]*"><span aria-hidden/)
})

test("how this is judged: drawn from the standard", () => {
  const body = numbers("game").body
  assert.match(body, /<details class="us-how"><summary>How this is judged<\/summary>/)
  for (const id of ["never-moved", "under-30-fps"]) {
    const m = STANDARD.find((s) => s.id === id)!
    const r = rule(m)
    assert.ok(
      body.includes(`<th scope="row">${m.label}</th><td>${r.good}</td><td>${r.bad}</td>`),
      id
    )
  }
  assert.match(body, /starting values/)
  assert.match(numbers("audience").body, /visits with a script error<\/th><td>none<\/td>/)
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

test("audience: visits by campaign, drawn only when a visit had a tag; the link builder", () => {
  const page = numbers("audience")
  assert.match(page.body, /<h2 class="pf-h2" id="us-campaigns">Visits by campaign<\/h2>/)
  assert.match(page.body, /<th scope="row">linkedin<\/th><td>premiere-2027-01<\/td><td>\d+<\/td>/)
  // The builder: production's origin whatever the stage, its script on this tab only.
  assert.match(page.body, /<summary>Make a tagged link<\/summary>/)
  assert.match(
    page.body,
    /name="link" type="text" readonly value="https:\/\/strm\.dev\/\?utm_source=linkedin&amp;utm_medium=post&amp;utm_campaign=premiere-2027-01"/
  )
  assert.match(
    page.body,
    /<code>https:\/\/strm\.dev\/cv\/\?utm_source=mail&amp;utm_medium=cv&amp;utm_campaign=premiere-2027-01<\/code>/
  )
  assert.match(page.body, /<code>premiere-2027-01<\/code><\/th><td>campaign<\/td>/)
  assert.match(page.script ?? "", /data-us-builder/)
  assert.equal(numbers("path").script, undefined)
  assert.doesNotMatch(numbers("path").body, /Visits by campaign|Make a tagged link/)

  // No tagged visit: no campaign section; the builder stays.
  const plain = usageFixtureRows().map((r) => {
    if (r.type !== "visit") return r
    const { source: _s, medium: _m, campaign: _c, ...payload } = r.payload
    return { ...r, payload }
  })
  const body = renderUsageNumbers(readUsage(plain, { days: 30, now: NOW }), {
    days: 30,
    stage: "preview",
    tab: "audience",
    findings: findUsage(plain, { days: 30, now: NOW, device: "all" }),
  }).body
  assert.doesNotMatch(body, /Visits by campaign/)
  assert.match(body, /readonly value="https:\/\/strm\.dev\//)
})
