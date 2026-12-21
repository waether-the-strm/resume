import assert from "node:assert/strict"
import { test } from "node:test"
import { memoryBoard } from "./board.ts"
import { fixtureConfig, fixtureRows } from "./feedback-fixture.ts"
import { buildReport } from "./feedback-data.ts"
import { memoryInvites } from "./invites.ts"
import { handlePrivate, type PrivateEnv } from "./private.ts"

const ENV: PrivateEnv = {
  FEEDBACK_PASSWORD: "pw",
  ASSETS: { fetch: async () => new Response("missing", { status: 404 }) },
}
const basic = (path: string, method = "GET") =>
  new Request(`https://pr-1-strm-dev.example.workers.dev${path}`, {
    method,
    headers: { authorization: `Basic ${btoa("jan:pw")}` },
  })

test("the gate is first: no password, no room, not even a placeholder", async () => {
  for (const path of ["/_/", "/_/usage/", "/_/releases/", "/_/nothing/"]) {
    const response = await handlePrivate(
      new Request(`https://pr-1-strm-dev.example.workers.dev${path}`),
      ENV
    )
    assert.equal(response.status, 401, path)
  }
})

test("every soon and planned room under /_/ answers with the frame, after the gate", async () => {
  const { ROOMS } = await import("../lib/private-rooms.ts")
  const rooms = ROOMS.filter((r) => r.status !== "live" && r.path.startsWith("/_/"))
  assert.ok(rooms.length >= 7)
  for (const room of rooms) {
    const response = await handlePrivate(basic(room.path), ENV)
    assert.equal(response.status, 200, room.path)
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    const html = await response.text()
    assert.match(html, new RegExp(`<h1 class="pf-title">${room.title}</h1>`), room.path)
    assert.match(html, /Tracked in/, room.path)
    assert.match(html, /aria-current="page"/, room.path)
  }
})

test("a placeholder links its issue on GitHub", async () => {
  const html = await (await handlePrivate(basic("/_/usage/"), ENV)).text()
  assert.match(html, /href="https:\/\/github.com\/waether-the-strm\/resume\/issues\/415"/)
  const releases = await (await handlePrivate(basic("/_/releases/"), ENV)).text()
  assert.match(
    releases,
    /ADR 0023, <a href="https:\/\/github.com\/waether-the-strm\/resume\/issues\/487"/
  )
})

test("a room without its slash redirects; an unknown address is still a 404; a POST is 405", async () => {
  const redirect = await handlePrivate(basic("/_/usage"), ENV)
  assert.equal(redirect.status, 301)
  assert.equal(
    redirect.headers.get("location"),
    "https://pr-1-strm-dev.example.workers.dev/_/usage/"
  )
  assert.equal((await handlePrivate(basic("/_/nothing-here/"), ENV)).status, 404)
  assert.equal((await handlePrivate(basic("/_/usage/", "POST"), ENV)).status, 405)
  assert.equal((await handlePrivate(basic("/_/", "POST"), ENV)).status, 405)
})

test("the Overview shows the three numbers from the stores, and the planned tiles are marked", async () => {
  const now = new Date()
  const report = buildReport(fixtureRows(), now, fixtureConfig)
  const response = await handlePrivate(basic("/_/"), ENV, {
    report: async () => report,
    invites: memoryInvites(),
    board: memoryBoard([
      { name: "Ada", ms: 12_000, at: now.toISOString(), stage: "preview", hidden: false },
      { name: "Old", ms: 13_000, at: "2020-01-01 00:00:00", stage: "preview", hidden: false },
      { name: "Gone", ms: 14_000, at: now.toISOString(), stage: "preview", hidden: true },
    ]),
  })
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.match(html, /data-count-value="boardWeek">1</)
  assert.match(html, /data-count-value="invitesOpen">0</)
  assert.match(html, /data-count-value="notesNew">\d+</)
  assert.match(html, /class="ui-stat is-planned" href="\/_\/plan\/"/)
  assert.match(html, /commits on rebuild not yet released/)
  assert.match(html, /<a href="\/lab\/">Lab<\/a>/)
  // The notes' times travel with the page for "new since your last visit".
  assert.match(html, /fr-seen/)
})

test("a failed read is a dash and 'could not read', never a failed page", async () => {
  const boom = async () => {
    throw new Error("down")
  }
  const response = await handlePrivate(basic("/_/"), ENV, {
    report: boom,
    invites: { ...memoryInvites(), list: boom },
    board: { ...memoryBoard(), all: boom },
  })
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.match(html, /data-count-value="notesNew">–</)
  assert.match(html, /notes in the last 7 days: could not read/)
  assert.match(html, /data-count-value="boardWeek">–</)
})
