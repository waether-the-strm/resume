import assert from "node:assert/strict"
import { test } from "node:test"
import {
  d1Invites,
  inviteStatus,
  KEY_ALPHABET,
  KEY_LENGTH,
  memoryInvites,
  newKey,
  readKey,
  SQL,
  DeleteUnavailable,
  type Invite,
  type InviteDb,
} from "./invites.ts"

const blank: Invite = {
  key: "7KQ2MX",
  name: "Ada",
  variant: "a",
  note: "",
  createdAt: "2026-12-16 09:00:00",
  firstSeenAt: null,
  lastSeenAt: null,
  revokedAt: null,
}

test("a key is KEY_LENGTH characters of the alphabet, with no lookalikes", () => {
  for (let i = 0; i < 500; i++) {
    const key = newKey()
    assert.equal(key.length, KEY_LENGTH)
    assert.ok(
      [...key].every((c) => KEY_ALPHABET.includes(c)),
      key
    )
  }
  assert.equal(KEY_ALPHABET.length, 31)
  for (const bad of "01OIL") assert.ok(!KEY_ALPHABET.includes(bad), bad)
})

test("newKey maps bytes without bias: bytes at or above 248 are redrawn", () => {
  // 248 = 8 * 31. 0 -> A, 30 -> 9, 31 -> A again; 248..255 are skipped.
  const queue = [255, 248, 0, 30, 31, 251, 1, 2, 3, 4, 5, 6, 7, 8]
  const fill = (bytes: Uint8Array): Uint8Array => {
    bytes.fill(255)
    queue.splice(0, bytes.length).forEach((b, i) => (bytes[i] = b))
    return bytes
  }
  assert.equal(newKey(fill), "A9ABCD")
})

test("newKey gives up when the source offers nothing usable", () => {
  assert.throws(() => newKey((bytes) => bytes.fill(255)), /random/)
})

test("readKey upper-cases and trims; junk gives an empty string", () => {
  assert.equal(readKey("7kq2mx"), "7KQ2MX")
  assert.equal(readKey("  7KQ2MX "), "7KQ2MX")
  for (const junk of [
    "",
    "7KQ2M",
    "7KQ2MXX",
    "7KQ2M0",
    "7KQ2MO",
    "7KQ2M1",
    "7KQ2MI",
    "7KQ2ML",
    "7KQ-MX",
    undefined,
    null,
    42,
    {},
  ]) {
    assert.equal(readKey(junk), "", String(junk))
  }
})

test("inviteStatus: revoked beats feedback beats opened beats created", () => {
  const opened = { ...blank, firstSeenAt: "2026-12-16 10:00:00" }
  const revoked = { ...opened, revokedAt: "2026-12-16 11:00:00" }
  const note = "2026-12-16T10:30:00.000Z"
  assert.equal(inviteStatus(blank, null), "created")
  assert.equal(inviteStatus(opened, null), "opened")
  assert.equal(inviteStatus(opened, note), "feedback")
  assert.equal(inviteStatus(blank, note), "feedback")
  assert.equal(inviteStatus(revoked, note), "revoked")
  assert.equal(inviteStatus(revoked, null), "revoked")
})

interface Call {
  sql: string
  values: unknown[] | null
  how: "run" | "all" | "first"
}

/** Records every statement and answers from a script. */
function fakeD1(answer: (call: Call) => unknown): InviteDb & { calls: Call[] } {
  const calls: Call[] = []
  const statement = (sql: string, values: unknown[] | null) => {
    const ask = (how: Call["how"]) => {
      const call = { sql, values, how }
      calls.push(call)
      return answer(call)
    }
    return {
      run: async () => ask("run") as { meta?: { changes?: number } },
      all: async () => ask("all") as { results: never[] },
      first: async () => ask("first") as never,
    }
  }
  return {
    calls,
    prepare: (sql) => ({
      ...statement(sql, null),
      bind: (...values: unknown[]) => statement(sql, values),
    }),
  }
}

test("d1 create inserts a drawn key, then reads the row back", async () => {
  const db = fakeD1((call) => (call.how === "run" ? { meta: { changes: 1 } } : { ...blank }))
  const made = await d1Invites(db).create({ name: "Ada", variant: "a", note: "from Jan" })
  assert.equal(made.name, "Ada")
  const [insert, read] = db.calls
  assert.equal(insert?.sql, SQL.create)
  assert.match(String(insert?.values?.[0]), /^[A-HJKMNP-Z2-9]{6}$/)
  assert.deepEqual(insert?.values?.slice(1), ["Ada", "a", "from Jan"])
  assert.equal(read?.sql, SQL.find)
  assert.deepEqual(read?.values, [insert?.values?.[0]])
})

test("d1 create draws again on a collision, and throws after a few", async () => {
  let runs = 0
  const once = fakeD1((call) => {
    if (call.how === "first") return { ...blank }
    runs += 1
    return { meta: { changes: runs === 1 ? 0 : 1 } }
  })
  await d1Invites(once).create({ name: "Ada", variant: "", note: "" })
  assert.equal(once.calls.filter((c) => c.how === "run").length, 2)
  const never = fakeD1(() => ({ meta: { changes: 0 } }))
  await assert.rejects(d1Invites(never).create({ name: "Ada", variant: "", note: "" }), /key/)
  assert.equal(never.calls.length, 5)
})

test("d1 list, find, seen and revoke send the SQL and the bound key", async () => {
  const db = fakeD1((call) => {
    if (call.how === "all") return { results: [blank] }
    if (call.how === "first") return call.values?.[0] === "7KQ2MX" ? { ...blank } : null
    return { meta: { changes: call.values?.[0] === "7KQ2MX" ? 1 : 0 } }
  })
  const store = d1Invites(db)
  assert.deepEqual(await store.list(), [blank])
  assert.equal((await store.find("7KQ2MX"))?.name, "Ada")
  assert.equal(await store.find("NOPE22"), null)
  await store.seen("7KQ2MX")
  assert.equal(await store.revoke("7KQ2MX"), true)
  assert.equal(await store.revoke("NOPE22"), false)
  assert.equal(await store.restore("7KQ2MX"), true)
  assert.equal(await store.restore("NOPE22"), false)
  assert.deepEqual(
    db.calls.map((c) => [c.sql, c.values]),
    [
      [SQL.listWithDeleted, null],
      [SQL.find, ["7KQ2MX"]],
      [SQL.find, ["NOPE22"]],
      [SQL.seen, ["7KQ2MX"]],
      [SQL.revoke, ["7KQ2MX"]],
      [SQL.revoke, ["NOPE22"]],
      [SQL.restoreKept, ["7KQ2MX"]],
      [SQL.restoreKept, ["NOPE22"]],
    ]
  )
})

test("the SQL keeps an existing first_seen_at and an existing revoked_at, and lists newest first", () => {
  assert.match(SQL.seen, /first_seen_at = COALESCE\(first_seen_at, datetime\('now'\)\)/)
  assert.match(SQL.seen, /last_seen_at = datetime\('now'\)/)
  assert.match(SQL.revoke, /revoked_at = COALESCE\(revoked_at, datetime\('now'\)\)/)
  assert.match(SQL.list, /ORDER BY created_at DESC, rowid DESC$/)
  assert.match(SQL.create, /ON CONFLICT\(key\) DO NOTHING/)
})

test("the memory store creates, finds, marks seen once, revokes once and lists newest first", async () => {
  let clock = Date.parse("2026-12-16T09:00:00Z")
  const store = memoryInvites([], () => new Date(clock))
  const ada = await store.create({ name: "Ada", variant: "a", note: "" })
  assert.match(ada.key, /^[A-HJKMNP-Z2-9]{6}$/)
  assert.equal(ada.createdAt, "2026-12-16 09:00:00")
  assert.equal(ada.firstSeenAt, null)
  const bo = await store.create({ name: "Bo", variant: "", note: "n" })
  assert.deepEqual(
    (await store.list()).map((i) => i.name),
    ["Bo", "Ada"],
    "the same second: the later one first"
  )
  clock += 3_600_000
  const cy = await store.create({ name: "Cy", variant: "b", note: "" })
  assert.deepEqual(
    (await store.list()).map((i) => i.name),
    ["Cy", "Bo", "Ada"]
  )
  assert.equal((await store.find(bo.key))?.note, "n")
  assert.equal(await store.find("NOPE22"), null)

  await store.seen(ada.key)
  clock += 60_000
  await store.seen(ada.key)
  const seen = await store.find(ada.key)
  assert.equal(seen?.firstSeenAt, "2026-12-16 10:00:00")
  assert.equal(seen?.lastSeenAt, "2026-12-16 10:01:00")
  await store.seen("NOPE22")

  assert.equal(await store.revoke(cy.key), true)
  const first = (await store.find(cy.key))?.revokedAt
  clock += 60_000
  assert.equal(await store.revoke(cy.key), true)
  assert.equal((await store.find(cy.key))?.revokedAt, first)
  assert.equal(await store.revoke("NOPE22"), false)

  assert.equal(await store.restore(cy.key), true)
  assert.equal((await store.find(cy.key))?.revokedAt, null)
  assert.equal(await store.restore("NOPE22"), false)
})

test("the memory store draws again on a collision and does not share its rows with the caller", async () => {
  const keys = ["AAAAAA", "AAAAAA", "BBBBBB"]
  const store = memoryInvites([], undefined, () => keys.shift() ?? "CCCCCC")
  await store.create({ name: "Ada", variant: "", note: "" })
  const second = await store.create({ name: "Bo", variant: "", note: "" })
  assert.equal(second.key, "BBBBBB")
  second.name = "changed"
  assert.equal((await store.find("BBBBBB"))?.name, "Bo")
  const seeded = memoryInvites([blank])
  assert.equal((await seeded.find("7KQ2MX"))?.name, "Ada")
})

/** D1 before migration 0007: any statement that names the column fails, as D1 words it. */
const unmigrated = () =>
  fakeD1((call) => {
    if (call.sql.includes("deleted_at")) {
      throw new Error("D1_ERROR: no such column: deleted_at: SQLITE_ERROR")
    }
    if (call.how === "all") return { results: [{ ...blank }] }
    return call.how === "first" ? { ...blank } : { meta: { changes: 1 } }
  })

test("d1 before migration 0007: reads and restore fall back, delete says it cannot", async () => {
  const db = unmigrated()
  const store = d1Invites(db)
  assert.deepEqual(await store.list(), [blank], "nothing is treated as deleted")
  assert.equal(await store.restore("7KQ2MX"), true)
  await assert.rejects(store.delete("7KQ2MX"), DeleteUnavailable)
  assert.deepEqual(
    db.calls.map((c) => c.sql),
    [SQL.listWithDeleted, SQL.list, SQL.restoreKept, SQL.restore, SQL.delete]
  )
})

test("the lookup the tester path makes never names deleted_at", async () => {
  const store = d1Invites(unmigrated())
  assert.equal((await store.find("7KQ2MX"))?.name, "Ada")
  await store.seen("7KQ2MX")
  assert.equal(await store.revoke("7KQ2MX"), true)
  for (const sql of [SQL.find, SQL.seen, SQL.revoke, SQL.create]) {
    assert.ok(!sql.includes("deleted_at"), sql)
  }
})

test("another database error is not read as a missing column", async () => {
  const store = d1Invites(
    fakeD1(() => {
      throw new Error("D1_ERROR: database is locked")
    })
  )
  await assert.rejects(store.list(), /locked/)
  await assert.rejects(store.restore("7KQ2MX"), /locked/)
  await assert.rejects(store.delete("7KQ2MX"), /locked/)
})

test("d1 delete marks only a revoked, not yet deleted row", async () => {
  const db = fakeD1(() => ({ meta: { changes: 1 } }))
  assert.equal(await d1Invites(db).delete("7KQ2MX"), true)
  assert.deepEqual([db.calls[0]?.sql, db.calls[0]?.values], [SQL.delete, ["7KQ2MX"]])
  assert.match(SQL.delete, /revoked_at IS NOT NULL AND deleted_at IS NULL/)
  assert.ok(!/\bDELETE FROM\b/i.test(Object.values(SQL).join(" ")), "a row is never removed")
})

test("the memory store deletes only a revoked invitation, once, and never restores it", async () => {
  const store = memoryInvites([blank])
  assert.equal(await store.delete("7KQ2MX"), false, "live")
  await store.revoke("7KQ2MX")
  assert.equal(await store.delete("7KQ2MX"), true)
  assert.equal(await store.delete("7KQ2MX"), false)
  assert.equal(await store.restore("7KQ2MX"), false)
  const row = await store.find("7KQ2MX")
  assert.ok(row?.deletedAt && row.revokedAt, "kept, and still revoked")
})
