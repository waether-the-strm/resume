import { test } from "node:test"
import assert from "node:assert/strict"
import {
  BATCH_MAX,
  TYPE_MAX,
  USAGE_CAPS,
  USAGE_EVENTS,
  VISIT_MAX,
  parseBatch,
  type UsageBatch,
} from "../lib/usage.ts"
import { BATCH_WAIT_MS, createUsage, measuringOff, track } from "./usage.ts"
import { heldBack } from "./traffic.ts"

const VISIT = "0b9c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3"

/** A queue with a clock you move and a list of what it sent. */
function rig() {
  let now = 0
  const sent: { batch: UsageBatch; last: boolean }[] = []
  const timers: { at: number; fn: () => void }[] = []
  const usage = createUsage({
    page: "cover",
    visit: VISIT,
    now: () => now,
    send: (batch, last) => sent.push({ batch, last }),
    later: (fn, ms) => void timers.push({ at: now + ms, fn }),
  })
  const pass = (ms: number): void => {
    now += ms
    for (const timer of timers.splice(0).sort((a, b) => a.at - b.at)) {
      if (timer.at <= now) timer.fn()
      else timers.push(timer)
    }
  }
  const types = () => sent.map(({ batch }) => batch.events.map((event) => event.t))
  return { usage, sent, pass, types }
}

test("nothing is sent before a person shows", () => {
  const { usage, sent, pass } = rig()
  usage.track("visit", { width: "760" })
  pass(60_000)
  assert.equal(sent.length, 0)
  usage.flush()
  assert.equal(sent.length, 0)
})

test("after the first sign of a person, events go in one batch after the wait", () => {
  const { usage, sent, pass, types } = rig()
  usage.track("visit", { width: "760" })
  pass(1_200)
  usage.track("first_input", { kind: "pointer" })
  usage.acted()
  pass(300)
  usage.track("pill_press", { pointer: "mouse", hint: "none", seen: "none", n: 1 })
  assert.equal(sent.length, 0)
  pass(BATCH_WAIT_MS)
  assert.deepEqual(types(), [["visit", "first_input", "pill_press"]])
  assert.equal(sent[0]?.last, false)
  assert.equal(sent[0]?.batch.events[2]?.at, 1_500)
  // What it sends, the Worker accepts unchanged.
  assert.deepEqual(parseBatch(JSON.parse(JSON.stringify(sent[0]?.batch))), sent[0]?.batch)
})

test("leaving sends what waits, with no person too, marked as the last", () => {
  const { usage, sent, types } = rig()
  usage.track("visit", {})
  usage.track("leave", { activeMs: 900, acted: false })
  usage.flush(true)
  assert.deepEqual(types(), [["visit", "leave"]])
  assert.equal(sent[0]?.last, true)
})

test("a full batch goes at once, and a type stops at its cap", () => {
  const { usage, sent, pass } = rig()
  usage.acted()
  for (let i = 0; i < 60; i++) usage.track("pill_press", { n: i })
  pass(BATCH_WAIT_MS)
  const all = sent.flatMap(({ batch }) => batch.events)
  assert.equal(all.length, TYPE_MAX)
  assert.ok(sent.every(({ batch }) => batch.events.length <= BATCH_MAX))
})

test("a type with a cap of its own stops there", () => {
  const { usage, sent, pass } = rig()
  usage.acted()
  for (let i = 0; i < 20; i++) usage.track("error", { kind: "error", line: i })
  pass(BATCH_WAIT_MS)
  assert.equal(sent.flatMap(({ batch }) => batch.events).length, USAGE_CAPS.error)
})

test("a visit stops at its cap", () => {
  const { usage, sent, pass } = rig()
  usage.acted()
  const types = Object.keys(USAGE_EVENTS) as (keyof typeof USAGE_EVENTS)[]
  for (let round = 0; round < 40; round++) for (const type of types) usage.track(type)
  pass(BATCH_WAIT_MS)
  const all = sent.flatMap(({ batch }) => batch.events)
  assert.equal(all.length, VISIT_MAX)
})

test("track does nothing on a page that has not started the measuring", () => {
  assert.doesNotThrow(() => track("pill_press", { n: 1 }))
})

test("the measuring is off for whoever asks, for a driven browser and for the bot", () => {
  const view = (
    nav: Record<string, unknown> = {},
    search = "",
    stored: string | null = null,
    hostname = "strm.dev"
  ): Window =>
    ({
      navigator: nav,
      location: { search, hostname },
      localStorage: { getItem: () => stored },
    }) as unknown as Window
  assert.equal(measuringOff(view()), false)
  assert.equal(measuringOff(view({ globalPrivacyControl: true })), true)
  assert.equal(measuringOff(view({ doNotTrack: "1" })), true)
  assert.equal(measuringOff(view({ webdriver: true })), true)
  assert.equal(measuringOff(view({}, "?play=bot")), true)
  // On a local server the bot is measured: the tests play through it.
  assert.equal(measuringOff(view({}, "?play=bot", null, "127.0.0.1")), false)
  assert.equal(measuringOff(view({}, "?play")), false)
  assert.equal(measuringOff(view({}, "", "off")), true)
  const blocked = {
    navigator: {},
    location: { search: "", hostname: "strm.dev" },
    get localStorage(): Storage {
      throw new Error("blocked")
    },
  } as unknown as Window
  assert.equal(measuringOff(blocked), false)
})

test("the traffic sender holds back exactly when the measuring is off", () => {
  const views: Window[] = []
  for (const gpc of [undefined, true, false])
    for (const dnt of [undefined, "1", "0"])
      for (const webdriver of [undefined, true, false])
        for (const search of ["", "?play=bot", "?play", "?x=1&play=bot"])
          for (const hostname of ["strm.dev", "localhost", "127.0.0.1"])
            for (const stored of [null, "off", "on"])
              views.push({
                navigator: { globalPrivacyControl: gpc, doNotTrack: dnt, webdriver },
                location: { search, hostname },
                localStorage: {
                  getItem: (key: string) => (key === "strm-measure" ? stored : null),
                },
              } as unknown as Window)
  views.push({
    navigator: {},
    location: { search: "", hostname: "strm.dev" },
    get localStorage(): Storage {
      throw new Error("blocked")
    },
  } as unknown as Window)
  for (const view of views) assert.equal(heldBack(view), measuringOff(view))
  assert.ok(views.some((v) => measuringOff(v)) && views.some((v) => !measuringOff(v)))
})
