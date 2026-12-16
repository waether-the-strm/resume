// The testing layer itself, loaded by boot.ts only when the address turned it on.
// Its script and its styles travel in this chunk, so a visitor who was not sent a
// testing link downloads neither.

import styles from "../../styles/testing.css?inline"
import type { EndSignal } from "./end.ts"
import { mountTesting } from "./layer.ts"
import { activeKeys } from "./active.ts"
import { readIdentity, wayBackQuery, type Memory } from "./session.ts"
import { installWatch, sendStart, type WatchedSession } from "./watch.ts"

const keptKey = activeKeys.active

function durableMemory(fallback: Memory): Memory {
  try {
    const store = localStorage
    store.getItem(keptKey)
    return store
  } catch {
    return fallback
  }
}

export function start(memory: Memory): void {
  const durable = durableMemory(memory)
  try {
    durable.setItem(keptKey, "1")
  } catch {
    // A full or blocked store still leaves this visit on, via sessionStorage.
  }
  // `?inline` keeps these rules out of the page's stylesheet; they arrive with this chunk.
  const sheet = document.createElement("style")
  sheet.dataset.testingStyles = ""
  sheet.textContent = styles
  document.head.append(sheet)
  const identity = readIdentity(location.search, memory, () => crypto.randomUUID())
  // The way back (ADR 0015): with a key, remember the tester's link so the cover can lead
  // this browser to /t/ again.
  const wayBack = wayBackQuery(identity)
  if (wayBack !== "") {
    try {
      durable.setItem(activeKeys.wayBack, wayBack)
    } catch {
      // Without storage there is no way back; this visit is unaffected.
    }
  }
  const session: WatchedSession = { ...identity, memory }
  const queued: EndSignal[] = []
  let accept: ((signal: EndSignal) => void) | null = null
  installWatch(document, session, {
    onEnd(signal) {
      if (accept) accept(signal)
      else queued.push(signal)
    },
  })
  accept = mountTesting(document, session, durable, () => sendStart(document, session))
  for (const signal of queued) accept(signal)
}
