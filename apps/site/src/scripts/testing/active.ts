// Whether the temporary testing tools are on, and the memory they keep it in.
// This is the only part of the layer every home-page visit loads, so it stays small:
// it reads the address, sessionStorage and localStorage, and nothing else. The layer
// is start.ts.

export const activeKeys = {
  active: "strm.testing.on",
  copySwitch: "strm.testing.copy",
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

/** localStorage when it works, and an in-memory stand-in when it throws. */
export function browserDurable(): Memory {
  return browserStore(() => localStorage)
}

/** sessionStorage when it works, and an in-memory stand-in when it throws. */
export function browserMemory(): Memory {
  return browserStore(() => sessionStorage)
}

function browserStore(open: () => Storage): Memory {
  let storage: Storage | null = null
  try {
    storage = open()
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
 * language (`?feedbackLang=`, `?fl=`). Once asked, it stays on for the session, and
 * in `durable` (localStorage) for later visits that arrive without a link.
 */
export function testingActive(search: string, memory: Memory, durable?: Memory): boolean {
  const params = new URLSearchParams(search)
  const asked =
    params.has("test") || namedInSearch(params) || params.has("feedbackLang") || params.has("fl")
  if (asked) {
    memory.setItem(activeKeys.active, "1")
    durable?.setItem(activeKeys.active, "1")
  }
  return (
    asked ||
    memory.getItem(activeKeys.active) === "1" ||
    durable?.getItem(activeKeys.active) === "1"
  )
}

/**
 * The copy-variant select in the settings shows only to someone who was sent a `?copy=`
 * address in this session, or while the testing layer is on.
 */
export function copySwitchWanted(search: string, memory: Memory, durable?: Memory): boolean {
  if (new URLSearchParams(search).has("copy")) {
    memory.setItem(activeKeys.copySwitch, "1")
    durable?.setItem(activeKeys.copySwitch, "1")
  }
  if (memory.getItem(activeKeys.copySwitch) === "1") return true
  if (durable?.getItem(activeKeys.copySwitch) === "1") return true
  return testingActive(search, memory, durable)
}

function namedInSearch(params: URLSearchParams): boolean {
  return params.has("tester")
}
