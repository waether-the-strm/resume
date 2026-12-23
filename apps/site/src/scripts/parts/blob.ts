// The blob: where the reader is, and a few controls (#35, ADR 0010, ADR 0012).
//
// The server renders every title, the step numbers and the controls. This part only
// writes attributes and classes: which stop is current, whether the name row is folded,
// whether the menu and its settings are open, and which value a setting shows. It never
// builds markup.
import type { Settle, Store } from "@strm/narrative"
import type { Motion, Prefs, Theme } from "../../lib/prefs"
import type { UsageReport } from "../../lib/usage.ts"
import { watchCopySelect } from "../copy-variant.ts"
import { browserMemory, copySwitchWanted } from "../testing/active.ts"
import type { TourPart } from "./types"

/** How long an open blob stays open without a further interaction. The prototype's 4500 ms. */
export const BLOB_STAY_MS = 4500
/** How long it stays open after the pointer leaves. The prototype's 700 ms. */
export const BLOB_LEAVE_MS = 700

export interface BlobClock {
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(id: unknown): void
}

/**
 * What the folded blob shows. The title is the nearest stop, or `after` once the tour is
 * behind the reader. The name row folds away when the name is already on the page, or then.
 */
export function blobView(state: { nearest: number; named: boolean; after: boolean }): {
  current: number | "after"
  slim: boolean
} {
  return {
    current: state.after ? "after" : state.nearest,
    slim: state.named || state.after,
  }
}

/** The theme setting is one control that steps through its values: the system's, light, dark. */
export function nextTheme(theme: Theme | null): Theme | null {
  if (theme === null) return "light"
  return theme === "light" ? "dark" : null
}

/**
 * The motion setting steps from the system's to its opposite first, so the first press always
 * shows something, then to the other, then back to the system's.
 */
export function nextMotion(motion: Motion | null, systemReduced: boolean): Motion | null {
  const first = systemReduced ? "full" : "reduced"
  if (motion === null) return first
  return motion === first ? (first === "full" ? "reduced" : "full") : null
}

export interface BlobFold {
  isOpen(): boolean
  toggle(): void
  close(): void
  /** The pointer came in with a mouse: unfold, and don't fold while it rests here. */
  enter(): void
  /** The pointer left. Folds after {@link BLOB_LEAVE_MS} unless it comes back. */
  leave(): void
  /** A press inside, while open: the stay starts again. */
  poke(): void
  /** A press outside. */
  outside(): void
  /** The reader scrolled on, and the pointer is not resting on the blob. */
  scroll(): void
  /**
   * A press on the name row. False means the press only unfolded it: on a coarse pointer
   * the first press does not navigate. True means the press goes to the card.
   */
  namePressed(coarse: boolean): boolean
}

/**
 * The folding. Time is injected, so a test fires the timer itself. The prototype at
 * v0.16.0, lines 641 to 655: open on a tap or under a mouse, stay 4.5 s, fold on leaving
 * after a short pause, on a press outside, on Escape (the caller), and when the reader
 * scrolls on.
 */
export function createBlobFold(clock: BlobClock, onChange: (open: boolean) => void): BlobFold {
  let open = false
  let over = false
  let timer: unknown = null
  let armed = false

  function clear(): void {
    if (!armed) return
    clock.clearTimeout(timer)
    armed = false
    timer = null
  }

  function arm(ms: number): void {
    clear()
    timer = clock.setTimeout(() => {
      armed = false
      timer = null
      if (over) arm(BLOB_STAY_MS)
      else setOpen(false)
    }, ms)
    armed = true
  }

  function setOpen(next: boolean): void {
    const changed = open !== next
    open = next
    clear()
    if (open) arm(BLOB_STAY_MS)
    if (changed) onChange(open)
  }

  return {
    isOpen: () => open,
    toggle() {
      // Under a resting mouse the blob is already open, opened by the pointer coming in.
      // A press on the title then is the reader reaching for it, not asking it to fold:
      // it stays, and the stay starts again. It folds when the pointer leaves.
      if (open && over) {
        arm(BLOB_STAY_MS)
        return
      }
      setOpen(!open)
    },
    close() {
      setOpen(false)
    },
    enter() {
      over = true
      setOpen(true)
    },
    leave() {
      over = false
      if (open) arm(BLOB_LEAVE_MS)
    },
    poke() {
      if (open) arm(BLOB_STAY_MS)
    },
    outside() {
      if (open) setOpen(false)
    },
    scroll() {
      if (open && !over) setOpen(false)
    },
    namePressed(coarse) {
      if (coarse && !open) {
        setOpen(true)
        return false
      }
      setOpen(false)
      return true
    },
  }
}

/**
 * Marks which stop of the title is current, and plays the swap when it changes. The title's
 * stops are rendered by the server; this only writes `is-current` and `data-current`.
 */
export function markStop(blobEl: HTMLElement, current: string): void {
  const changed = blobEl.dataset.current !== undefined && blobEl.dataset.current !== current
  for (const stop of blobEl.querySelectorAll<HTMLElement>(".ui-blob__stop")) {
    const on = stop.dataset.stop === current
    stop.classList.toggle("is-current", on)
    if (on && changed) {
      stop.classList.remove("is-swap")
      void stop.offsetWidth
      stop.classList.add("is-swap")
    }
  }
  blobEl.dataset.current = current
}

function coarsePointer(): boolean {
  try {
    return window.matchMedia("(pointer: coarse)").matches
  } catch {
    return false
  }
}

interface BlobDeps {
  prefs: Prefs
  /** The tour's state. Absent on the finished page: the title keeps what the server rendered. */
  store?: Store
  /** Steering. Absent, or null when a moment is frozen: `the start` then scrolls the page. */
  settle?: Settle | null
  /** Told what the reader did with the blob, for the site's own measuring (ADR 0022). Absent:
   *  nothing is measured. It only listens: nothing the blob does depends on it. */
  report?: UsageReport | undefined
}

/**
 * The one implementation, two ways to start it. With the tour it follows the story; without
 * it (reduced motion, or any page where the tour did not start) it is only the menu, the
 * settings and the preferences, and the finished page stays as the server rendered it.
 */
function bindBlob({ prefs, store, settle, report }: BlobDeps): void {
  const root = document.querySelector<HTMLElement>(".ui-blob")
  const title = root?.querySelector<HTMLButtonElement>(".ui-blob__title")
  const menu = root?.querySelector<HTMLElement>(".ui-blob__menu")
  const sound = root?.querySelector<HTMLButtonElement>("[data-blob='sound']")
  const theme = root?.querySelector<HTMLButtonElement>("[data-blob='theme']")
  const motion = root?.querySelector<HTMLButtonElement>("[data-blob='motion']")
  const more = root?.querySelector<HTMLButtonElement>("[data-blob='settings']")
  const strip = root?.querySelector<HTMLElement>(".ui-blob__settings")
  const start = root?.querySelector<HTMLButtonElement>("[data-blob='start']")
  const name = root?.querySelector<HTMLAnchorElement>(".ui-blob__id")
  // What a page holds is declared in lib/blob-contents.ts, so most controls are optional:
  // each is bound only where the server rendered it.
  if (!root || !title || !menu) return
  // Whoever starts first binds; a second start, from the tour or the entry, does nothing.
  if (root.dataset.bound !== undefined) return
  root.dataset.bound = ""
  // Copies, so the closures below keep the narrowed types.
  const blobEl: HTMLElement = root
  const titleEl: HTMLButtonElement = title
  const menuEl: HTMLElement = menu

  // The title does nothing until this is running, so a page without script does not put a
  // dead control in the tab order. Once bound, it is a real button.
  titleEl.tabIndex = 0

  function paint(state: { nearest: number; named: boolean; after: boolean }): void {
    const view = blobView(state)
    const current = view.current === "after" ? "after" : String(view.current)
    markStop(blobEl, current)
    blobEl.classList.toggle("is-slim", view.slim)
    // The arrow keys fade while the blob is folded to one row (keycaps.ts, #235).
    document.querySelector(".ui-keys")?.classList.toggle("is-away", view.slim)
    if (name) {
      if (view.slim) name.setAttribute("inert", "")
      else name.removeAttribute("inert")
    }
  }

  /** Marks which of a setting's rendered values is the one on show. */
  function show(control: HTMLElement, value: string): void {
    for (const option of control.querySelectorAll<HTMLElement>("[data-v]")) {
      option.classList.toggle("is-on", option.dataset.v === value)
    }
  }

  function paintSound(on: boolean): void {
    if (!sound) return
    sound.setAttribute("aria-pressed", String(on))
    blobEl.dataset.sound = on ? "on" : "off"
    show(sound, on ? "on" : "off")
  }

  function paintTheme(value: Theme | null): void {
    if (theme) show(theme, value ?? "system")
  }

  function paintMotion(value: Motion | null): void {
    if (motion) show(motion, value ?? "system")
  }

  // One setting stands in the menu (Blob.astro, `data-standing`): there is no row to unfold it
  // and nothing to fold back.
  const standing = strip?.hasAttribute("data-standing") ?? false

  function setSettings(open: boolean): void {
    if (standing) return
    blobEl.classList.toggle("is-settings", open)
    more?.setAttribute("aria-expanded", String(open))
    if (open) strip?.removeAttribute("inert")
    else strip?.setAttribute("inert", "")
  }

  const fold = createBlobFold(
    {
      setTimeout: (callback, ms) => window.setTimeout(callback, ms),
      clearTimeout: (id) => window.clearTimeout(id as number),
    },
    (open) => {
      blobEl.classList.toggle("is-open", open)
      titleEl.setAttribute("aria-expanded", String(open))
      if (open) menuEl.removeAttribute("inert")
      else menuEl.setAttribute("inert", "")
      // The blob opens on its navigation. The settings are asked for each time.
      if (!open) setSettings(false)
      report?.("menu", { where: "blob", action: open ? "open" : "close" })
    }
  )

  titleEl.addEventListener("click", () => fold.toggle())
  blobEl.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") fold.enter()
  })
  blobEl.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") fold.leave()
  })
  blobEl.addEventListener("pointerdown", () => {
    if (fold.isOpen()) fold.poke()
  })
  name?.addEventListener("click", (event) => {
    if (!fold.namePressed(coarsePointer())) event.preventDefault()
  })
  more?.addEventListener("click", () => {
    setSettings(more.getAttribute("aria-expanded") !== "true")
  })
  sound?.addEventListener("click", () => {
    prefs.setSound(!prefs.sound())
  })
  theme?.addEventListener("click", () => {
    prefs.setTheme(nextTheme(prefs.theme()))
    report?.("setting", { name: "theme", value: prefs.theme() ?? "system", where: "blob" })
  })
  motion?.addEventListener("click", () => {
    prefs.setMotion(
      nextMotion(prefs.motion(), matchMedia("(prefers-reduced-motion: reduce)").matches)
    )
    report?.("setting", { name: "motion", value: prefs.motion() ?? "system", where: "blob" })
  })
  start?.addEventListener("click", () => {
    fold.close()
    if (store) settle?.goTo(0)
    else window.scrollTo({ top: 0, behavior: prefs.motionAllowed() ? "smooth" : "auto" })
  })
  // A link of the grid leads somewhere: the blob folds as the page moves.
  for (const link of blobEl.querySelectorAll<HTMLAnchorElement>(".ui-blob__grid > a")) {
    link.addEventListener("click", () => {
      // Where it leads, as the server named the cell (`data-blob`).
      const to = link.dataset.blob
      report?.("nav", {
        from: "blob",
        ...(to === "cv" || to === "home" || to === "pdf" ? { to } : {}),
      })
      fold.close()
    })
  }

  const onPointerDown = (event: PointerEvent): void => {
    const target = event.target
    if (!(target instanceof Node) || blobEl.contains(target)) return
    fold.outside()
  }
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || !fold.isOpen()) return
    fold.close()
    titleEl.focus()
  }
  const onWheel = (): void => fold.scroll()
  document.addEventListener("pointerdown", onPointerDown)
  document.addEventListener("keydown", onKey)
  document.addEventListener("wheel", onWheel, { passive: true })

  // Temporary (#163): the copy-variant select. See scripts/copy-variant.ts.
  const copy = blobEl.querySelector<HTMLSelectElement>("[data-blob='copy'] select")
  if (copy) {
    // Shown only to a reader sent a `?copy=` or testing address (testing/session.ts).
    if (copySwitchWanted(location.search, browserMemory())) {
      copy.closest("label")?.removeAttribute("hidden")
    }
    watchCopySelect(copy)
  }

  paintSound(prefs.sound())
  paintTheme(prefs.theme())
  paintMotion(prefs.motion())
  prefs.subscribe((state) => {
    paintSound(state.sound)
    paintTheme(state.theme)
    paintMotion(state.motion)
  })

  if (!store) {
    // No story to follow: the reader's own scrolling folds it, as the tour's position would.
    window.addEventListener("scroll", () => fold.scroll(), { passive: true })
    return
  }
  let position = store.get().position
  paint(store.get())
  store.subscribe((state) => {
    paint(state)
    if (state.position === position) return
    position = state.position
    fold.scroll()
  })
}

/** On the tour: the part that follows the story. */
export const blob: TourPart = ({ store, settle, prefs }) => bindBlob({ prefs, store, settle })

/** On the finished page: the menu and the settings, with no store. Safe to call twice. With a
 *  `report`, it says what the reader did with it (the cover, ADR 0022). */
export function blobMenu(prefs: Prefs, report?: UsageReport): void {
  bindBlob({ prefs, report })
}
