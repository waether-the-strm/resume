// The testing layer itself, loaded by boot.ts only when the address turned it on.
// Its script and its styles travel in this chunk, so a visitor who was not sent a
// testing link downloads neither.

import styles from "../../styles/testing.css?inline"
import type { EndSignal } from "./end.ts"
import { mountTesting } from "./layer.ts"
import { readIdentity, type Memory } from "./session.ts"
import { installWatch, type WatchedSession } from "./watch.ts"

export function start(memory: Memory, durable: Memory = memory): void {
  // `?inline` keeps these rules out of the page's stylesheet; they arrive with this chunk.
  const sheet = document.createElement("style")
  sheet.dataset.testingStyles = ""
  sheet.textContent = styles
  document.head.append(sheet)
  const identity = readIdentity(location.search, memory, () => crypto.randomUUID())
  const session: WatchedSession = { ...identity, memory }
  const queued: EndSignal[] = []
  let accept: ((signal: EndSignal) => void) | null = null
  installWatch(document, session, {
    onEnd(signal) {
      if (accept) accept(signal)
      else queued.push(signal)
    },
  })
  accept = mountTesting(document, session, durable)
  for (const signal of queued) accept(signal)
}
