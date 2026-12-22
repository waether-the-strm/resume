import assert from "node:assert/strict"
import { test } from "node:test"
import { buildReport, type FeedbackDb, type Row } from "./feedback-data.ts"
import { buildExport, exportMarkdown } from "./feedback-export.ts"
import {
  feedbackSubmitted,
  type Answers,
  sessionStart,
  type PageContext,
} from "../scripts/testing/events.ts"
import { parseEvent } from "@strm/feedback"
import { fixtureConfig, fixtureRows } from "./feedback-fixture.ts"
import { handleFeedback, isFeedbackPath, type FeedbackEnv } from "./feedback.ts"
import { DeleteUnavailable, memoryInvites, type Invite, type InviteStore } from "./invites.ts"
import { checkTesterPath } from "./tester-path.ts"

const PASSWORD = "correct horse"
const AUTH = `Basic ${btoa(`jan:${PASSWORD}`)}`
const IDS = fixtureConfig.variants.ids

/** A fake D1 that only serves the events; the invitations go through the injected store. */
function eventsDb(rows: Row[]): FeedbackDb {
  return {
    prepare() {
      return {
        async all<T>() {
          return { results: rows as unknown as T[] }
        },
        bind() {
          return {
            async run() {
              throw new Error("unexpected write")
            },
          }
        },
      }
    },
  } as unknown as FeedbackDb
}

function env(rows: Row[] = fixtureRows()): FeedbackEnv {
  return {
    FEEDBACK_PASSWORD: PASSWORD,
    TELEMETRY_DB: eventsDb(rows),
  }
}

const options = (invites: InviteStore) => ({
  hits: new Map<string, number[]>(),
  config: fixtureConfig,
  invites,
})

function call(
  method: string,
  path: string,
  store: InviteStore,
  init: { auth?: string | null; origin?: string; body?: unknown; rows?: Row[] } = {}
): Promise<Response> {
  const headers: Record<string, string> = {}
  const auth = init.auth === undefined ? AUTH : init.auth
  if (auth) headers.authorization = auth
  if (init.origin) headers.origin = init.origin
  if (init.body !== undefined) headers["content-type"] = "application/json"
  const request = new Request(`https://strm.dev${path}`, {
    method,
    headers,
    ...(init.body === undefined
      ? {}
      : { body: typeof init.body === "string" ? init.body : JSON.stringify(init.body) }),
  })
  return handleFeedback(request, env(init.rows), options(store))
}

const post = (store: InviteStore, body: unknown, extra: { origin?: string; rows?: Row[] } = {}) =>
  call("POST", "/_/api/invites", store, { body, ...extra })

/** The fixture with Ada's note carrying an invitation key. */
function keyed(key: string): Row[] {
  return fixtureRows().map((row) => {
    if (row.session_id !== "fixture-ada" || row.event !== "feedback_submitted") return row
    return { ...row, payload: JSON.stringify({ ...JSON.parse(row.payload), inviteKey: key }) }
  })
}

const invite = (over: Partial<Invite>): Invite => ({
  key: "7KQ2MX",
  name: "Ada",
  variant: "a",
  note: "",
  createdAt: "2026-12-16 09:00:00",
  firstSeenAt: null,
  lastSeenAt: null,
  revokedAt: null,
  ...over,
})

test("the invitation paths are routed", () => {
  assert.equal(isFeedbackPath("/_/api/invites"), true)
  assert.equal(isFeedbackPath("/_/api/invites/7KQ2MX"), true)
  assert.equal(isFeedbackPath("/_/api/invitesx"), false)
})

test("each route answers 401 without credentials, and the answer is private", async () => {
  const store = memoryInvites([invite({})])
  const requests: [string, string, unknown?][] = [
    ["GET", "/_/api/invites"],
    ["POST", "/_/api/invites", { name: "Bo" }],
    ["DELETE", "/_/api/invites/7KQ2MX"],
    ["POST", "/_/api/invites/7KQ2MX/restore"],
    ["POST", "/_/api/invites/7KQ2MX/delete"],
    ["POST", "/_/api/invites/delete", { keys: ["7KQ2MX"] }],
    ["POST", "/_/api/invites/revoke", { keys: ["7KQ2MX"] }],
    ["POST", "/_/api/invites/restore", { keys: ["7KQ2MX"] }],
  ]
  for (const [method, path, body] of requests) {
    const response = await call(method, path, store, { auth: null, body })
    assert.equal(response.status, 401, `${method} ${path}`)
    assert.equal(response.headers.get("cache-control"), "no-store")
  }
  assert.equal((await store.list()).length, 1, "nothing was created or revoked")
  assert.equal((await store.find("7KQ2MX"))?.revokedAt, null)
})

test("the list is empty, then filled newest first, with status and feedbackAt", async () => {
  const empty = await call("GET", "/_/api/invites", memoryInvites())
  assert.equal(empty.status, 200)
  assert.equal(empty.headers.get("x-robots-tag"), "noindex")
  assert.deepEqual(await empty.json(), { invites: [] })

  const store = memoryInvites([
    invite({ key: "AAAAAA", name: "Old", createdAt: "2026-12-15 09:00:00" }),
    invite({ key: "BBBBBB", name: "Opened", firstSeenAt: "2026-12-16 10:00:00" }),
    invite({ key: "CCCCCC", name: "Ada", createdAt: "2026-12-16 08:00:00" }),
    invite({ key: "DDDDDD", name: "Gone", revokedAt: "2026-12-16 11:00:00" }),
  ])
  const response = await call("GET", "/_/api/invites", store, { rows: keyed("CCCCCC") })
  const { invites } = (await response.json()) as {
    invites: (Invite & { status: string; feedbackAt: string | null })[]
  }
  assert.deepEqual(
    invites.map((i) => [i.name, i.status]),
    [
      ["Gone", "revoked"],
      ["Opened", "opened"],
      ["Ada", "feedback"],
      ["Old", "created"],
    ]
  )
  const ada = invites.find((i) => i.key === "CCCCCC")
  // Ada's note in the fixture is at 08:06:50 UTC on 14 Dec (410 s after her start).
  assert.match(ada?.feedbackAt ?? "", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  assert.equal(invites.find((i) => i.key === "AAAAAA")?.feedbackAt, null)
})

test("a revoked invitation stays revoked even when its key came back with a note", async () => {
  const store = memoryInvites([invite({ key: "CCCCCC", revokedAt: "2026-12-16 11:00:00" })])
  const response = await call("GET", "/_/api/invites", store, { rows: keyed("CCCCCC") })
  const body = (await response.json()) as { invites: { status: string; feedbackAt: string }[] }
  assert.equal(body.invites[0]?.status, "revoked")
  assert.ok(body.invites[0]?.feedbackAt)
})

test("create with a given variant, a note and a name that is cleaned", async () => {
  const store = memoryInvites()
  const response = await post(store, { name: "  Ada\u0000  ", variant: "c", note: " from Jan " })
  assert.equal(response.status, 201)
  const { invite: made } = (await response.json()) as {
    invite: Invite & { status: string; feedbackAt: string | null }
  }
  assert.equal(made.name, "Ada")
  assert.equal(made.variant, "c")
  assert.equal(made.note, "from Jan")
  assert.equal(made.status, "created")
  assert.equal(made.feedbackAt, null)
  assert.match(made.key, /^[A-HJKMNP-Z2-9]{6}$/)
  assert.equal((await store.list()).length, 1)
})

test("without a variant, creates spread over the variants, counting links not yet answered", async () => {
  const store = memoryInvites()
  const picked: string[] = []
  for (let i = 0; i < IDS.length; i++) {
    const response = await post(store, { name: `T${i}`, variant: "" }, { rows: [] })
    picked.push(((await response.json()) as { invite: Invite }).invite.variant)
  }
  assert.deepEqual(picked, [...IDS], "each variant once before any twice")
  // A revoked link no longer counts, so its variant is the next one to hand out.
  const first = (await store.list()).find((i) => i.variant === IDS[2])
  await call("DELETE", `/_/api/invites/${first?.key}`, store)
  const next = await post(store, { name: "Again" }, { rows: [] })
  assert.equal(((await next.json()) as { invite: Invite }).invite.variant, IDS[2])
})

test("an invitation whose note came back no longer counts as waiting", async () => {
  // The fixture has Ada's rated variant "a" (5 notes). A waiting link for variant "b" (3 notes)
  // makes b 4; an answered one does not.
  const rows = keyed("CCCCCC")
  const waiting = memoryInvites([invite({ key: "BBBBBB", variant: "b" })])
  const answered = memoryInvites([invite({ key: "CCCCCC", variant: "b" })])
  const nextOf = async (store: InviteStore) =>
    ((await (await post(store, { name: "Zed" }, { rows })).json()) as { invite: Invite }).invite
      .variant
  const afterWaiting = await nextOf(waiting)
  const afterAnswered = await nextOf(answered)
  assert.equal(afterAnswered, "b", "b has the fewest rated notes while no link waits")
  assert.notEqual(afterWaiting, afterAnswered)
})

test("create refuses a bad variant, an empty name, a long note, a bad body and a foreign Origin", async () => {
  const store = memoryInvites()
  const cases: [unknown, number, string][] = [
    [{ name: "Bo", variant: "zzz" }, 400, "variant"],
    [{ name: "Bo", variant: 3 }, 400, "variant"],
    [{ name: "   " }, 400, "name"],
    [{ variant: "a" }, 400, "name"],
    [{ name: 7 }, 400, "name"],
    [{ name: "Bo", note: "x".repeat(201) }, 400, "note"],
    [{ name: "Bo", note: 5 }, 400, "note"],
    ["{nope", 400, "invalid"],
    [[1], 400, "invalid"],
  ]
  for (const [body, status, error] of cases) {
    const response = await post(store, body)
    assert.equal(response.status, status, JSON.stringify(body))
    assert.deepEqual(await response.json(), { error })
  }
  const foreign = await post(store, { name: "Bo" }, { origin: "https://evil.example" })
  assert.equal(foreign.status, 403)
  assert.deepEqual(await foreign.json(), { error: "origin" })
  assert.equal((await store.list()).length, 0)
  const own = await post(
    store,
    { name: "Bo", note: "x".repeat(200) },
    { origin: "https://strm.dev" }
  )
  assert.equal(own.status, 201)
})

test("revoke: a known key, an unknown key, a malformed key, a foreign Origin, a wrong method", async () => {
  const store = memoryInvites([invite({})])
  const foreign = await call("DELETE", "/_/api/invites/7KQ2MX", store, {
    origin: "https://evil.example",
  })
  assert.equal(foreign.status, 403)
  assert.equal((await store.find("7KQ2MX"))?.revokedAt, null)

  for (const path of [
    "/_/api/invites/NOPE22",
    "/_/api/invites/short",
    "/_/api/invites/%E0%A4%A",
    "/_/api/invites/",
  ]) {
    const response = await call("DELETE", path, store)
    assert.equal(response.status, 404, path)
    assert.deepEqual(await response.json(), { error: "not found" })
  }
  const ok = await call("DELETE", "/_/api/invites/7kq2mx", store, { origin: "https://strm.dev" })
  assert.equal(ok.status, 200)
  assert.deepEqual(await ok.json(), { revoked: true })
  assert.ok((await store.find("7KQ2MX"))?.revokedAt)

  assert.equal((await call("GET", "/_/api/invites/7KQ2MX", store)).status, 405)
  assert.equal((await call("PUT", "/_/api/invites", store)).status, 405)
})

test("the key reaches the note, the silent session and both exports, and only when present", () => {
  const rows = keyed("CCCCCC").map((row) =>
    row.session_id === "fixture-silent-one"
      ? { ...row, payload: JSON.stringify({ ...JSON.parse(row.payload), inviteKey: "DDDDDD" }) }
      : row
  )
  const report = buildReport(rows, new Date("2026-12-16T09:00:00Z"), fixtureConfig)
  assert.equal(report.notes.find((n) => n.testerName === "Ada")?.inviteKey, "CCCCCC")
  assert.equal(report.notes.find((n) => n.testerName === "Bo")?.inviteKey, "")
  assert.equal(report.silent.find((s) => s.sessionId === "fixture-silent-one")?.inviteKey, "DDDDDD")
  assert.equal(report.silent.find((s) => s.sessionId === "fixture-silent-two")?.inviteKey, "")
  const options = { generatedAt: "2026-12-16T09:00:00Z", persona: null, config: fixtureConfig }
  const json = buildExport(report.notes, options)
  assert.deepEqual(
    json.notes.filter((n) => n.inviteKey).map((n) => [n.tester, n.inviteKey]),
    [["Ada", "CCCCCC"]]
  )
  const markdown = exportMarkdown(report.notes, options)
  assert.equal(markdown.match(/Invitation: /g)?.length, 1)
  assert.ok(markdown.includes("Invitation: CCCCCC."))
})

test("the client builders carry the key, and an empty one without", () => {
  const context: PageContext = {
    sessionId: "session-1",
    testerName: "Ada",
    feedbackLang: "en",
    copy: "a",
    pageLang: "en",
    viewport: { w: 390, h: 664 },
    theme: "light",
    reducedMotion: false,
  }
  assert.equal(sessionStart(context, "").inviteKey, "")
  assert.equal(sessionStart({ ...context, inviteKey: "7KQ2MX" }, "").inviteKey, "7KQ2MX")
  const answers: Answers = {
    scores: { clarity: 4, level: 3, conviction: 5 },
    favorite: "a",
    favoriteReasons: [],
    friction: "",
    signature: "Ada",
  }
  const note = feedbackSubmitted({ ...context, inviteKey: "7KQ2MX" }, "", "submission-1", answers)
  assert.equal(note.inviteKey, "7KQ2MX")
  assert.equal(feedbackSubmitted(context, "", "submission-1", answers).inviteKey, "")
  // What the layer posts is accepted by the Worker's schema, key and all.
  const read = parseEvent(note, fixtureConfig)
  assert.equal(read?.version, 2)
  if (read?.version === 2 && "inviteKey" in read.event) assert.equal(read.event.inviteKey, "7KQ2MX")
})

test("restore clears the revocation: the state returns and the link's key is good again", async () => {
  const store = memoryInvites([
    invite({ firstSeenAt: "2026-12-16 10:00:00", revokedAt: "2026-12-16 11:00:00" }),
  ])
  const response = await call("POST", "/_/api/invites/7KQ2MX/restore", store)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { restored: true })
  assert.equal((await store.find("7KQ2MX"))?.revokedAt, null)
  const list = await (await call("GET", "/_/api/invites", store)).json()
  assert.equal((list as { invites: { status: string }[] }).invites[0]?.status, "opened")

  assert.equal((await call("POST", "/_/api/invites/AAAAAA/restore", store)).status, 404)
  assert.equal((await call("DELETE", "/_/api/invites/7KQ2MX/restore", store)).status, 405)
  assert.equal((await call("POST", "/_/api/invites/7KQ2MX", store)).status, 405)
  assert.equal((await call("POST", "/_/api/invites/7KQ2MX/nope", store)).status, 404)
})

test("revoke and restore many: one request, and it says which were done", async () => {
  const store = memoryInvites([invite({ key: "AAAAAA" }), invite({ key: "BBBBBB" })])
  const keys = ["AAAAAA", "BBBBBB", "CCCCCC", "junk"]
  const revoked = await call("POST", "/_/api/invites/revoke", store, { body: { keys } })
  assert.equal(revoked.status, 200)
  assert.deepEqual(await revoked.json(), {
    done: ["AAAAAA", "BBBBBB"],
    failed: ["CCCCCC", "junk"],
  })
  assert.ok((await store.list()).every((row) => row.revokedAt !== null))
  const restored = await call("POST", "/_/api/invites/restore", store, {
    body: { keys: ["BBBBBB"] },
  })
  assert.deepEqual(await restored.json(), { done: ["BBBBBB"], failed: [] })
  assert.notEqual((await store.find("AAAAAA"))?.revokedAt, null)
  assert.equal((await store.find("BBBBBB"))?.revokedAt, null)

  for (const body of [{}, { keys: [] }, { keys: "AAAAAA" }, { keys: [1] }, []]) {
    const bad = await call("POST", "/_/api/invites/revoke", store, { body })
    assert.equal(bad.status, 400, JSON.stringify(body))
  }
})

test("restore and the bulk routes refuse a foreign Origin", async () => {
  const store = memoryInvites([invite({ revokedAt: "2026-12-16 11:00:00" })])
  for (const path of [
    "/_/api/invites/7KQ2MX/restore",
    "/_/api/invites/restore",
    "/_/api/invites/7KQ2MX/delete",
    "/_/api/invites/delete",
  ]) {
    const response = await call("POST", path, store, {
      body: { keys: ["7KQ2MX"] },
      origin: "https://evil.example",
    })
    assert.equal(response.status, 403, path)
  }
  assert.notEqual((await store.find("7KQ2MX"))?.revokedAt, null)
})

const gate = async (key: string, store: InviteStore) => {
  const checked = await checkTesterPath(new Request(`https://strm.dev/t/?k=${key}`), store)
  return "refuse" in checked ? checked.refuse.status : 200
}

test("delete: only a revoked one; gone from the list, never restored, its link stays closed", async () => {
  const store = memoryInvites([invite({ key: "AAAAAA" }), invite({ key: "BBBBBB" })])
  assert.equal((await call("POST", "/_/api/invites/AAAAAA/delete", store)).status, 404, "live")
  assert.equal(await gate("AAAAAA", store), 200)
  await store.revoke("AAAAAA")
  const response = await call("POST", "/_/api/invites/AAAAAA/delete", store)
  assert.deepEqual(await response.json(), { deleted: true })
  const list = (await (await call("GET", "/_/api/invites", store)).json()) as { invites: Invite[] }
  assert.deepEqual(
    list.invites.map((i) => i.key),
    ["BBBBBB"]
  )
  assert.equal((await call("POST", "/_/api/invites/AAAAAA/restore", store)).status, 404)
  assert.equal(await gate("AAAAAA", store), 302)
})

test("delete many says which were done", async () => {
  const store = memoryInvites([
    invite({ key: "AAAAAA", revokedAt: "2026-12-16 11:00:00" }),
    invite({ key: "BBBBBB" }),
  ])
  const body = { keys: ["AAAAAA", "BBBBBB"] }
  const response = await call("POST", "/_/api/invites/delete", store, { body })
  assert.deepEqual(await response.json(), { done: ["AAAAAA"], failed: ["BBBBBB"] })
})

test("before migration 0007 the delete routes answer 503 in words", async () => {
  const store: InviteStore = {
    ...memoryInvites([invite({ revokedAt: "2026-12-16 11:00:00" })]),
    delete: async () => {
      throw new DeleteUnavailable()
    },
  }
  for (const [path, body] of [
    ["/_/api/invites/7KQ2MX/delete", undefined],
    ["/_/api/invites/delete", { keys: ["7KQ2MX"] }],
  ] as const) {
    const response = await call("POST", path, store, { body })
    assert.equal(response.status, 503, path)
    assert.match(((await response.json()) as { error: string }).error, /migration 0007/)
  }
})
