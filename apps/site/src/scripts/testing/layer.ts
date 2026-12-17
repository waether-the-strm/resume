// The testing layer is one object: a welcome card, a feedback button, and a panel.
// The first visit is the welcome, then nothing until the end of the page. Reaching
// it plays the unlock once. A later visit, remembered in localStorage, shows the
// button straight away. About this test is the same panel with another view.
// The window between those rectangles is a clip, never a scale, so the words stay
// inside the shape and the border keeps its radius. Closing the panel folds it into
// the button. Only the button can be hidden, and that note is a toast for this visit.
// Button and panel positions live in localStorage. Telemetry and URL activation are
// unchanged. The clip stays: `.ui-overlay` only moves opacity, scale and translate.

import { cleanName } from "@strm/feedback"
import {
  feedbackConfig,
  type CopyId,
  type FavoriteId,
  type ReasonId,
  type ScaleId,
} from "../../testing/config.ts"
import { lockIcon, mountUnlockMoment, type UnlockMoment } from "./celebrate.ts"
import { testingCopy, withMinuteSpace, type TestingLang, type TestingPhrases } from "./copy.ts"
import type { EndSignal } from "./end.ts"
import { reachedEnd, sessionElapsed } from "./end.ts"
import {
  feedbackSubmitted,
  feedbackUnlocked,
  modalDismissed,
  postTelemetry,
  postTelemetryAwait,
} from "./events.ts"
import {
  asksFavorite,
  copyVariant,
  readPanelBox,
  readPanelPlace,
  readPlace,
  readUnlocked,
  rememberSeen,
  replaceQuery,
  testingKeys,
  isPersona,
  readPersonaNote,
  writeLang,
  writeName,
  writePersona,
  writePersonaNote,
  writePanelBox,
  writePanelPlace,
  writePlace,
  writeUnlocked,
  writeWelcomed,
  type WidgetPlace,
} from "./session.ts"
import type { Memory } from "./active.ts"
import { environmentShared, setEnvironmentShared } from "./environment.ts"
import { pageContext, type WatchedSession } from "./watch.ts"

type View = "modal" | "bar" | "panel" | "hidden" | "reading" | "gone"

/** The three scales of the form, in the order they are asked. Wording is in the config. */
const scaleOrder: readonly ScaleId[] = ["clarity", "level", "conviction"]

type Scores = Partial<Record<ScaleId, number>>

interface Box {
  w: number
  h: number
}

interface Clearance {
  right: number
  bottom: number
  margin: number
  gap: number
}

interface Drag {
  pointerId: number
  originX: number
  originY: number
  startLeft: number
  startTop: number
  moved: boolean
  hadPlace: boolean
  surface: HTMLElement
  boxBefore: Box | null
}

const SVG = "http://www.w3.org/2000/svg"
const versionOrder: readonly CopyId[] = ["", "a", "b", "c", "d"]

export function mountTesting(
  doc: Document,
  session: WatchedSession,
  durable?: Memory,
  /** Called once the welcome is done with, or at once when there is none to wait for. */
  begin: () => void = () => {}
): (signal: EndSignal) => void {
  if (doc.querySelector("[data-testing-root]")) return () => {}
  const candidate = doc.defaultView
  if (candidate === null) return () => {}
  const viewWindow: Window = candidate

  const root = doc.createElement("div")
  root.dataset.testingRoot = ""
  root.className = "testing"
  doc.body.append(root)

  const places = durable ?? placeMemory(viewWindow, session.memory)
  const welcomed =
    places.getItem(testingKeys.welcomed) === "1" ||
    session.memory.getItem(testingKeys.welcomed) === "1"
  let unlocked = readUnlocked(places)
  let view: View = !welcomed ? "modal" : unlocked ? "bar" : "reading"
  const seenEnd = { lookStop: false, card: false, bottom: false }
  let moment: UnlockMoment | null = null
  let momentPlayed = false
  let editingSignature = false
  let panelMode: "form" | "about" = "form"
  let greet = session.name.length > 0
  let openedAt = viewWindow.performance.now()
  let scores: Scores = {}
  let favorite: FavoriteId | null = null
  let reasons: ReasonId[] = []
  let friction = ""
  let error = ""
  let thanks = false
  let thanksName = ""
  let sending = false
  let sentMark = false
  let place = readPlace(places)
  let panelPlace = readPanelPlace(places)
  let panelBox: Box | null = readPanelBox(places)
  let modalPlace: WidgetPlace | null = null
  let toastAnchor: { right: number; bottom: number } | null = null
  let seen = rememberSeen(session.memory, copyVariant(viewWindow.location.search))
  let drag: Drag | null = null
  let clearance: Clearance | null = null
  let thanksTimer = 0
  let toastTimer = 0
  let toastHideTimer = 0
  let onToastPointer: ((event: PointerEvent) => void) | null = null
  const frozen: Element[] = []

  const paint = (focusSelector: string | null) => {
    endDrag(false)
    clearThanksTimer()
    clearToast()
    moment?.hide()
    moment = null
    const previous = root.querySelector<HTMLElement>("[data-testing-surface]")
    const first = previous?.getBoundingClientRect() ?? null
    const fromRadius = previous ? cornerRadius(previous) : 0
    const fromBar = previous?.dataset.testing === "bar"
    syncClearance()
    const phrases = testingCopy[session.lang]
    root.replaceChildren()
    const surface = render(phrases)
    if (surface) {
      if (
        surface.dataset.testing === "panel" &&
        fromBar &&
        first &&
        first.width > 0 &&
        wideSheet() &&
        !panelPlace
      ) {
        // Open beside the button until the reader drags the panel. That first
        // place is not remembered: only a drop is.
        const rect = surface.getBoundingClientRect()
        panelBox = null
        pin(surface, clamp(surface, first.right - rect.width, first.top))
      } else {
        settle(surface)
      }
      if (moves() && view !== "hidden") reveal(surface, first, fromRadius)
    }
    setInert(blocking())
    if (view === "hidden") armToast()
    if (view === "panel" && thanks) armThanksFold()
    if (focusSelector) root.querySelector<HTMLElement>(focusSelector)?.focus()
  }

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape" && drag) {
      event.preventDefault()
      event.stopPropagation()
      endDrag(false)
      return
    }
    if (event.key === "Tab") {
      const dialog = root.querySelector<HTMLElement>("[data-testing-dialog]")
      if (dialog?.getAttribute("aria-modal") === "true") trap(dialog, event)
      return
    }
    if (event.key !== "Escape") return
    if (editingSignature) {
      event.preventDefault()
      event.stopPropagation()
      editingSignature = false
      paint(session.name ? "[data-testing='change-signature']" : "[data-testing='signature']")
      return
    }
    if (view === "modal") {
      event.preventDefault()
      event.stopPropagation()
      dismissModal()
      return
    }
    if (view === "panel") {
      event.preventDefault()
      event.stopPropagation()
      foldPanel()
    }
  }
  doc.addEventListener("keydown", onKey, true)
  viewWindow.addEventListener("resize", () => {
    if (drag) return
    syncClearance()
    const surface = root.querySelector<HTMLElement>("[data-testing-surface]")
    if (!surface) return
    const stored = storedPlace(surface)
    if (!stored) return
    settle(surface)
    pin(surface, clamp(surface, stored.x, stored.y))
  })
  // A phone's keyboard covers the bottom of the layout viewport, and the sheet is anchored
  // there. The visual viewport says how much; the sheet lifts above it so Send stays on screen.
  const keyboard = viewWindow.visualViewport
  const syncKeyboard = () => {
    if (!keyboard) return
    const covered = Math.round(viewWindow.innerHeight - keyboard.height - keyboard.offsetTop)
    if (covered > 120) {
      root.dataset.keyboard = ""
      root.style.setProperty("--testing-keyboard", `${covered}px`)
      root.style.setProperty("--testing-visible", `${Math.round(keyboard.height)}px`)
      // The sheet just got shorter: bring the field being typed in back into its window.
      const active = doc.activeElement
      if (active instanceof HTMLElement && root.contains(active)) {
        viewWindow.requestAnimationFrame(() => active.scrollIntoView({ block: "nearest" }))
      }
      return
    }
    delete root.dataset.keyboard
    root.style.removeProperty("--testing-keyboard")
    root.style.removeProperty("--testing-visible")
  }
  keyboard?.addEventListener("resize", syncKeyboard)
  keyboard?.addEventListener("scroll", syncKeyboard)
  const refreshClearance = () => {
    if (drag) return
    syncClearance()
    const surface = root.querySelector<HTMLElement>("[data-testing-surface].is-placed")
    if (!surface) return
    const stored = storedPlace(surface)
    if (!stored) return
    pin(surface, clamp(surface, stored.x, stored.y))
  }
  const watch = new MutationObserver(() => {
    refreshClearance()
    viewWindow.requestAnimationFrame(refreshClearance)
  })
  watch.observe(doc.documentElement, { attributes: true, attributeFilter: ["data-tour"] })
  const rail = doc.querySelector(".ui-rail")
  if (rail) {
    watch.observe(rail, {
      attributes: true,
      subtree: true,
      attributeFilter: ["class", "aria-current"],
    })
  }
  paint(view === "modal" ? "#testing-modal-title" : null)
  if (view !== "modal") begin()
  return noteEnd

  function render(phrases: TestingPhrases): HTMLElement | null {
    if (view === "gone" || view === "reading") return null
    if (view === "hidden") return dress(buildHidden(phrases))
    if (view === "bar") return dress(buildBar(phrases))
    if (blocking()) root.append(backdropOf(view === "modal" ? "modal" : "panel"))
    const surface = view === "modal" ? buildModal(phrases) : buildPanel(phrases)
    if (!blocking()) surface.setAttribute("aria-modal", "false")
    return dress(surface)
  }

  function wideSheet(): boolean {
    return viewWindow.matchMedia("(min-width: 761px)").matches
  }

  function blocking(): boolean {
    if (view === "modal") return true
    return view === "panel" && !wideSheet()
  }

  function placeable(node: HTMLElement): boolean {
    const kind = node.dataset.testing
    if (kind === "modal") return false
    if (!wideSheet() && kind === "panel") return false
    return kind === "bar" || kind === "panel"
  }

  function dismissModal(): void {
    const elapsed = viewWindow.performance.now() - openedAt
    postTelemetry(modalDismissed(session.sessionId, elapsed))
    writeWelcomed(places, true)
    writeWelcomed(session.memory, true)
    begin()
    view = unlocked ? "bar" : "reading"
    const leaving = root.querySelector<HTMLElement>("[data-testing='modal']")
    if (leaving && moves()) {
      const ms = motionMs()
      leaving.style.transition = `opacity ${ms}ms var(--ease-out), scale ${ms}ms var(--ease-out)`
      leaving.style.opacity = "0"
      leaving.style.scale = "0.98"
      viewWindow.setTimeout(() => {
        if (view !== "reading" && view !== "bar") return
        paint(null)
        focusPage()
        maybeUnlock()
      }, ms)
      return
    }
    paint(null)
    focusPage()
    maybeUnlock()
  }

  function focusPage(): void {
    const main = doc.querySelector("main")
    if (!(main instanceof HTMLElement)) return
    if (!main.hasAttribute("tabindex")) main.tabIndex = -1
    main.focus({ preventScroll: true })
  }

  function tourLive(): boolean {
    return doc.documentElement.getAttribute("data-tour") === "on"
  }

  function motionOn(): boolean {
    return motionMs() > 0
  }

  function motionMs(): number {
    const probe = doc.createElement("div")
    probe.style.transitionDuration = "var(--motion-enter)"
    root.append(probe)
    const value = getComputedStyle(probe).transitionDuration
    probe.remove()
    const amount = Number.parseFloat(value)
    if (!Number.isFinite(amount)) return 0
    return value.endsWith("ms") ? amount : amount * 1000
  }

  function noteEnd(signal: EndSignal): void {
    if (signal === "look-stop") seenEnd.lookStop = true
    if (signal === "card") seenEnd.card = true
    if (signal === "bottom") seenEnd.bottom = true
    maybeUnlock()
  }

  function maybeUnlock(): void {
    if (unlocked || view === "modal" || view === "hidden" || view === "panel") return
    if (!reachedEnd({ tour: tourLive(), ...seenEnd })) return
    beginUnlock()
  }

  function beginUnlock(): void {
    if (unlocked) return
    unlocked = true
    writeUnlocked(places, true)
    postTelemetry(
      feedbackUnlocked(
        session.sessionId,
        sessionElapsed(session.memory.getItem(testingKeys.startedAt), Date.now())
      )
    )
    // The spring is a transform, so it must not be on the button while the card
    // is placed. The arrow waits until that spring has finished.
    const motion = motionOn()
    view = "bar"
    paint(null)
    const button = root.querySelector<HTMLElement>("[data-testing='bar']")
    if (!button || momentPlayed) return
    momentPlayed = true
    moment = mountUnlockMoment(doc, root, button, testingCopy[session.lang], motion, !wideSheet())
    if (motion) button.classList.add("is-unlock")
  }

  function foldPanel(): void {
    view = "bar"
    panelMode = "form"
    error = ""
    sending = false
    editingSignature = false
    paint("[data-testing='feedback']")
  }

  function openPanel(): void {
    moment?.hide()
    moment = null
    view = "panel"
    panelMode = "form"
    thanks = false
    error = ""
    sending = false
    seen = rememberSeen(session.memory, copyVariant(viewWindow.location.search))
    paint("[data-testing-dialog]")
  }

  function openAbout(): void {
    if (view !== "panel" || thanks) return
    panelMode = "about"
    paint("[data-testing='back']")
  }

  function backToForm(): void {
    if (view !== "panel") return
    panelMode = "form"
    paint("[data-testing='about']")
  }

  function hideBar(): void {
    // The note takes the button's place: where the reader left it, or where it sits by default.
    const was = root.querySelector<HTMLElement>("[data-testing='bar']")?.getBoundingClientRect()
    toastAnchor = was ? { right: was.right, bottom: was.bottom } : null
    view = "hidden"
    paint("[data-testing='hidden']")
  }

  function setLang(lang: TestingLang): void {
    if (session.lang === lang) return
    session.lang = lang
    writeLang(session.memory, lang)
    const next = replaceQuery(viewWindow.location.href, (params) => {
      params.set("feedbackLang", lang)
      params.delete("fl")
    })
    writeAddress(next)
    paint(`[data-lang="${lang}"]`)
  }

  function applyName(value: string): void {
    session.name = cleanName(value)
    writeName(session.memory, session.name)
    const next = replaceQuery(viewWindow.location.href, (params) => {
      if (session.name) params.set("tester", session.name)
      else params.delete("tester")
    })
    writeAddress(next)
  }

  function writeAddress(next: string): void {
    const here = `${viewWindow.location.pathname}${viewWindow.location.search}${viewWindow.location.hash}`
    if (next !== here) viewWindow.history.replaceState(viewWindow.history.state, "", next)
  }

  function storedPlace(node: HTMLElement): WidgetPlace | null {
    if (node.dataset.testing === "panel") {
      if (!wideSheet()) return null
      return panelPlace
    }
    if (node.dataset.testing === "modal") return modalPlace
    if (node.dataset.testing === "bar") return place
    return null
  }

  function savePlace(node: HTMLElement, next: WidgetPlace): void {
    if (node.dataset.testing === "panel") {
      panelPlace = next
      writePanelPlace(places, next.x, next.y)
      if (panelBox) writePanelBox(places, panelBox.w, panelBox.h)
      return
    }
    if (node.dataset.testing === "modal") {
      modalPlace = next
      return
    }
    if (node.dataset.testing === "bar") {
      place = next
      writePlace(places, next.x, next.y)
    }
  }

  function settle(node: HTMLElement): void {
    const stored = storedPlace(node)
    if (!stored) return
    if (node.dataset.testing === "panel" && panelBox) {
      node.style.width = `${panelBox.w}px`
      node.style.height = `${panelBox.h}px`
    }
    pin(node, clamp(node, stored.x, stored.y))
  }

  function pin(node: HTMLElement, next: WidgetPlace): void {
    node.classList.add("is-placed")
    node.style.right = "auto"
    node.style.left = `${next.x}px`
    node.style.top = `${next.y}px`
    const stretched =
      node.dataset.testing === "panel" && !node.hasAttribute("data-thanks") && !panelBox
    if (stretched) {
      node.style.bottom = `${clearanceOf().bottom}px`
      node.style.height = ""
      node.style.maxHeight = ""
      return
    }
    node.style.bottom = "auto"
    if (node.dataset.testing === "panel") {
      node.style.maxHeight = "calc(100svh - var(--testing-clear-bottom) - var(--space-base))"
    }
  }

  function clearanceOf(): Clearance {
    if (clearance) return clearance
    const probe = doc.createElement("div")
    probe.style.position = "absolute"
    probe.style.visibility = "hidden"
    probe.style.pointerEvents = "none"
    probe.style.paddingTop = "var(--testing-clear-bottom)"
    probe.style.paddingRight = "var(--testing-clear-right)"
    probe.style.paddingBottom = "var(--space-base)"
    probe.style.paddingLeft = "var(--space-tight)"
    root.append(probe)
    const style = getComputedStyle(probe)
    clearance = {
      bottom: Number.parseFloat(style.paddingTop) || 0,
      right: Number.parseFloat(style.paddingRight) || 0,
      margin: Number.parseFloat(style.paddingBottom) || 0,
      gap: Number.parseFloat(style.paddingLeft) || 0,
    }
    probe.remove()
    return clearance
  }

  function railLabels(): DOMRect[] {
    const viewW = doc.documentElement.clientWidth
    const found: DOMRect[] = []
    for (const node of doc.querySelectorAll(".ui-rail__label")) {
      if (!(node instanceof HTMLElement)) continue
      const style = getComputedStyle(node)
      if (style.display === "none" || style.visibility === "hidden") continue
      const rect = laidOut(node)
      if (rect.width < 2 || rect.height < 2 || rect.right < viewW * 0.55) continue
      found.push(rect)
    }
    return found
  }

  function syncClearance(): void {
    clearance = null
    const token = clearanceOf()
    const labels = railLabels()
    if (labels.length === 0) {
      root.style.removeProperty("--testing-clear-right")
      return
    }
    let left = labels[0]?.left ?? token.right
    for (const rect of labels) left = Math.min(left, rect.left)
    const needed = Math.max(token.right, doc.documentElement.clientWidth - left + token.gap)
    root.style.setProperty("--testing-clear-right", `${Math.round(needed)}px`)
    clearance = null
    clearanceOf()
  }

  function obstacles(): DOMRect[] {
    const found: DOMRect[] = []
    const nodes = [
      ...doc.querySelectorAll(".ui-blob, .ui-keys, .ui-rail"),
      ...doc.querySelectorAll(".ui-rail__label"),
    ]
    for (const node of nodes) {
      if (!(node instanceof HTMLElement)) continue
      const style = getComputedStyle(node)
      const label = node.classList.contains("ui-rail__label")
      if (style.display === "none" || style.visibility === "hidden") continue
      if (!label && Number(style.opacity) === 0) continue
      const rect = label ? laidOut(node) : node.getBoundingClientRect()
      if (rect.width < 2 || rect.height < 2) continue
      if (label && rect.right < doc.documentElement.clientWidth * 0.55) continue
      found.push(rect)
    }
    return found
  }

  function clamp(node: HTMLElement, x: number, y: number): WidgetPlace {
    const gap = clearanceOf()
    const w = node.offsetWidth
    const h = node.offsetHeight
    const viewW = doc.documentElement.clientWidth
    const viewH = viewWindow.innerHeight
    const minX = gap.margin
    const minY = gap.margin
    const maxX = Math.max(minX, viewW - w - gap.margin)
    const maxY = Math.max(minY, viewH - h - gap.margin)
    let px = Math.round(Math.min(maxX, Math.max(minX, x)))
    let py = Math.round(Math.min(maxY, Math.max(minY, y)))
    const blocks = obstacles()
    for (let pass = 0; pass < 6; pass += 1) {
      const box = { left: px, top: py, right: px + w, bottom: py + h }
      let hit = false
      for (const raw of blocks) {
        const ob = {
          left: raw.left - gap.gap,
          top: raw.top - gap.gap,
          right: raw.right + gap.gap,
          bottom: raw.bottom + gap.gap,
        }
        if (
          box.right <= ob.left ||
          box.left >= ob.right ||
          box.bottom <= ob.top ||
          box.top >= ob.bottom
        ) {
          continue
        }
        hit = true
        // Each way out, as the screen allows it: a move off the edge is clamped, and may land
        // back on the obstacle. Take the shortest way that ends clear of it.
        const options = [
          { dx: 0, dy: -(box.bottom - ob.top) },
          { dx: -(box.right - ob.left), dy: 0 },
          { dx: 0, dy: ob.bottom - box.top },
          { dx: ob.right - box.left, dy: 0 },
        ]
          .map((option) => {
            const nx = Math.round(Math.min(maxX, Math.max(minX, px + option.dx)))
            const ny = Math.round(Math.min(maxY, Math.max(minY, py + option.dy)))
            const clear = nx + w <= ob.left || nx >= ob.right || ny + h <= ob.top || ny >= ob.bottom
            return { nx, ny, clear, moved: Math.hypot(nx - px, ny - py) }
          })
          .sort((a, b) => Number(b.clear) - Number(a.clear) || a.moved - b.moved)
        const step = options[0]
        if (!step) break
        px = step.nx
        py = step.ny
        break
      }
      if (!hit) break
    }
    return { x: px, y: py }
  }

  function nudge(event: KeyboardEvent): void {
    const step = event.shiftKey ? 64 : 16
    const offsets: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const offset = offsets[event.key]
    const handle = event.currentTarget
    if (!offset || !(handle instanceof HTMLElement)) return
    const hit = event.target
    if (hit instanceof Element && hit !== handle) {
      const control = hit.closest("button, a, input, textarea")
      if (control && !control.matches("[data-testing='move']")) return
    }
    const surface = handle.closest<HTMLElement>("[data-testing-surface]")
    if (!surface || !placeable(surface)) return
    event.preventDefault()
    event.stopPropagation()
    if (surface.dataset.testing === "panel" && !panelBox) {
      const rect = surface.getBoundingClientRect()
      panelBox = { w: Math.round(rect.width), h: Math.round(rect.height) }
      surface.style.width = `${panelBox.w}px`
      surface.style.height = `${panelBox.h}px`
    }
    const rect = surface.getBoundingClientRect()
    const next = clamp(surface, rect.left + offset[0], rect.top + offset[1])
    savePlace(surface, next)
    pin(surface, next)
  }

  function startDrag(event: PointerEvent): void {
    if (event.button !== 0) return
    const handle = event.currentTarget
    if (!(handle instanceof HTMLElement)) return
    const target = event.target
    if (target instanceof Element) {
      const control = target.closest("button, a, input, textarea, label")
      if (control && !control.matches("[data-testing='move']")) return
    }
    const surface = handle.closest<HTMLElement>("[data-testing-surface]")
    if (!surface || !placeable(surface)) return
    event.preventDefault()
    const rect = surface.getBoundingClientRect()
    const boxBefore = panelBox
    if (surface.dataset.testing === "panel") {
      panelBox = { w: Math.round(rect.width), h: Math.round(rect.height) }
      surface.style.width = `${panelBox.w}px`
      surface.style.height = `${panelBox.h}px`
    }
    drag = {
      pointerId: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      startLeft: rect.left,
      startTop: rect.top,
      moved: false,
      hadPlace: storedPlace(surface) !== null,
      surface,
      boxBefore,
    }
    pin(surface, { x: rect.left, y: rect.top })
    surface.classList.add("is-dragging")
    handle.setPointerCapture(event.pointerId)
    viewWindow.addEventListener("pointermove", onDragMove)
    viewWindow.addEventListener("pointerup", onDragEnd)
    viewWindow.addEventListener("pointercancel", onDragCancel)
  }

  function onDragMove(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId) return
    const dx = event.clientX - drag.originX
    const dy = event.clientY - drag.originY
    if (Math.hypot(dx, dy) >= 4) drag.moved = true
    pin(drag.surface, clamp(drag.surface, drag.startLeft + dx, drag.startTop + dy))
  }

  function onDragEnd(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId) return
    endDrag(drag.moved)
  }

  function onDragCancel(event: PointerEvent): void {
    if (!drag || event.pointerId !== drag.pointerId) return
    endDrag(false)
  }

  function endDrag(persist: boolean): void {
    const current = drag
    if (!current) return
    drag = null
    viewWindow.removeEventListener("pointermove", onDragMove)
    viewWindow.removeEventListener("pointerup", onDragEnd)
    viewWindow.removeEventListener("pointercancel", onDragCancel)
    current.surface.classList.remove("is-dragging")
    if (!current.surface.isConnected) return
    if (persist) {
      const rect = current.surface.getBoundingClientRect()
      const next = clamp(current.surface, rect.left, rect.top)
      savePlace(current.surface, next)
      pin(current.surface, next)
      return
    }
    if (current.surface.dataset.testing === "panel") panelBox = current.boxBefore
    const stored = storedPlace(current.surface)
    if (current.hadPlace && stored) {
      if (current.surface.dataset.testing === "panel" && panelBox) {
        current.surface.style.width = `${panelBox.w}px`
        current.surface.style.height = `${panelBox.h}px`
      }
      pin(current.surface, clamp(current.surface, stored.x, stored.y))
      return
    }
    current.surface.classList.remove("is-placed")
    current.surface.style.left = ""
    current.surface.style.top = ""
    current.surface.style.right = ""
    current.surface.style.bottom = ""
    current.surface.style.width = ""
    current.surface.style.height = ""
    current.surface.style.maxHeight = ""
  }

  function cornerRadius(node: HTMLElement): number {
    const value = Number.parseFloat(getComputedStyle(node).borderTopLeftRadius)
    return Number.isFinite(value) ? value : 0
  }

  function motionMoveMs(): number {
    const probe = doc.createElement("div")
    probe.style.position = "absolute"
    probe.style.visibility = "hidden"
    probe.style.transitionDuration = "var(--motion-move)"
    root.append(probe)
    const duration = getComputedStyle(probe).transitionDuration
    probe.remove()
    const value = Number.parseFloat(duration)
    if (!Number.isFinite(value)) return 0
    return duration.trim().endsWith("ms") ? value : value * 1000
  }

  function moves(): boolean {
    return motionMoveMs() > 0
  }

  function reveal(node: HTMLElement, first: DOMRect | null, fromRadius: number): void {
    const shell = node.querySelector<HTMLElement>(".testing-shell")
    const content = node.querySelector<HTMLElement>(".testing-content")
    if (!shell || !content) return
    if (!first || first.width < 1 || first.height < 1) {
      if (node.dataset.testing === "modal") {
        node.classList.add("is-arriving")
        node.addEventListener("animationend", () => node.classList.remove("is-arriving"), {
          once: true,
        })
      }
      return
    }
    const last = node.getBoundingClientRect()
    if (last.width < 1 || last.height < 1) return
    const toRadius = cornerRadius(node)
    const startRadius = fromRadius > 0 ? fromRadius : toRadius
    const same =
      Math.abs(first.left - last.left) < 0.5 &&
      Math.abs(first.top - last.top) < 0.5 &&
      Math.abs(first.width - last.width) < 1 &&
      Math.abs(first.height - last.height) < 1
    if (same) {
      fadeContent(content)
      return
    }
    const contentBox = content.getBoundingClientRect()
    const union = {
      left: Math.min(first.left, last.left),
      top: Math.min(first.top, last.top),
      right: Math.max(first.right, last.right),
      bottom: Math.max(first.bottom, last.bottom),
    }
    const held = {
      left: node.style.left,
      top: node.style.top,
      right: node.style.right,
      bottom: node.style.bottom,
      width: node.style.width,
      height: node.style.height,
      maxHeight: node.style.maxHeight,
      maxWidth: node.style.maxWidth,
      border: node.style.border,
      boxShadow: node.style.boxShadow,
      padding: node.style.padding,
    }
    // The surface covers both rectangles. The clip and the shell travel from the
    // old one to the new one. Nothing in that pair is scaled, so a border stays
    // 1px and the words cannot paint outside the window.
    node.classList.add("is-moving")
    node.style.right = "auto"
    node.style.bottom = "auto"
    node.style.left = `${union.left}px`
    node.style.top = `${union.top}px`
    node.style.width = `${union.right - union.left}px`
    node.style.height = `${union.bottom - union.top}px`
    node.style.maxHeight = "none"
    node.style.maxWidth = "none"
    node.style.border = "0"
    node.style.boxShadow = "none"
    node.style.padding = "0"
    content.style.position = "absolute"
    content.style.left = `${contentBox.left - union.left}px`
    content.style.top = `${contentBox.top - union.top}px`
    content.style.width = `${contentBox.width}px`
    content.style.height = `${contentBox.height}px`
    const clipOf = (rect: DOMRect, radius: number) => {
      const top = Math.max(0, rect.top - union.top)
      const left = Math.max(0, rect.left - union.left)
      const right = Math.max(0, union.right - rect.right)
      const bottom = Math.max(0, union.bottom - rect.bottom)
      return `inset(${top}px ${right}px ${bottom}px ${left}px round ${radius}px)`
    }
    const placeShell = (rect: DOMRect) => {
      shell.style.left = `${rect.left - union.left}px`
      shell.style.top = `${rect.top - union.top}px`
      shell.style.width = `${rect.width}px`
      shell.style.height = `${rect.height}px`
    }
    shell.style.transition = "none"
    shell.style.right = "auto"
    shell.style.bottom = "auto"
    shell.style.borderRadius = `${startRadius}px`
    placeShell(first)
    node.style.transition = "none"
    node.style.clipPath = clipOf(first, startRadius)
    let settled = false
    const finish = () => {
      if (settled || !node.isConnected) return
      settled = true
      node.classList.remove("is-moving")
      node.style.transition = ""
      node.style.clipPath = ""
      node.style.left = held.left
      node.style.top = held.top
      node.style.right = held.right
      node.style.bottom = held.bottom
      node.style.width = held.width
      node.style.height = held.height
      node.style.maxHeight = held.maxHeight
      node.style.maxWidth = held.maxWidth
      node.style.border = held.border
      node.style.boxShadow = held.boxShadow
      node.style.padding = held.padding
      content.style.position = ""
      content.style.left = ""
      content.style.top = ""
      content.style.width = ""
      content.style.height = ""
      shell.style.transition = ""
      shell.style.left = ""
      shell.style.top = ""
      shell.style.right = ""
      shell.style.bottom = ""
      shell.style.width = ""
      shell.style.height = ""
      shell.style.borderRadius = ""
    }
    viewWindow.requestAnimationFrame(() => {
      viewWindow.requestAnimationFrame(() => {
        if (!node.isConnected) return
        const travel = "var(--motion-move) var(--ease-out)"
        shell.style.transition = `left ${travel}, top ${travel}, width ${travel}, height ${travel}, border-radius ${travel}`
        shell.style.borderRadius = `${toRadius}px`
        placeShell(last)
        node.style.transition = `clip-path ${travel}`
        node.style.clipPath = clipOf(last, toRadius)
        node.addEventListener("transitionend", (event) => {
          if (event.target !== node || event.propertyName !== "clip-path") return
          finish()
        })
        // setTimeout is wall time. Slowed playback stretches the transition and
        // does not stretch this timer, so the fallback waits out a 0.1 rate.
        viewWindow.setTimeout(finish, motionMoveMs() * 10 + 100)
      })
    })
  }

  function fadeContent(content: HTMLElement): void {
    content.style.transition = "none"
    content.style.opacity = "0"
    viewWindow.requestAnimationFrame(() => {
      viewWindow.requestAnimationFrame(() => {
        if (!content.isConnected) return
        content.style.transition = "opacity var(--motion-enter) var(--ease-out)"
        content.style.opacity = "1"
        const done = () => {
          content.style.transition = ""
          content.style.opacity = ""
          content.removeEventListener("transitionend", done)
        }
        content.addEventListener("transitionend", done)
      })
    })
  }

  function clearThanksTimer(): void {
    if (!thanksTimer) return
    viewWindow.clearTimeout(thanksTimer)
    thanksTimer = 0
  }

  function focusInsideControls(): boolean {
    const active = doc.activeElement
    return (
      active instanceof HTMLElement &&
      root.contains(active) &&
      active.matches("button, input, textarea, select, a")
    )
  }

  function armThanksFold(): void {
    clearThanksTimer()
    if (view !== "panel" || !thanks) return
    thanksTimer = viewWindow.setTimeout(() => {
      thanksTimer = 0
      if (view !== "panel" || !thanks) return
      if (focusInsideControls()) {
        const onBlur = () => {
          root.removeEventListener("focusout", onBlur)
          armThanksFold()
        }
        root.addEventListener("focusout", onBlur)
        return
      }
      foldPanel()
    }, 2500)
  }

  function clearToast(): void {
    if (toastTimer) viewWindow.clearTimeout(toastTimer)
    if (toastHideTimer) viewWindow.clearTimeout(toastHideTimer)
    toastTimer = 0
    toastHideTimer = 0
    if (onToastPointer) {
      doc.removeEventListener("pointerdown", onToastPointer, true)
      onToastPointer = null
    }
  }

  function armToast(): void {
    clearToast()
    toastTimer = viewWindow.setTimeout(() => finishToast(), 4000)
    onToastPointer = () => finishToast()
    doc.addEventListener("pointerdown", onToastPointer, true)
  }

  function finishToast(): void {
    if (view !== "hidden") return
    clearToast()
    const note = root.querySelector<HTMLElement>("[data-testing='hidden']")
    const remove = () => {
      if (view !== "hidden") return
      view = "gone"
      root.replaceChildren()
    }
    if (!note || !moves()) {
      remove()
      return
    }
    note.classList.add("is-leaving")
    note.addEventListener("transitionend", remove, { once: true })
    toastHideTimer = viewWindow.setTimeout(remove, 1000)
  }

  function dress(node: HTMLElement): HTMLElement {
    const shell = el(doc, "div", "testing-shell")
    shell.setAttribute("aria-hidden", "true")
    const content = el(doc, "div", "testing-content")
    while (node.firstChild) content.append(node.firstChild)
    node.append(shell, content)
    return node
  }

  function setInert(on: boolean): void {
    if (!on) {
      for (const node of frozen) node.removeAttribute("inert")
      frozen.length = 0
      return
    }
    for (const child of doc.body.children) {
      if (child === root || child.hasAttribute("inert")) continue
      child.setAttribute("inert", "")
      frozen.push(child)
    }
  }

  function titleBar(
    phrases: TestingPhrases,
    title: string | null,
    titleId: string | null,
    movable: boolean
  ): HTMLElement {
    const bar = el(doc, "div", "testing-titlebar ui-panel__bar")
    if (title && titleId) {
      const heading = el(doc, "h2", "testing-title type-body", title)
      heading.id = titleId
      heading.tabIndex = -1
      bar.append(heading)
    }
    bar.append(langSwitch(phrases))
    if (!movable || !wideSheet()) return bar
    bar.addEventListener("pointerdown", startDrag)
    bar.tabIndex = 0
    bar.setAttribute("aria-label", phrases.move)
    bar.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight ArrowUp ArrowDown")
    bar.addEventListener("keydown", nudge)
    return bar
  }

  function grip(phrases: TestingPhrases, round = true): HTMLButtonElement {
    const button = el(
      doc,
      "button",
      round ? "testing-grip ui-nest__icon ui-nest__icon--round" : "testing-grip ui-panel__icon"
    )
    button.type = "button"
    button.dataset.testing = "move"
    button.setAttribute("aria-label", phrases.move)
    hoverTip(button, phrases.move)
    button.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight ArrowUp ArrowDown")
    button.append(gripIcon(doc))
    button.addEventListener("keydown", nudge)
    button.addEventListener("pointerdown", startDrag)
    return button
  }

  function iconButton(
    label: string,
    testing: string,
    icon: SVGSVGElement,
    round = false,
    nest = false
  ): HTMLButtonElement {
    const part = nest ? "ui-nest__icon" : "ui-panel__icon"
    const roundClass = nest ? " ui-nest__icon--round" : " ui-panel__icon--round"
    const button = el(doc, "button", `testing-icon ${part}${round ? roundClass : ""}`)
    button.type = "button"
    button.dataset.testing = testing
    hoverTip(button, label)
    button.setAttribute("aria-label", label)
    button.append(icon)
    return button
  }

  function buildBar(phrases: TestingPhrases): HTMLElement {
    const bar = el(doc, "aside", "testing-surface ui-nest ui-nest--round-start ui-nest--round-end")
    bar.dataset.testing = "bar"
    bar.dataset.testingSurface = ""
    bar.setAttribute(
      "aria-label",
      sentMark ? `${phrases.barLabel}, ${phrases.sentMark}` : phrases.barLabel
    )
    const feedback = el(doc, "button", "ui-nest__mid")
    feedback.type = "button"
    feedback.dataset.testing = "feedback"
    feedback.append(chatIcon(doc), el(doc, "span", undefined, phrases.feedback))
    if (sentMark) {
      const mark = el(doc, "span", "testing-sent", phrases.sentMark)
      mark.dataset.testing = "sent-mark"
      mark.setAttribute("aria-hidden", "true")
      feedback.append(mark)
    }
    feedback.addEventListener("click", openPanel)
    const hide = iconButton(phrases.hide, "hide", crossIcon(doc), true, true)
    hide.addEventListener("click", hideBar)
    bar.append(grip(phrases), feedback, hide)
    root.append(bar)
    return bar
  }

  function buildHidden(phrases: TestingPhrases): HTMLElement {
    const note = el(doc, "div", "testing-surface testing-toast")
    note.dataset.testing = "hidden"
    note.dataset.testingSurface = ""
    note.tabIndex = -1
    note.setAttribute("role", "status")
    note.append(el(doc, "p", undefined, phrases.hiddenNote))
    root.append(note)
    if (toastAnchor) {
      // Right edge and bottom edge of the button that was here.
      note.style.right = `${Math.max(0, Math.round(viewWindow.innerWidth - toastAnchor.right))}px`
      note.style.bottom = `${Math.max(0, Math.round(viewWindow.innerHeight - toastAnchor.bottom))}px`
    }
    return note
  }

  function section(label: string, body: Node): HTMLElement {
    const block = el(doc, "section", "testing-section")
    block.append(el(doc, "h3", "testing-label", label), body)
    return block
  }

  function marked(className: string, text: string): HTMLElement {
    const paragraph = el(doc, "p", className)
    const [lead, tail] = text.split("{EN}")
    paragraph.append(lead ?? "")
    if (tail !== undefined) {
      paragraph.append(el(doc, "span", "testing-badge", "EN"), tail)
    }
    return paragraph
  }

  function tiles(phrases: TestingPhrases): HTMLElement {
    const grid = el(doc, "div", "testing-tiles")
    for (const tile of [
      [phrases.quickTitle, phrases.quickTime, phrases.quickBody],
      [phrases.comparativeTitle, phrases.comparativeTime, phrases.comparativeBody],
    ] as const) {
      const card = el(doc, "article", "testing-tile")
      const heading = el(doc, "h4", "testing-tile__title")
      heading.append(
        el(doc, "span", undefined, tile[0]),
        el(doc, "span", undefined, withMinuteSpace(tile[1]))
      )
      card.append(heading, el(doc, "p", undefined, tile[2]))
      grid.append(card)
    }
    return grid
  }

  /** One tap, optional. The choice is kept for the session and goes out with `session_start`. */
  function personaSection(phrases: TestingPhrases): HTMLElement {
    const group = el(doc, "div", "testing-choices is-wrap testing-persona")
    group.setAttribute("role", "radiogroup")
    group.setAttribute("aria-labelledby", "testing-persona-label")
    group.dataset.testing = "persona"
    let otherWrap: HTMLElement | null = null
    let otherField: HTMLInputElement | null = null
    const openOther = (focus: boolean) => {
      otherWrap?.classList.add("is-open")
      if (focus) otherField?.focus()
    }
    for (const persona of feedbackConfig.personas) {
      if (persona.id !== "other") {
        group.append(
          choice("persona", persona.id, persona.label[session.lang], session.persona === persona.id)
        )
        continue
      }
      const label = persona.label[session.lang]
      const wrap = el(doc, "div", "testing-persona-other")
      wrap.dataset.testing = "persona-other"
      const chip = choice("persona", "other", label, session.persona === "other")
      const field = doc.createElement("input")
      field.type = "text"
      field.className = "testing-persona-field"
      field.maxLength = 80
      field.placeholder = phrases.personaOtherPlaceholder
      field.setAttribute("aria-label", label)
      field.autocomplete = "off"
      field.value = readPersonaNote(session.memory)
      field.addEventListener("input", () => writePersonaNote(session.memory, field.value))
      field.addEventListener("blur", () => {
        if (field.value.trim() === "") wrap.classList.remove("is-open")
      })
      const radio = chip.querySelector("input")
      radio?.addEventListener("click", () => {
        if (radio instanceof HTMLInputElement && radio.checked) openOther(true)
      })
      if (session.persona === "other" && field.value.trim() !== "") wrap.classList.add("is-open")
      wrap.append(chip, field)
      otherWrap = wrap
      otherField = field
      group.append(wrap)
    }
    group.addEventListener("change", () => {
      const picked = group.querySelector<HTMLInputElement>("input[type='radio']:checked")
      if (!picked || !isPersona(picked.value)) return
      session.persona = picked.value
      writePersona(session.memory, picked.value)
      if (picked.value === "other") openOther(true)
      else otherWrap?.classList.remove("is-open")
    })
    const block = section(phrases.personaLabel, group)
    const heading = block.querySelector(".testing-label")
    if (heading) {
      heading.id = "testing-persona-label"
      heading.append(el(doc, "span", "testing-optional", `\u00A0(${phrases.optional})`))
    }
    return block
  }

  function endSection(phrases: TestingPhrases): HTMLElement {
    const row = el(doc, "div", "testing-end")
    row.append(lockIcon(doc), el(doc, "p", "type-body", phrases.endNote))
    return section(phrases.endLabel, row)
  }

  function buildModal(phrases: TestingPhrases): HTMLElement {
    const dialog = sheet("testing-modal-title")
    dialog.dataset.testing = "modal"
    const head = titleBar(phrases, phrases.eyebrow, "testing-modal-title", false)
    const body = el(doc, "div", "testing-body testing-view")
    const greeting = el(
      doc,
      "p",
      "testing-greet",
      greet && session.name ? phrases.titleNamed(session.name) : phrases.title
    )
    const before = el(doc, "div", "testing-stack")
    const praise = el(doc, "p", "type-body", phrases.antiPraise)
    praise.dataset.testing = "anti-praise"
    before.append(praise, marked("testing-quiet", phrases.beforeNote))
    body.append(
      greeting,
      section(phrases.beforeLabel, before),
      personaSection(phrases),
      section(phrases.waysLabel, tiles(phrases)),
      endSection(phrases)
    )
    const foot = el(doc, "div", "testing-foot testing-foot--split")
    const start = el(doc, "button", "ui-pill", phrases.start)
    start.type = "button"
    start.dataset.testing = "start"
    start.addEventListener("click", dismissModal)
    const note = el(doc, "div", "testing-privacy-wrap")
    note.append(el(doc, "p", "testing-privacy", phrases.privacy), environmentDisclosure(phrases))
    foot.append(note, start)
    dialog.append(head, body, foot)
    root.append(dialog)
    return dialog
  }

  function buildPanel(phrases: TestingPhrases): HTMLElement {
    const about = panelMode === "about" && !thanks
    const dialog = sheet(about ? "testing-about-title" : "testing-panel-title")
    dialog.dataset.testing = "panel"
    if (about) dialog.dataset.panel = "about"
    const head = titleBar(
      phrases,
      about ? phrases.about : phrases.feedback,
      about ? "testing-about-title" : "testing-panel-title",
      true
    )
    if (about) {
      const back = iconButton(phrases.back, "back", lineIcon(doc, "M10 4.2 6 8l4 3.8"))
      back.addEventListener("click", backToForm)
      head.prepend(back)
    } else if (!thanks) {
      const help = iconButton(phrases.about, "about", questionIcon(doc))
      help.addEventListener("click", openAbout)
      head.append(help)
    }
    const fold = iconButton(phrases.fold, "fold", lineIcon(doc, "M3.5 6.5l4.5 4 4.5-4"))
    fold.addEventListener("click", foldPanel)
    head.append(fold)
    if (thanks) dialog.dataset.thanks = ""
    dialog.append(head)
    dialog.append(thanks ? thanksBody(phrases) : about ? aboutBody(phrases) : formBody(phrases))
    root.append(dialog)
    return dialog
  }

  function aboutBody(phrases: TestingPhrases): HTMLElement {
    const body = el(doc, "div", "testing-body testing-view")
    const ways = el(doc, "div", "testing-ways")
    ways.append(tiles(phrases))
    const notes = marked("type-body testing-quiet", phrases.stored)
    const list = el(doc, "ul", "testing-list")
    for (const item of phrases.reach) list.append(el(doc, "li", undefined, item))
    body.append(
      section(phrases.howLabel, ways),
      section(phrases.notesLabel, notes),
      section(phrases.environmentTitle, environmentBlock(phrases)),
      section(phrases.reachLabel, list)
    )
    const foot = el(doc, "div", "testing-foot testing-foot--end")
    const back = el(doc, "button", "testing-ghost", phrases.back)
    back.type = "button"
    back.dataset.testing = "back-form"
    back.addEventListener("click", backToForm)
    foot.append(back)
    const wrap = el(doc, "div", "testing-sheet")
    wrap.append(body, foot)
    return wrap
  }

  /** The switch and, while it is off, the line that says what stays recorded. One choice. */
  function environmentBlock(phrases: TestingPhrases, withBody = true): HTMLElement {
    const block = el(doc, "div", "testing-env")
    if (withBody) block.append(el(doc, "p", "type-body testing-quiet", phrases.environmentBody))
    const on = environmentShared()
    const label = el(doc, "label", "testing-switch")
    const input = doc.createElement("input")
    input.type = "checkbox"
    input.setAttribute("role", "switch")
    input.dataset.testing = "environment-switch"
    input.checked = on
    label.append(
      input,
      el(doc, "span", "testing-switch__track"),
      el(doc, "span", undefined, phrases.environmentSwitch)
    )
    const off = el(doc, "p", "testing-quiet testing-env__off", phrases.environmentOff)
    off.dataset.testing = "environment-off"
    off.hidden = on
    input.addEventListener("change", () => {
      setEnvironmentShared(input.checked, session.sessionId, session.memory)
      for (const other of root.querySelectorAll<HTMLInputElement>(
        "[data-testing='environment-switch']"
      )) {
        other.checked = input.checked
      }
      for (const line of root.querySelectorAll<HTMLElement>("[data-testing='environment-off']")) {
        line.hidden = input.checked
      }
    })
    block.append(label, off)
    return block
  }

  /** The welcome's "What I record": closed until asked, so the welcome stays short. */
  function environmentDisclosure(phrases: TestingPhrases): HTMLElement {
    const wrap = el(doc, "div", "ui-expand testing-more")
    const trigger = el(
      doc,
      "button",
      "ui-expand__trigger testing-more__trigger",
      phrases.environmentMore
    )
    trigger.type = "button"
    trigger.dataset.testing = "environment-more"
    trigger.setAttribute("aria-expanded", "false")
    trigger.setAttribute("aria-controls", "testing-environment")
    const panel = el(doc, "div", "ui-expand__panel")
    panel.id = "testing-environment"
    panel.setAttribute("inert", "")
    const content = el(doc, "div", "ui-expand__content")
    content.append(environmentBlock(phrases))
    panel.append(content)
    trigger.addEventListener("click", () => {
      const open = trigger.getAttribute("aria-expanded") !== "true"
      trigger.setAttribute("aria-expanded", String(open))
      panel.toggleAttribute("inert", !open)
    })
    wrap.append(trigger, panel)
    return wrap
  }

  function thanksBody(phrases: TestingPhrases): HTMLElement {
    const body = el(doc, "div", "testing-body")
    const line = el(doc, "p", "type-body")
    line.dataset.testing = "thanks"
    line.textContent = thanksName ? phrases.thanksNamed(thanksName) : phrases.thanks
    const again = el(doc, "button", "ui-pill", phrases.another)
    again.type = "button"
    again.dataset.testing = "another"
    again.addEventListener("click", () => {
      thanks = false
      thanksName = ""
      error = ""
      paint("[data-testing-dialog]")
    })
    body.append(line, again)
    return body
  }

  function formBody(phrases: TestingPhrases): HTMLFormElement {
    const form = doc.createElement("form")
    form.className = "testing-form"
    form.noValidate = true
    const scroll = el(doc, "div", "testing-scroll")
    const reading = el(
      doc,
      "p",
      "type-body",
      phrases.variantSentence(copyVariant(viewWindow.location.search))
    )
    reading.dataset.testing = "variant"
    const required = el(doc, "p", "testing-quiet", phrases.requiredScores)
    required.id = "testing-required"
    const intro = el(doc, "div", "testing-intro")
    intro.append(reading)
    if (session.rated !== copyVariant(viewWindow.location.search)) {
      // The scales are about the variant from the link, however the reader has switched.
      const rated = el(doc, "p", "type-body", phrases.ratedSentence(session.rated))
      rated.dataset.testing = "rated"
      intro.append(rated)
    }
    intro.append(required)
    scroll.append(intro, ...scaleOrder.map((name) => scale(name)))
    if (asksFavorite(seen)) scroll.append(favorites(phrases), reasonTags(phrases))
    scroll.append(frictionField(phrases), signatureField(phrases))
    const alert = el(doc, "p", "testing-error")
    alert.id = "testing-error"
    alert.setAttribute("role", "alert")
    alert.textContent = error
    const send = el(doc, "button", "ui-pill", phrases.send)
    send.type = "submit"
    send.disabled = sending
    const foot = el(doc, "div", "testing-foot")
    foot.append(alert, send)
    form.append(scroll, foot)
    form.addEventListener("submit", (event) => {
      event.preventDefault()
      void submit(form, phrases)
    })
    return form
  }

  /** The question's words in the feedback language, from the config. */
  function ask(id: string): string {
    return (
      feedbackConfig.questions.find((question) => question.id === id)?.prompt[session.lang] ?? ""
    )
  }

  function scale(name: ScaleId): HTMLFieldSetElement {
    const def = feedbackConfig.scales.find((item) => item.id === name)
    const field = doc.createElement("fieldset")
    field.className = "testing-question"
    field.dataset.testing = `scale-${name}`
    field.append(el(doc, "legend", "type-body", def?.label[session.lang] ?? name))
    const wrap = el(doc, "div", "testing-scale")
    const row = el(doc, "div", "testing-choices")
    const min = def?.min ?? 1
    const max = def?.max ?? 5
    for (let value = min; value <= max; value += 1) {
      row.append(choice(`${name}`, String(value), String(value), scores[name] === value))
    }
    const ends = el(doc, "p", "testing-ends")
    ends.id = `testing-ends-${name}`
    ends.append(
      el(doc, "span", undefined, def?.anchors.low[session.lang] ?? ""),
      el(doc, "span", undefined, def?.anchors.high[session.lang] ?? "")
    )
    // A screen reader hears the scale's two ends with the group, not only "1" to "5".
    field.setAttribute("aria-describedby", `testing-required ${ends.id}`)
    wrap.append(row, ends)
    field.append(wrap)
    row.addEventListener("change", () => {
      const selected = field.querySelector<HTMLInputElement>("input:checked")
      const number = Number(selected?.value)
      if (number >= min && number <= max) scores[name] = number
    })
    return field
  }

  function favorites(phrases: TestingPhrases): HTMLFieldSetElement {
    const field = doc.createElement("fieldset")
    field.className = "testing-question"
    field.append(el(doc, "legend", "type-body", ask("favorite")))
    const row = el(doc, "div", "testing-choices is-wrap")
    for (const id of versionOrder) {
      if (!seen.includes(id)) continue
      row.append(choice("favorite", id, phrases.versionName(id), favorite === id))
    }
    row.addEventListener("change", () => {
      const selected = field.querySelector<HTMLInputElement>("input:checked")
      if (selected && isFavorite(selected.value) && selected.value !== "one")
        favorite = selected.value
    })
    field.append(row)
    return field
  }

  /** Optional tags for why that favourite. Any number, none required. */
  function reasonTags(phrases: TestingPhrases): HTMLFieldSetElement {
    const field = doc.createElement("fieldset")
    field.className = "testing-question"
    field.dataset.testing = "reasons"
    const legend = el(doc, "legend", "testing-label-row")
    legend.append(
      el(doc, "span", "type-body", ask("reasons")),
      el(doc, "span", "testing-quiet", phrases.optional)
    )
    field.append(legend)
    const row = el(doc, "div", "testing-choices is-wrap")
    for (const reason of feedbackConfig.favoriteReasons) {
      row.append(
        choice(
          "reason",
          reason.id,
          reason.label[session.lang],
          reasons.includes(reason.id),
          "checkbox"
        )
      )
    }
    row.addEventListener("change", () => {
      reasons = feedbackConfig.favoriteReasons
        .map((reason) => reason.id)
        .filter((id) => row.querySelector<HTMLInputElement>(`input[value="${id}"]`)?.checked)
    })
    field.append(row)
    return field
  }

  /** The main question: what did not work. A sentence is enough, and it may stay empty. */
  function frictionField(phrases: TestingPhrases): HTMLElement {
    const wrap = el(doc, "div", "testing-question testing-question--main")
    const row = el(doc, "div", "testing-label-row")
    const label = el(doc, "label", "type-body", ask("friction"))
    label.htmlFor = "testing-friction"
    row.append(label, el(doc, "span", "testing-quiet", phrases.optional))
    const area = doc.createElement("textarea")
    area.id = "testing-friction"
    area.className = "testing-field"
    area.maxLength = 2000
    area.placeholder =
      feedbackConfig.questions.find((question) => question.id === "friction")?.placeholder?.[
        session.lang
      ] ?? ""
    area.value = friction
    area.addEventListener("input", () => {
      friction = area.value
    })
    wrap.append(row, area)
    return wrap
  }

  function signatureField(phrases: TestingPhrases): HTMLElement {
    const wrap = el(doc, "div", "testing-question")
    if (session.name && !editingSignature) {
      const line = el(doc, "p", "testing-signed type-body")
      line.append(el(doc, "span", undefined, phrases.signed(session.name)))
      line.append(el(doc, "span", "testing-signed-dot", "·"))
      const change = el(doc, "button", undefined, phrases.changeSignature)
      change.type = "button"
      change.dataset.testing = "change-signature"
      change.setAttribute("aria-label", phrases.changeSignatureLabel)
      change.addEventListener("click", () => {
        editingSignature = true
        paint("[data-testing='signature']")
      })
      const dot = line.querySelector(".testing-signed-dot")
      if (dot) dot.setAttribute("aria-hidden", "true")
      line.append(change)
      wrap.append(line)
      return wrap
    }
    const label = el(doc, "label", "type-body", phrases.nameLabel)
    label.htmlFor = "testing-signature"
    const input = doc.createElement("input")
    input.id = "testing-signature"
    input.className = "testing-field"
    input.dataset.testing = "signature"
    input.maxLength = 80
    input.setAttribute("autocomplete", "nickname")
    input.value = session.name
    input.placeholder = phrases.namePlaceholder
    input.addEventListener("input", () => applyName(input.value))
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return
      event.preventDefault()
      editingSignature = false
      paint(session.name ? "[data-testing='change-signature']" : "[data-testing='signature']")
    })
    if (editingSignature) {
      input.addEventListener("blur", () => {
        viewWindow.setTimeout(() => {
          if (view !== "panel" || !editingSignature) return
          editingSignature = false
          paint(session.name ? "[data-testing='change-signature']" : "[data-testing='signature']")
        }, 0)
      })
    }
    wrap.append(label, input)
    return wrap
  }

  function choice(
    name: string,
    value: string,
    label: string,
    checked: boolean,
    type: "radio" | "checkbox" = "radio"
  ): HTMLLabelElement {
    const wrap = doc.createElement("label")
    wrap.className = "testing-choice"
    const input = doc.createElement("input")
    input.type = type
    input.name = `testing-${name}`
    input.value = value
    input.checked = checked
    wrap.append(input, el(doc, "span", undefined, label))
    return wrap
  }

  function langSwitch(phrases: TestingPhrases): HTMLElement {
    const group = el(doc, "div", "testing-lang")
    group.setAttribute("role", "group")
    group.setAttribute("aria-label", phrases.langLabel)
    group.append(el(doc, "span", "testing-lang-name", phrases.formLang))
    const segment = el(doc, "div", "testing-segment")
    for (const code of ["en", "pl"] as const) {
      const button = el(doc, "button", undefined, code.toUpperCase())
      button.type = "button"
      button.dataset.lang = code
      button.setAttribute("aria-pressed", String(session.lang === code))
      button.addEventListener("click", () => setLang(code))
      segment.append(button)
    }
    group.append(segment)
    return group
  }

  function backdropOf(kind: "modal" | "panel"): HTMLElement {
    const backdrop = el(doc, "div", "testing-backdrop")
    backdrop.dataset.testing = kind === "modal" ? "modal-backdrop" : "panel-backdrop"
    backdrop.addEventListener("click", () => {
      if (kind === "modal") dismissModal()
      else foldPanel()
    })
    return backdrop
  }

  function sheet(titleId: string): HTMLElement {
    const dialog = el(doc, "div", "testing-surface ui-panel")
    dialog.dataset.testingSurface = ""
    dialog.dataset.testingDialog = ""
    dialog.setAttribute("role", "dialog")
    dialog.setAttribute("aria-modal", "true")
    dialog.setAttribute("aria-labelledby", titleId)
    dialog.tabIndex = -1
    return dialog
  }

  async function submit(form: HTMLFormElement, phrases: TestingPhrases): Promise<void> {
    if (sending) return
    const given: Scores = {}
    for (const name of scaleOrder) {
      const value = readScore(form, name)
      if (value !== null) given[name] = value
    }
    const clarity = given.clarity
    const level = given.level
    const conviction = given.conviction
    const showError = (message: string, focus: string) => {
      error = message
      const alert = form.querySelector(".testing-error")
      if (alert) alert.textContent = error
      form.querySelector<HTMLElement>(focus)?.focus()
    }
    if (clarity === undefined || level === undefined || conviction === undefined) {
      const missing = scaleOrder.find((name) => given[name] === undefined)
      showError(phrases.missingScores, `[data-testing='scale-${missing}'] input`)
      return
    }
    let chosen: FavoriteId = "one"
    if (asksFavorite(seen)) {
      const picked = form.querySelector<HTMLInputElement>("input[name='testing-favorite']:checked")
      if (!picked || !isFavorite(picked.value) || picked.value === "one") {
        showError(phrases.missingFavorite, "input[name='testing-favorite']")
        return
      }
      chosen = picked.value
      favorite = chosen
    }
    error = ""
    sending = true
    const button = form.querySelector<HTMLButtonElement>("button[type='submit']")
    if (button) button.disabled = true
    const signatureInput = form.querySelector("#testing-signature") as HTMLInputElement | null
    if (signatureInput) applyName(signatureInput.value)
    const note =
      (form.querySelector("#testing-friction") as HTMLTextAreaElement | null)?.value ?? ""
    const tags = asksFavorite(seen)
      ? feedbackConfig.favoriteReasons
          .map((reason) => reason.id)
          .filter(
            (id) =>
              form.querySelector<HTMLInputElement>(`input[name='testing-reason'][value='${id}']`)
                ?.checked
          )
      : []
    const payload = feedbackSubmitted(
      pageContext(doc, session),
      session.persona,
      crypto.randomUUID(),
      {
        scores: { clarity, level, conviction },
        favorite: chosen,
        favoriteReasons: tags,
        friction: note.trim(),
        signature: session.name,
      },
      readPersonaNote(session.memory)
    )
    try {
      const response = await postTelemetryAwait(payload)
      if (!response.ok) throw new Error(String(response.status))
      thanks = true
      thanksName = session.name
      sentMark = true
      sending = false
      scores = {}
      friction = ""
      favorite = null
      reasons = []
      editingSignature = false
      paint("[data-testing-dialog]")
    } catch {
      sending = false
      if (button) button.disabled = false
      showError(phrases.sendFailed, "button[type='submit']")
    }
  }
}

function laidOut(node: HTMLElement): DOMRect {
  const rect = node.getBoundingClientRect()
  const style = getComputedStyle(node)
  let x = 0
  let y = 0
  if (style.transform !== "none") {
    const shift = new DOMMatrix(style.transform)
    x += shift.m41
    y += shift.m42
  }
  if (style.translate && style.translate !== "none") {
    const parts = style.translate.split(" ")
    x += Number.parseFloat(parts[0] ?? "0") || 0
    y += Number.parseFloat(parts[1] ?? "0") || 0
  }
  if (x === 0 && y === 0) return rect
  return new DOMRect(rect.x - x, rect.y - y, rect.width, rect.height)
}

function readScore(form: HTMLFormElement, name: ScaleId): number | null {
  const def = feedbackConfig.scales.find((item) => item.id === name)
  const selected = form.querySelector<HTMLInputElement>(`input[name="testing-${name}"]:checked`)
  const value = Number(selected?.value)
  if (!Number.isInteger(value) || value < (def?.min ?? 1) || value > (def?.max ?? 5)) return null
  return value
}

function isFavorite(value: string): value is FavoriteId {
  return (
    value === "one" ||
    value === "" ||
    value === "a" ||
    value === "b" ||
    value === "c" ||
    value === "d"
  )
}

function trap(container: HTMLElement, event: KeyboardEvent): void {
  const items = [
    ...container.querySelectorAll<HTMLElement>("button, input, textarea, select, a[href]"),
  ].filter((node) => !node.hasAttribute("disabled") && !node.closest("[hidden]"))
  if (items.length === 0) {
    event.preventDefault()
    return
  }
  const first = items[0]
  const last = items[items.length - 1]
  if (!first || !last) return
  const active = container.ownerDocument.activeElement
  const inside = active instanceof Node && container.contains(active)
  if (event.shiftKey && (active === first || !inside)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && (active === last || active === container)) {
    event.preventDefault()
    first.focus()
  }
}

function el<T extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: T,
  className: string | undefined = "",
  text?: string
): HTMLElementTagNameMap[T] {
  const node = doc.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function svgEl(doc: Document): SVGSVGElement {
  const node = doc.createElementNS(SVG, "svg")
  node.setAttribute("viewBox", "0 0 16 16")
  node.setAttribute("width", "16")
  node.setAttribute("height", "16")
  node.setAttribute("aria-hidden", "true")
  return node
}

function placeMemory(viewWindow: Window, fallback: Memory): Memory {
  try {
    const store = viewWindow.localStorage
    const probe = "strm.testing.probe"
    store.setItem(probe, "1")
    store.removeItem(probe)
    return store
  } catch {
    return fallback
  }
}

function hoverTip(node: HTMLElement, text: string): void {
  const view = node.ownerDocument.defaultView
  if (!view?.matchMedia("(hover: hover) and (pointer: fine)").matches) return
  node.dataset.tip = text
}

function chatIcon(doc: Document): SVGSVGElement {
  const node = svgEl(doc)
  node.setAttribute("fill", "none")
  const path = doc.createElementNS(SVG, "path")
  path.setAttribute("d", "M3.2 4.2h9.6v6.2H7.4L5.2 12.6V10.4H3.2z")
  path.setAttribute("stroke", "currentColor")
  path.setAttribute("stroke-width", "1.5")
  path.setAttribute("stroke-linejoin", "round")
  node.append(path)
  return node
}

function gripIcon(doc: Document): SVGSVGElement {
  const node = svgEl(doc)
  for (const [cx, cy] of [
    [5, 3],
    [11, 3],
    [5, 8],
    [11, 8],
    [5, 13],
    [11, 13],
  ] as const) {
    const dot = doc.createElementNS(SVG, "circle")
    dot.setAttribute("cx", String(cx))
    dot.setAttribute("cy", String(cy))
    dot.setAttribute("r", "1.15")
    dot.setAttribute("fill", "currentColor")
    node.append(dot)
  }
  return node
}

function lineIcon(doc: Document, d: string): SVGSVGElement {
  const node = svgEl(doc)
  node.setAttribute("fill", "none")
  const path = doc.createElementNS(SVG, "path")
  path.setAttribute("d", d)
  path.setAttribute("stroke", "currentColor")
  path.setAttribute("stroke-width", "1.5")
  path.setAttribute("stroke-linecap", "round")
  node.append(path)
  return node
}

function crossIcon(doc: Document): SVGSVGElement {
  return lineIcon(doc, "M4.5 4.5l7 7M11.5 4.5l-7 7")
}

function questionIcon(doc: Document): SVGSVGElement {
  const node = svgEl(doc)
  node.setAttribute("fill", "none")
  const circle = doc.createElementNS(SVG, "circle")
  circle.setAttribute("cx", "8")
  circle.setAttribute("cy", "8")
  circle.setAttribute("r", "6.15")
  const path = doc.createElementNS(SVG, "path")
  path.setAttribute("d", "M6.35 6.45a1.75 1.75 0 1 1 2.45 1.65c-.55.25-.8.65-.8 1.15V10")
  const dot = doc.createElementNS(SVG, "circle")
  dot.setAttribute("cx", "8")
  dot.setAttribute("cy", "12.05")
  dot.setAttribute("r", "0.7")
  dot.setAttribute("fill", "currentColor")
  for (const part of [circle, path]) {
    part.setAttribute("fill", "none")
    part.setAttribute("stroke", "currentColor")
    part.setAttribute("stroke-width", "1.5")
    part.setAttribute("stroke-linecap", "round")
  }
  node.append(circle, path, dot)
  return node
}
