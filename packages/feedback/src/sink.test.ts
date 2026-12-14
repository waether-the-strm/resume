import assert from "node:assert/strict"
import { test } from "node:test"
import { createEventBus, type EventSink, type SinkEvent } from "./sink.ts"

const event: SinkEvent = { type: "cta_clicked", sessionId: "session-1" }

test("the bus sends one event to every sink and carries one session id", () => {
  const seen: string[] = []
  const sink = (name: string): EventSink => ({
    send: (e) => void seen.push(`${name}:${e.sessionId}`),
  })
  const bus = createEventBus("session-1", [sink("a"), sink("b")])
  bus.emit(event)
  assert.equal(bus.sessionId, "session-1")
  assert.deepEqual(seen, ["a:session-1", "b:session-1"])
})

test("a sink that throws or rejects does not stop the others", async () => {
  const seen: string[] = []
  const bus = createEventBus("session-1", [
    {
      send: () => {
        throw new Error("sync")
      },
    },
    { send: () => Promise.reject(new Error("async")) },
    { send: (e) => void seen.push(e.type) },
  ])
  bus.emit(event)
  await Promise.resolve()
  assert.deepEqual(seen, ["cta_clicked"])
})
