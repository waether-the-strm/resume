import assert from "node:assert/strict"
import { test } from "node:test"
import { memoryInvites, type Invite, type InviteStore } from "./invites.ts"
import { checkTesterPath, CLOSED, handleTesterPath, isTesterPath } from "./tester-path.ts"

const origin = "https://strm.dev"

const invite = (key: string, revokedAt: string | null = null): Invite => ({
  key,
  name: "Ada",
  variant: "",
  note: "",
  createdAt: "2026-12-16 09:00:00",
  firstSeenAt: null,
  lastSeenAt: null,
  revokedAt,
})

const VALID = "7KQ2MX"
const REVOKED = "8NP3RT"

function setup() {
  const store = memoryInvites([invite(VALID), invite(REVOKED, "2026-12-16 10:00:00")])
  const seen: string[] = []
  const original = store.seen
  store.seen = async (key) => {
    seen.push(key)
    return original(key)
  }
  const waiting: Promise<unknown>[] = []
  const env = {
    ASSETS: {
      async fetch(input: Request | string) {
        const url = new URL(typeof input === "string" ? input : input.url)
        if (url.pathname === "/t/")
          return new Response("home", { headers: { "content-type": "text/html" } })
        return new Response("Not found", { status: 404 })
      },
    },
  }
  return { store, seen, env, waiting, waitUntil: (p: Promise<unknown>) => void waiting.push(p) }
}

function expectClosed(res: Response) {
  assert.equal(res.status, 302)
  assert.equal(res.headers.get("location"), "/#closed")
  assert.equal(CLOSED, "/#closed")
}

test("isTesterPath: /t and everything under it, nothing that only starts with t", () => {
  for (const path of ["/t", "/t/", "/t/x"]) assert.equal(isTesterPath(path), true, path)
  for (const path of ["/", "/tt", "/tools/", "/cv/", "/pl/t/", "/api/telemetry"])
    assert.equal(isTesterPath(path), false, path)
})

test("a valid key gets the page with the three headers, and the visit is noted once", async () => {
  const t = setup()
  const res = await handleTesterPath(new Request(`${origin}/t/?tester=Ada&k=${VALID}`), t.env, {
    invites: t.store,
    waitUntil: t.waitUntil,
  })
  await Promise.all(t.waiting)
  assert.equal(res.status, 200)
  assert.equal(await res.text(), "home")
  assert.equal(res.headers.get("content-type"), "text/html")
  assert.equal(res.headers.get("x-robots-tag"), "noindex")
  assert.equal(res.headers.get("cache-control"), "private, no-store")
  assert.equal(res.headers.get("referrer-policy"), "same-origin")
  assert.deepEqual(t.seen, [VALID])
  assert.notEqual((await t.store.find(VALID))?.firstSeenAt, null)
})

test("a lower-case key is accepted", async () => {
  const t = setup()
  const res = await handleTesterPath(new Request(`${origin}/t/?k=${VALID.toLowerCase()}`), t.env, {
    invites: t.store,
    waitUntil: t.waitUntil,
  })
  assert.equal(res.status, 200)
  assert.deepEqual(t.seen, [VALID])
})

test("HEAD gets the headers without a body and does not note a visit", async () => {
  const t = setup()
  const res = await handleTesterPath(
    new Request(`${origin}/t/?k=${VALID}`, { method: "HEAD" }),
    t.env,
    { invites: t.store, waitUntil: t.waitUntil }
  )
  assert.equal(res.status, 200)
  assert.equal(await res.text(), "")
  assert.equal(res.headers.get("x-robots-tag"), "noindex")
  assert.deepEqual(t.seen, [])
})

test("/t without the slash is checked too: a key passes to the assets router, none is refused", async () => {
  const t = setup()
  const options = { invites: t.store, waitUntil: t.waitUntil }
  const bare = await handleTesterPath(new Request(`${origin}/t?k=${VALID}`), t.env, options)
  assert.notEqual(bare.status, 302)
  assert.equal(bare.headers.get("referrer-policy"), "same-origin")
  expectClosed(await handleTesterPath(new Request(`${origin}/t`), t.env, options))
})

test("no key, a malformed key, an unknown key and a revoked key are sent to /#closed", async () => {
  const t = setup()
  const options = { invites: t.store, waitUntil: t.waitUntil }
  for (const query of [
    "",
    "?tester=Ada",
    "?k=",
    "?k=abc",
    "?k=7KQ2M0",
    "?k=7KQ2MXX",
    "?k=ZZZZZZ",
    `?k=${REVOKED}`,
  ]) {
    expectClosed(await handleTesterPath(new Request(`${origin}/t/${query}`), t.env, options))
  }
  assert.deepEqual(t.seen, [])
})

test("without a database binding the gate is closed", async () => {
  const t = setup()
  expectClosed(await handleTesterPath(new Request(`${origin}/t/?k=${VALID}`), t.env))
})

test("a store that throws refuses and logs", async () => {
  const t = setup()
  const broken: InviteStore = {
    ...t.store,
    async find() {
      throw new Error("d1 is down")
    },
  }
  const log = console.log
  const lines: unknown[] = []
  console.log = (line: unknown) => void lines.push(line)
  try {
    expectClosed(
      await handleTesterPath(new Request(`${origin}/t/?k=${VALID}`), t.env, { invites: broken })
    )
  } finally {
    console.log = log
  }
  assert.equal(lines.length, 1)
})

test("checkTesterPath answers with the key, or with the refusal", async () => {
  const t = setup()
  assert.deepEqual(await checkTesterPath(new Request(`${origin}/t/?k=${VALID}`), t.store), {
    key: VALID,
  })
  const refused = await checkTesterPath(new Request(`${origin}/t/?k=${REVOKED}`), t.store)
  assert.ok("refuse" in refused)
  assert.equal(refused.refuse.headers.get("location"), "/#closed")
})
