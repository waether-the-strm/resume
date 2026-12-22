import assert from "node:assert/strict"
import { test } from "node:test"
import { buildReport, type FeedbackDb, type Row } from "./feedback-data.ts"
import { fixtureConfig, fixtureRows } from "./feedback-fixture.ts"
import { renderPage } from "./feedback-page.ts"
import { handleFeedback, type FeedbackEnv, type InviteView } from "./feedback.ts"
import { memoryInvites } from "./invites.ts"

// The Invitations view (#291), which replaced the tester-link generator. Rendered from the
// invitations the page is given; the script is not run here (the Playwright spec does that).

const NOW = new Date("2026-12-14T09:00:00Z")
const report = (rows: Row[] = fixtureRows()) => buildReport(rows, NOW, fixtureConfig)

const invite = (over: Partial<InviteView>): InviteView => ({
  key: "7KQ2MX",
  name: "Ada",
  variant: "a",
  note: "",
  createdAt: "2026-12-16 09:00:00",
  firstSeenAt: null,
  lastSeenAt: null,
  revokedAt: null,
  status: "created",
  feedbackAt: null,
  ...over,
})

/** The section on its own, so a check cannot be satisfied by the rest of the page. */
function section(html: string): string {
  const start = html.indexOf('<section class="fr-room fr-gen fr-inv"')
  return html.slice(start, html.indexOf("</section>", start))
}
const page = (invites: InviteView[] | null | undefined, rows?: Row[], search = ""): string =>
  renderPage(report(rows), {
    room: "invites",
    config: fixtureConfig,
    invites,
    url: new URL(`https://strm.dev/_/feedback/invites/${search}`),
  })
const rowsOf = (html: string): string[] =>
  html
    .match(/<li class="fr-inv-row[^"]*"[^>]*>[\s\S]*?<\/li>/g)
    ?.filter((row) => !row.includes('data-key=""')) ?? []

/** The fixture with Ada's note carrying an invitation key. */
function keyed(key: string): Row[] {
  return fixtureRows().map((row) => {
    if (row.session_id !== "fixture-ada" || row.event !== "feedback_submitted") return row
    return { ...row, payload: JSON.stringify({ ...JSON.parse(row.payload), inviteKey: key }) }
  })
}

test("with no invitations the view says so, once, and keeps the creation dialog", () => {
  const html = section(page([]))
  assert.ok(html.includes('id="fr-inv-empty">No invitations yet.</p>'))
  assert.ok(!/id="fr-inv-empty"[^>]*hidden/.test(html))
  assert.equal(rowsOf(html).length, 0)
  assert.ok(html.includes('<dialog class="fr-inv-dlg" id="fr-inv-dialog"'))
  // No option for the default copy: an empty variant means "auto" to the API.
  assert.ok(html.includes('<option value="a">A</option>'))
  assert.ok(!html.includes('<option value="">Default'))
})

test("the list shows each status with its dates, note and controls, in the order given", () => {
  const invites = [
    invite({ key: "AAAAAA", name: "Newest", note: "Met at a meetup" }),
    invite({
      key: "BBBBBB",
      name: "Opened",
      status: "opened",
      firstSeenAt: "2026-12-15 10:00:00",
      lastSeenAt: "2026-12-15 12:30:00",
    }),
    invite({
      key: "CCCCCC",
      name: "Answered",
      status: "feedback",
      firstSeenAt: "2026-12-15 10:00:00",
      lastSeenAt: "2026-12-15 10:00:00",
      feedbackAt: "2026-12-15T10:20:00.000Z",
    }),
    invite({ key: "DDDDDD", name: "Gone", status: "revoked", revokedAt: "2026-12-16 11:00:00" }),
  ]
  const rows = [
    ...rowsOf(section(page(invites))),
    ...rowsOf(section(page(invites, undefined, "?view=revoked"))),
  ]
  assert.equal(rows.length, 4)
  assert.deepEqual(
    rows.map((row) => /data-status="(\w+)"/.exec(row)?.[1]),
    ["created", "opened", "feedback", "revoked"]
  )
  assert.deepEqual(
    rows.map((row) => /data-slot="status">([\w ]+)</.exec(row)?.[1]),
    ["not opened", "opened", "answered", "revoked"]
  )
  // Dates are the page's format, in Oslo time: 09:00 UTC is 10:00.
  assert.ok(rows[0]?.includes("Created 16 Dec 2026, 10:00"))
  assert.ok(rows[1]?.includes("First opened 15 Dec 2026, 11:00"))
  assert.ok(rows[1]?.includes("Last opened 15 Dec 2026, 13:30"))
  assert.ok(rows[2]?.includes("Feedback 15 Dec 2026, 11:20"))
  assert.ok(rows[0]?.includes("Met at a meetup"))
  assert.ok(rows[0]?.includes("Variant A"))
  // The revoked card says what it was, and every card has a checkbox that names its tester.
  assert.ok(rows[3]?.includes('data-slot="was">· not opened<'))
  assert.ok(rows[0]?.includes('<span class="fr-sr">Select Newest</span>'))
  // Copy and Revoke for a live link; Restore alone for a revoked one.
  for (const row of rows.slice(0, 3))
    assert.ok(row.includes("data-copy") && row.includes("data-revoke"))
  assert.ok(rows[3]?.includes("data-restore"))
  assert.ok(!rows[3]?.includes("data-copy") && !rows[3]?.includes("data-revoke"))
  assert.ok(!rows[3]?.includes('href="/t/'))
})

test("each link is a relative anchor with the key, and the variant only when it has one", () => {
  const html = section(
    page([
      invite({ key: "AAAAAA", name: "Zed Tester", variant: "b" }),
      invite({ key: "BBBBBB", name: "Yan", variant: "" }),
    ])
  )
  assert.ok(html.includes('data-slot="link" href="/t/?tester=Zed+Tester&amp;k=AAAAAA&amp;copy=b"'))
  assert.ok(html.includes('data-slot="link" href="/t/?tester=Yan&amp;k=BBBBBB"'))
  assert.ok(!html.includes("copy=&"))
})

test("a hostile name and note cannot close a tag or the script", () => {
  const hostile = '"><img src=x onerror=alert(1)></script><script>alert(2)</script>'
  const html = page([invite({ name: hostile, note: hostile })])
  const part = section(html)
  assert.ok(!part.includes("<img") && !part.includes("<script>alert"))
  assert.ok(part.includes("&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"))
  // The link carries it percent-encoded, so the attribute stays whole.
  assert.ok(/href="\/t\/\?tester=%22%3E%3Cimg/.test(part))
  // Nothing in the whole page opens a tag of its own from the tester's text.
  assert.ok(!html.includes("<img src=x") && !html.includes("<script>alert(2)"))
  // The template and the embedded data come from the page, not the tester.
  const data = html.slice(html.indexOf('id="fr-inv-data"'))
  assert.ok(!data.slice(0, data.indexOf("</script>")).includes(hostile))
})

test("an invitation with feedback links to its note, and a revoked one keeps that link", () => {
  const rows = keyed("CCCCCC")
  const html = section(
    page(
      [
        invite({
          key: "CCCCCC",
          name: "Ada",
          status: "feedback",
          feedbackAt: "2026-12-14T08:06:00Z",
        }),
        invite({ key: "EEEEEE", name: "Quiet", status: "opened" }),
      ],
      rows
    )
  )
  assert.ok(html.includes('class="fr-inv-notelink" href="/_/feedback/#note-sub-ada-0001"'))
  assert.equal((html.match(/fr-inv-notelink/g) ?? []).length, 1)
  const revoked = section(
    page(
      [invite({ key: "CCCCCC", status: "revoked", revokedAt: "2026-12-16 11:00:00" })],
      rows,
      "?view=revoked"
    )
  )
  assert.ok(revoked.includes("fr-inv-notelink"))
  // Under a persona filter the hash may point at a hidden card, so the link asks for the note.
  const filtered = renderPage(report(rows), {
    room: "invites",
    config: fixtureConfig,
    persona: "founder",
    invites: [invite({ key: "CCCCCC", status: "feedback", feedbackAt: "2026-12-14T08:06:00Z" })],
  })
  assert.ok(section(filtered).includes('href="/_/feedback/?note=sub-ada-0001"'))
})

const five = [
  invite({ key: "AAAAAA", name: "Ann" }),
  invite({ key: "BBBBBB", status: "opened", firstSeenAt: "2026-12-15 10:00:00" }),
  invite({ key: "CCCCCC", status: "feedback", feedbackAt: "2026-12-15T10:20:00.000Z" }),
  invite({ key: "DDDDDD", status: "revoked", revokedAt: "2026-12-16 11:00:00" }),
  invite({ key: "EEEEEE", status: "revoked", revokedAt: "2026-12-16 11:00:00" }),
]
const seg = (html: string, id: string): string => {
  const match = new RegExp(
    `data-filter="${id}"[^>]*>(?:<i[^>]*></i>)?([^<]*)<span class="fr-count">(\\d+)`
  ).exec(html)
  return `${match?.[1]?.trim()} ${match?.[2]}`
}
const keys = (html: string): (string | undefined)[] =>
  rowsOf(html).map((row) => /data-key="(\w+)"/.exec(row)?.[1])

test("two views in the address, Active by default; the state filter's counts add up to Active", () => {
  const html = section(page(five))
  assert.deepEqual(keys(html), ["AAAAAA", "BBBBBB", "CCCCCC"])
  assert.ok(
    html.includes('data-view="active" aria-current="page">Active <span class="fr-count">3<')
  )
  assert.ok(html.includes('href="/_/feedback/invites/?view=revoked" data-view="revoked">Revoked'))
  assert.equal(seg(html, "any"), "Any state 3")
  assert.equal(seg(html, "created"), "not opened 1")
  assert.equal(seg(html, "opened"), "opened 1")
  assert.equal(seg(html, "feedback"), "answered 1")
  assert.ok(!/>\s*All\b/.test(html), "no control is called All")

  const revoked = section(page(five, undefined, "?view=revoked"))
  assert.deepEqual(keys(revoked), ["DDDDDD", "EEEEEE"])
  assert.ok(!revoked.includes('id="fr-inv-filter"'))
  // Anything unknown is the default view.
  assert.deepEqual(keys(section(page(five, undefined, "?view=nope&state=nope"))), keys(html))
})

test("the state filter is links: the address dims the other cards without a script", () => {
  const html = section(page(five, undefined, "?state=opened"))
  assert.ok(html.includes('href="/_/feedback/invites/?state=opened" aria-current="true"'))
  const off = rowsOf(html).map((row) => row.includes('class="fr-inv-row is-off"'))
  assert.deepEqual(off, [true, false, true])
})

test("an empty view says so", () => {
  const none = section(page(five.slice(0, 3), undefined, "?view=revoked"))
  assert.ok(none.includes('id="fr-inv-viewempty">No revoked invitations.</p>'))
  assert.ok(section(page(five.slice(3))).includes('id="fr-inv-viewempty">No active invitations.<'))
})

test("the split counts rated notes plus open invitations, and names the next variant", () => {
  // Rated: default 4, A 5, B 3, C 4, D 4. Without invitations the next copy is B.
  const none = section(page([]))
  assert.ok(none.includes("Next variant: <strong>B</strong>"))
  assert.ok(none.includes('data-variant="b" data-rated="3" data-open="0"'))
  assert.ok(none.includes("Auto, next is B"))
  // Two open links for B (one created, one opened) make it 5: B is no longer next; the first copy with 4 is the default.
  // A revoked one and one with feedback do not count.
  const html = section(
    page([
      invite({ key: "AAAAAA", variant: "b" }),
      invite({ key: "BBBBBB", variant: "b", status: "opened" }),
      invite({ key: "CCCCCC", variant: "c", status: "revoked", revokedAt: "2026-12-16 11:00:00" }),
      invite({
        key: "DDDDDD",
        variant: "c",
        status: "feedback",
        feedbackAt: "2026-12-15T10:20:00Z",
      }),
    ])
  )
  assert.ok(html.includes('data-variant="b" data-rated="3" data-open="2"'))
  assert.ok(/data-variant="b"[^>]*>[\s\S]*? \+ 2 open/.test(html))
  assert.ok(html.includes('data-variant="c" data-rated="4" data-open="0"'))
  assert.ok(html.includes("Next variant: <strong>Default</strong>"))
  assert.ok(html.includes("Auto, next is Default"))
})

test("when the invitations cannot be read the page says so and still renders", () => {
  const html = page(null)
  const part = section(html)
  assert.ok(part.includes("The invitations could not be read."))
  assert.ok(!part.includes("fr-inv-dialog") && !part.includes("fr-inv-list"))
  // The notes page does not depend on them.
  const notes = renderPage(report(), { config: fixtureConfig, invites: null })
  assert.ok(notes.includes('<h1 class="pf-title">Notes</h1>') && notes.includes('class="fr-card '))
})

test("the page route reads the invitations once and renders them; a failing store gives the line", async () => {
  const eventsDb = {
    prepare() {
      return {
        async all<T>() {
          return { results: fixtureRows() as unknown as T[] }
        },
      }
    },
  } as unknown as FeedbackDb
  const env: FeedbackEnv = { FEEDBACK_PASSWORD: "correct horse", TELEMETRY_DB: eventsDb }
  const get = (invites: ReturnType<typeof memoryInvites>) =>
    handleFeedback(
      new Request("https://strm.dev/_/feedback/invites/", {
        headers: { authorization: `Basic ${btoa("jan:correct horse")}` },
      }),
      env,
      { hits: new Map(), config: fixtureConfig, invites }
    )
  const store = memoryInvites()
  await store.create({ name: "Route Tester", variant: "b", note: "" })
  const html = await (await get(store)).text()
  assert.ok(section(html).includes("Route Tester"))
  const broken = { ...store, list: async () => Promise.reject(new Error("no such table")) }
  const failed = await get(broken)
  assert.equal(failed.status, 200)
  assert.ok((await failed.text()).includes("The invitations could not be read."))
})
