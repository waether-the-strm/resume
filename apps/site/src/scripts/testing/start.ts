// The testing layer itself, loaded by boot.ts only when the address turned it on.
// Its script and its styles travel in this chunk, so a visitor who was not sent a
// testing link downloads neither.

import styles from "../../styles/testing.css?inline"
import { mountTesting } from "./layer.ts"
import { readIdentity, type Memory } from "./session.ts"
import { installWatch, type WatchedSession } from "./watch.ts"

export function start(memory: Memory): void {
  // `?inline` keeps these rules out of the page's stylesheet; they arrive with this chunk.
  const sheet = document.createElement("style")
  sheet.dataset.testingStyles = ""
  sheet.textContent = styles
  document.head.append(sheet)
  const identity = readIdentity(location.search, memory, () => crypto.randomUUID())
  const session: WatchedSession = { ...identity, memory }
  installWatch(document, session)
  mountTesting(document, session)
}
