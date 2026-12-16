import assert from "node:assert/strict"
import { test } from "node:test"
import { activeKeys, createMemory } from "../scripts/testing/active.ts"
import { wayBack } from "./way-back.ts"

function setup(hash: string, stored: Record<string, string>) {
  const storage = createMemory(stored)
  const calls: string[] = []
  const where = {
    hash,
    pathname: "/",
    search: "",
    replace: (url: string) => void calls.push(`replace ${url}`),
  }
  const history = {
    replaceState: (_state: unknown, _title: string, url: string) => void calls.push(`state ${url}`),
  }
  return { storage, calls, run: () => wayBack(storage, where, history) }
}

const query = "tester=Ada&k=7KQ2MX&copy=b"

test("a browser that remembers an invitation is sent to /t/ with its query", () => {
  const t = setup("", { [activeKeys.wayBack]: query })
  t.run()
  assert.deepEqual(t.calls, [`replace /t/?${query}`])
  assert.equal(t.storage.getItem(activeKeys.wayBack), query, "nothing is forgotten yet")
})

test("a visitor without an invitation is left alone", () => {
  const t = setup("", { [activeKeys.active]: "1" })
  t.run()
  assert.deepEqual(t.calls, [])
})

test("#closed forgets the invitation and the flag, cleans the address and does not redirect", () => {
  const t = setup("#closed", { [activeKeys.wayBack]: query, [activeKeys.active]: "1" })
  t.run()
  assert.equal(t.storage.getItem(activeKeys.wayBack), null)
  assert.equal(t.storage.getItem(activeKeys.active), null)
  assert.deepEqual(t.calls, ["state /"])
})

test("another fragment is not the signal", () => {
  const t = setup("#jan", { [activeKeys.wayBack]: query })
  t.run()
  assert.deepEqual(t.calls, [`replace /t/?${query}`])
})

test("blocked storage does not throw", () => {
  const blocked = {
    getItem: () => {
      throw new Error("blocked")
    },
    removeItem: () => {
      throw new Error("blocked")
    },
  }
  const where = { hash: "", pathname: "/", search: "", replace: () => {} }
  assert.doesNotThrow(() => wayBack(blocked, where, { replaceState: () => {} }))
  assert.doesNotThrow(() =>
    wayBack(blocked, { ...where, hash: "#closed" }, { replaceState: () => {} })
  )
})

test("the inlined source writes the same keys the layer does", () => {
  const source = wayBack.toString()
  assert.ok(source.includes(`"${activeKeys.wayBack}"`))
  assert.ok(source.includes(`"${activeKeys.active}"`))
})
