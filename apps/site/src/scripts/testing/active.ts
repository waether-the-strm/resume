// Whether the temporary testing tools are on, and the session memory they keep it in.
// This is the only part of the layer every home-page visit loads, so it stays small:
// it reads the address and sessionStorage, and nothing else. The layer is start.ts.

import { readKey } from "../../lib/invite-key.ts"
import { buildStage, testingNeedsInvite } from "../../lib/stage.ts"

export const activeKeys = {
  active: "strm.testing.on",
  copySwitch: "strm.testing.copy",
  /** The invitation key of this session (sessionStorage), set by readIdentity from `?k=`. */
  invite: "strm.testing.key",
  /**
   * The way back (localStorage): the clean query of the tester's link, e.g.
   * `tester=Ada&k=7KQ2MX&copy=b`. The cover sends a browser that holds it to /t/ (#291).
   */
  wayBack: "strm.testing.invite",
} as const

export interface Memory {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function createMemory(initial: Record<string, string> = {}): Memory {
  const store = new Map(Object.entries(initial))
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value)
    },
    removeItem: (key) => {
      store.delete(key)
    },
  }
}

/** sessionStorage when it works, and an in-memory stand-in when it throws. */
export function browserMemory(): Memory {
  let storage: Storage | null = null
  try {
    storage = sessionStorage
    storage.getItem(activeKeys.active)
  } catch {
    storage = null
  }
  if (!storage) return createMemory()
  const live = storage
  return {
    getItem(key) {
      try {
        return live.getItem(key)
      } catch {
        return null
      }
    },
    setItem(key, value) {
      try {
        live.setItem(key, value)
      } catch {
        // Storage can be blocked or full. The visit still works in memory.
      }
    },
    removeItem(key) {
      try {
        live.removeItem(key)
      } catch {
        // Same as setItem.
      }
    },
  }
}

/**
 * The testing layer is off for every visitor until an address asks for it: `?test`, a
 * tester name (`?tester=`) or a feedback
 * language (`?feedbackLang=`, `?fl=`). Once asked, it stays on for the session, so
 * moving around the site keeps it.
 *
 * Where the build needs an invitation (`needsInvite`, production: lib/stage.ts) the layer opens
 * only with a key as well, in the address (`k=`) or remembered in this session. Without one an
 * asking address does nothing and nothing is remembered.
 */
export function testingActive(
  search: string,
  memory: Memory,
  needsInvite: boolean = testingNeedsInvite(buildStage())
): boolean {
  const params = new URLSearchParams(search)
  const asked =
    params.has("test") || namedInSearch(params) || params.has("feedbackLang") || params.has("fl")
  if (needsInvite && !holdsKey(params, memory)) return false
  if (asked) memory.setItem(activeKeys.active, "1")
  return asked || memory.getItem(activeKeys.active) === "1"
}

function holdsKey(params: URLSearchParams, memory: Memory): boolean {
  return readKey(params.get("k")) !== "" || readKey(memory.getItem(activeKeys.invite)) !== ""
}

/**
 * The copy-variant select in the settings shows only to someone who was sent a `?copy=`
 * address in this session, or while the testing layer is on.
 */
export function copySwitchWanted(
  search: string,
  memory: Memory,
  needsInvite: boolean = testingNeedsInvite(buildStage())
): boolean {
  if (new URLSearchParams(search).has("copy")) memory.setItem(activeKeys.copySwitch, "1")
  if (memory.getItem(activeKeys.copySwitch) === "1") return true
  return testingActive(search, memory, needsInvite)
}

function namedInSearch(params: URLSearchParams): boolean {
  return params.has("tester")
}
