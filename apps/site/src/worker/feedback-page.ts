// The HTML of GET /_feedback-review (#174). One reader, Jan. Every tester string goes
// through `esc`; the styles read strm-ui tokens only (the built stylesheet is linked, and
// the few rules below use its roles), so light, dark and the phone follow the site.
//
// When the Worker does not find that stylesheet, the motion roles are undefined, so a
// fade does not run and the end state shows at once. A grid rule placed before the link
// still closes a row, and loses to the same selectors in strm-ui when the file is found.
// The closed state and `inert` are added by the script. Without JavaScript a note body
// stays open (`html:not(.js)`), which is how the page read before the disclosure.

import type { FeedbackReport, Note, SilentSession } from "./feedback-data.ts"

export interface PageOptions {
  /** Href of the built strm-ui stylesheet, when the Worker found it. */
  stylesheet?: string | null
  /** Selected favourite filter: a favourite id, or null for all. */
  filter?: string | null
}

const COPY_NAMES: Record<string, string> = { "": "Default", a: "A", b: "B", c: "C", d: "D" }
const FAVORITE_NAMES: Record<string, string> = { ...COPY_NAMES, one: "Only viewed one" }
const FILTERS = ["", "a", "b", "c", "d", "one"] as const

const MILESTONE_NAMES: Record<string, string> = {
  equation: "Equation",
  words: "Words",
  structure: "Structure",
  look: "Look",
  card: "Card",
  work: "Work",
  depth: "Depth",
}

export function esc(value: unknown): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

export function formatDate(iso: string): string {
  const date = new Date(iso)
  if (iso === "" || Number.isNaN(date.getTime()) || date.getTime() === 0) return "unknown time"
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Oslo",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date)
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null) return "unknown"
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`
}

function furthestText(value: { milestone: string; depth: number } | null): string {
  if (!value) return "no scroll recorded"
  return `${MILESTONE_NAMES[value.milestone] ?? value.milestone}, ${value.depth}% deep`
}

/* Closes a disclosure with the same selectors as ui-expand, before the site stylesheet.
   Same specificity, so strm-ui wins when it loads and adds the fade. */
const FALLBACK = `.ui-expand__panel{display:grid;grid-template-rows:0fr}.ui-expand__content{min-height:0;overflow:hidden}.ui-expand:is([open],:has(> .ui-expand__trigger[aria-expanded="true"]))>.ui-expand__panel{grid-template-rows:1fr}`

export function renderPage(report: FeedbackReport, options: PageOptions = {}): string {
  const filter = options.filter ?? null
  const shown = filter === null ? report.notes : report.notes.filter((n) => n.favorite === filter)
  const link = options.stylesheet ? `<link rel="stylesheet" href="${esc(options.stylesheet)}">` : ""
  const stamp = formatDate(report.generatedAt)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>Feedback review</title>
<script>document.documentElement.classList.add("js")</script>
<style>${FALLBACK}</style>
${link}
<style>${STYLE}</style>
</head>
<body>
<main class="fr">
<header class="fr-head">
  <div>
    <p class="fr-eyebrow">Testing notes, private</p>
    <h1 class="fr-title">Feedback review</h1>
    <p class="fr-meta">Read ${esc(stamp)} (Oslo)</p>
  </div>
  <a class="fr-button" href="/api/feedback-list" download="feedback-${esc(report.generatedAt.slice(0, 10))}.json">Export all as JSON</a>
</header>
${renderSummary(report)}
${renderFilters(report, filter)}
<section aria-labelledby="notes-h">
  <div class="fr-notes-head">
    <h2 id="notes-h" class="fr-h2">${filter === null ? "Notes, newest first" : `Notes, favourite: ${esc(FAVORITE_NAMES[filter] ?? filter)}`} <span class="fr-count">${shown.length}</span></h2>
    ${shown.length > 1 ? MODE_TOGGLE : ""}
  </div>
  ${shown.length === 0 ? `<p class="fr-empty">${report.notes.length === 0 ? "No notes yet." : "No notes with this favourite."}</p>` : `<div class="fr-notes" id="notes" data-mode="list">\n${shown.map((note, index) => renderNote(note, noteId(shown, index))).join("\n")}\n</div>${shown.length > 1 ? PAGER(shown.length) : ""}`}
</section>
${renderSilent(report.silent)}
<dialog class="fr-dialog ui-overlay" id="confirm" aria-labelledby="confirm-h">
  <form method="dialog">
    <h2 id="confirm-h" class="fr-h2">Delete this session?</h2>
    <p id="confirm-text" class="fr-meta"></p>
    <div class="fr-actions">
      <button class="fr-button" value="cancel">Keep it</button>
      <button class="fr-button fr-danger" value="delete">Delete session</button>
    </div>
  </form>
</dialog>
</main>
<script>${SCRIPT}</script>
</body>
</html>
`
}

function renderSummary(report: FeedbackReport): string {
  const { summary } = report
  const favorites = FILTERS.map((id) => {
    const count = summary.favorites[id] ?? 0
    const width = summary.notes === 0 ? 0 : Math.round((count / summary.notes) * 100)
    return `<li class="fr-bar"><span class="fr-bar-name">${esc(FAVORITE_NAMES[id] ?? id)}</span><span class="fr-bar-track" aria-hidden="true"><span class="fr-bar-fill" style="width:${width}%"></span></span><span class="fr-bar-num">${count}</span></li>`
  }).join("")
  const avg = summary.averages
  const averages = avg
    ? [
        ["Visuals", avg.visuals],
        ["Clarity", avg.clarity],
        ["Tone", avg.tone],
      ]
        .map(
          ([name, value]) =>
            `<div class="fr-stat"><dt>${esc(name)}</dt><dd>${esc(value)}<span class="fr-of"> / 5</span></dd></div>`
        )
        .join("")
    : `<p class="fr-empty">Averages appear with the first note.</p>`
  return `<section class="fr-summary" aria-labelledby="sum-h">
  <h2 id="sum-h" class="fr-h2">Summary</h2>
  <dl class="fr-stats">
    <div class="fr-stat"><dt>Notes</dt><dd>${summary.notes}</dd></div>
    <div class="fr-stat"><dt>Sessions</dt><dd>${summary.sessions}</dd></div>
  </dl>
  <h3 class="fr-h3">Average scores</h3>
  <dl class="fr-stats">${averages}</dl>
  <h3 class="fr-h3">Favourite version</h3>
  <ul class="fr-bars">${favorites}</ul>
</section>`
}

function renderFilters(report: FeedbackReport, filter: string | null): string {
  const chip = (id: string | null, label: string, count: number): string => {
    const current = id === filter
    const href =
      id === null ? "/_feedback-review" : `/_feedback-review?favorite=${id === "" ? "default" : id}`
    return `<a class="fr-chip" href="${href}"${current ? ' aria-current="true"' : ""}>${esc(label)} <span class="fr-count">${count}</span></a>`
  }
  const chips = [
    chip(null, "All", report.summary.notes),
    ...FILTERS.map((id) => chip(id, FAVORITE_NAMES[id] ?? id, report.summary.favorites[id] ?? 0)),
  ]
  return `<nav class="fr-filters" aria-label="Filter by favourite">${chips.join("")}</nav>`
}

function scoreRow(label: string, value: number): string {
  const marks = [1, 2, 3, 4, 5]
    .map((n) => `<span class="fr-mark${n <= value ? " is-on" : ""}"></span>`)
    .join("")
  return `<div class="fr-score"><dt>${esc(label)}</dt><dd><span class="fr-marks" aria-hidden="true">${marks}</span><span class="fr-num">${value}<span class="fr-of">/5</span></span></dd></div>`
}

/** A stable anchor per note: the session id, with a suffix when a session sent two. */
function noteId(notes: Note[], index: number): string {
  const note = notes[index]
  if (!note) return "note"
  const earlier = notes.slice(0, index).filter((n) => n.sessionId === note.sessionId).length
  return `note-${note.sessionId}${earlier === 0 ? "" : `-${earlier + 1}`}`
}

const MODE_TOGGLE = `<div class="fr-mode" role="group" aria-label="View">
      <button type="button" class="fr-seg" data-mode="list" aria-pressed="true">List</button>
      <button type="button" class="fr-seg" data-mode="one" aria-pressed="false">One by one</button>
    </div>`

const PAGER = (total: number): string => `
<nav class="fr-pager" id="pager" aria-label="Notes">
  <button type="button" class="fr-button" data-step="-1">Previous</button>
  <p class="fr-pos" id="pos" aria-live="polite">1 / ${total}</p>
  <button type="button" class="fr-button" data-step="1">Next</button>
</nav>`

function firstLine(comment: string): string {
  const line = comment.split(/\r?\n/).find((l) => l.trim() !== "") ?? ""
  return line.trim()
}

function renderNote(note: Note, id: string): string {
  const c = note.context
  const switchedText =
    c.switches.length === 0
      ? "none"
      : c.switches
          .map((s) => `${esc(COPY_NAMES[s.from] ?? s.from)} to ${esc(COPY_NAMES[s.to] ?? s.to)}`)
          .join(", ")
  const name = note.testerName || note.signature || "Anonymous"
  const signed =
    note.signature && note.signature !== note.testerName ? ` (signed ${esc(note.signature)})` : ""
  const when = esc(formatDate(note.receivedAt))
  const favourite = esc(FAVORITE_NAMES[note.favorite] ?? note.favorite)
  const snippet = firstLine(note.comment)
  const label = `Visuals ${note.scores.visuals}, clarity ${note.scores.clarity}, tone ${note.scores.tone}, out of 5`
  return `<article class="fr-card ui-expand" id="${esc(id)}" data-session="${esc(note.sessionId)}">
  <button type="button" class="fr-row ui-expand__trigger" aria-controls="${esc(id)}-body">
    <span class="fr-row-top"><span class="fr-name">${esc(name)}</span><span class="fr-meta">${when}</span></span>
    <span class="fr-row-meta">
      <span class="fr-mini" role="img" aria-label="${esc(label)}"><b>${note.scores.visuals}</b><b>${note.scores.clarity}</b><b>${note.scores.tone}</b></span>
      <span class="fr-tag">Favourite ${favourite}</span>
      <span class="fr-tag">${c.device === "phone" ? "Phone" : "Desktop"}</span>
    </span>
    <span class="fr-snippet${snippet ? "" : " fr-empty"}">${snippet ? esc(snippet) : "No comment"}</span>
  </button>
  <div class="ui-expand__panel" id="${esc(id)}-body">
  <div class="ui-expand__content">
  <div class="fr-body">
    <header class="fr-card-head">
      <h3 class="fr-name-big">${esc(name)}<span class="fr-signed">${signed}</span></h3>
      <time class="fr-meta" datetime="${esc(note.receivedAt)}">${when}</time>
    </header>
    <dl class="fr-scores">
      ${scoreRow("Visuals", note.scores.visuals)}
      ${scoreRow("Clarity", note.scores.clarity)}
      ${scoreRow("Tone", note.scores.tone)}
    </dl>
    <p class="fr-facts"><span>Favourite <strong>${favourite}</strong></span><span>Saw copy <strong>${esc(COPY_NAMES[note.copy] ?? note.copy)}</strong></span></p>
    ${note.comment ? `<p class="fr-comment">${esc(note.comment)}</p>` : `<p class="fr-empty">No comment.</p>`}
    <details class="fr-context ui-expand">
      <summary class="ui-expand__trigger">Context of this session</summary>
      <div class="ui-expand__panel"><div class="ui-expand__content">
      <dl class="fr-ctx">
        <div><dt>Device</dt><dd>${c.device === "phone" ? "Phone" : "Desktop"}, ${c.viewport.w} x ${c.viewport.h}</dd></div>
        <div><dt>Time to the note</dt><dd>${esc(formatDuration(c.secondsToNote))}</dd></div>
        <div><dt>Furthest point</dt><dd>${esc(furthestText(c.furthest))}</dd></div>
        <div><dt>Versions switched</dt><dd>${switchedText}</dd></div>
        <div><dt>Feedback language</dt><dd>${esc(c.feedbackLang || "unknown")}</dd></div>
        <div><dt>Page language</dt><dd>${esc(c.pageLang || "unknown")}</dd></div>
        <div><dt>Theme</dt><dd>${esc(c.theme || "unknown")}</dd></div>
        <div><dt>Reduced motion</dt><dd>${c.reducedMotion ? "yes" : "no"}</dd></div>
      </dl>
      </div></div>
    </details>
    <footer class="fr-card-foot">
      <button type="button" class="fr-button fr-quiet" data-delete="${esc(note.sessionId)}" data-label="${esc(name)}">Delete session</button>
    </footer>
  </div>
  </div>
  </div>
</article>`
}

function renderSilent(silent: SilentSession[]): string {
  if (silent.length === 0) return ""
  const rows = silent
    .map((s) => {
      const label = s.testerName || "Unnamed"
      return `<li class="fr-silent-row" data-session="${esc(s.sessionId)}">
    <span class="fr-silent-main"><span>${esc(label)}</span> <span class="fr-meta">${esc(formatDate(s.startedAt))}</span></span>
    <span class="fr-meta">${esc(furthestText(s.furthest))}${s.device ? `, ${s.device}` : ""}</span>
    <button class="fr-button fr-quiet" data-delete="${esc(s.sessionId)}" data-label="${esc(label)}">Delete</button>
  </li>`
    })
    .join("")
  return `<section class="fr-silent" aria-labelledby="silent-h">
  <details class="ui-expand">
    <summary class="ui-expand__trigger" id="silent-h">${silent.length} ${silent.length === 1 ? "session" : "sessions"} without a note</summary>
    <div class="ui-expand__panel"><div class="ui-expand__content">
    <ul class="fr-silent-list">${rows}</ul>
    </div></div>
  </details>
</section>`
}

const SCRIPT = `
const dialog = document.getElementById("confirm")
const text = document.getElementById("confirm-text")
let target = null
document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-delete]") : null
  if (!button) return
  target = button
  text.textContent = "This removes every stored event of " + button.dataset.label + "'s session. It cannot be undone."
  dialog.showModal()
})
dialog.addEventListener("close", async () => {
  if (dialog.returnValue !== "delete" || !target) return
  const id = target.dataset.delete
  target.disabled = true
  const response = await fetch("/api/feedback/" + encodeURIComponent(id), { method: "DELETE" })
  if (response.ok) { history.replaceState(null, "", location.pathname + location.search); location.reload() }
  else { target.disabled = false; target.textContent = "Failed, try again" }
})

function motionOn() {
  let stored = null
  try { stored = localStorage.getItem("strm-motion") } catch {}
  if (stored === "reduced" || stored === "full") document.documentElement.dataset.motion = stored
  if (stored === "reduced") return false
  if (stored === "full") return true
  try { return !matchMedia("(prefers-reduced-motion: reduce)").matches } catch { return true }
}
const scroll = (el, block) => el.scrollIntoView({ block, behavior: motionOn() ? "smooth" : "auto" })
motionOn()

const notes = document.getElementById("notes")
if (notes) {
  const cards = [...notes.querySelectorAll(".fr-card")]
  const pager = document.getElementById("pager")
  const pos = document.getElementById("pos")
  const segs = [...document.querySelectorAll(".fr-seg")]
  let mode = "list"
  let current = 0
  let open = -1
  let contextOpen = false
  let motionFrame = 0
  let motionGeneration = 0
  let detachInput = () => {}
  let probeNode = null
  const saved = () => { try { return localStorage.getItem("fr-mode") } catch { return null } }
  const keep = (value) => { try { localStorage.setItem("fr-mode", value) } catch {} }
  const fromHash = () => cards.findIndex((card) => "#" + card.id === location.hash)

  function paint() {
    notes.dataset.mode = mode
    cards.forEach((card, index) => {
      const row = card.querySelector(".fr-row")
      const panel = card.querySelector(":scope > .ui-expand__panel")
      const expanded = mode === "one" ? index === current : index === open
      row.setAttribute("aria-expanded", String(expanded))
      if (expanded) panel.removeAttribute("inert")
      else panel.setAttribute("inert", "")
      card.classList.toggle("is-open", expanded)
      card.classList.toggle("is-current", mode === "one" && index === current)
    })
    segs.forEach((seg) => seg.setAttribute("aria-pressed", String(seg.dataset.mode === mode)))
    if (pager) {
      pager.classList.toggle("is-on", mode === "one")
      pager.querySelector('[data-step="-1"]').disabled = current === 0
      pager.querySelector('[data-step="1"]').disabled = current === cards.length - 1
      pos.textContent = (current + 1) + " / " + cards.length
    }
  }
  function mark(index) {
    const card = index >= 0 ? cards[index] : null
    const id = card ? card.id : ""
    // The hash is the address of the note. Taking the id off while it is written
    // keeps the browser from scrolling to that anchor.
    if (card) card.removeAttribute("id")
    history.replaceState(null, "", location.pathname + location.search + (id ? "#" + id : ""))
    if (card && id) card.id = id
  }
  function noteContext(card) {
    return card.querySelector("details.fr-context")
  }
  function applyContext() {
    for (const card of cards) {
      const details = noteContext(card)
      if (!details) continue
      if (!card.classList.contains("is-current")) details.classList.add("is-kept")
      if (details.open !== contextOpen) details.open = contextOpen
    }
  }
  function stopMotion() {
    motionGeneration += 1
    detachInput()
    detachInput = () => {}
    if (motionFrame) cancelAnimationFrame(motionFrame)
    motionFrame = 0
    if (probeNode) {
      for (const anim of probeNode.getAnimations()) anim.cancel()
      probeNode.remove()
      probeNode = null
    }
  }
  function clearHeight(event) {
    if (event.target !== notes || event.propertyName !== "height") return
    notes.style.height = ""
    notes.removeEventListener("transitionend", clearHeight)
  }
  function glide(to) {
    const from = notes.getBoundingClientRect().height
    notes.removeEventListener("transitionend", clearHeight)
    notes.style.height = to + "px"
    if (Math.abs(to - from) < 1) {
      notes.style.height = ""
      return
    }
    notes.addEventListener("transitionend", clearHeight)
  }
  function motionMs() {
    const time = getComputedStyle(document.documentElement).getPropertyValue("--motion-move").trim()
    const amount = parseFloat(time)
    if (!amount) return 0
    return time.endsWith("ms") ? amount : amount * 1000
  }
  function dropSpacer() {
    const spacer = document.getElementById("fr-scroll-hold")
    if (spacer) spacer.remove()
  }
  function ensureSpacer() {
    let spacer = document.getElementById("fr-scroll-hold")
    if (!spacer) {
      spacer = document.createElement("div")
      spacer.id = "fr-scroll-hold"
      spacer.setAttribute("aria-hidden", "true")
      ;(pager || notes).after(spacer)
    }
    spacer.style.transition = "none"
    return spacer
  }
  function setSpacer(spacer, gap, keep) {
    if (!spacer || !spacer.isConnected) return
    const height = Math.max(0, gap) + Math.max(0, keep)
    if (height < 0.5) {
      spacer.remove()
      return
    }
    spacer.style.height = height + "px"
  }
  function pinScroll(top) {
    window.scrollTo({ top: Math.max(0, top), behavior: "instant" })
  }
  // Where the page may sit once the notes are at the new height and the spacer is gone.
  function scrollTarget(locked, to) {
    const rect = notes.getBoundingClientRect()
    const startY = window.scrollY
    const spacer = document.getElementById("fr-scroll-hold")
    const spacerNow = spacer ? spacer.getBoundingClientRect().height : 0
    const finalHeight = document.documentElement.scrollHeight - locked + to - spacerNow
    const max = Math.max(0, finalHeight - window.innerHeight)
    const docTop = Math.max(0, rect.top + startY)
    if (rect.top >= -1) return { startY, target: Math.min(startY, max) }
    return { startY, target: Math.min(docTop, max) }
  }
  function settleNow() {
    notes.style.transition = "none"
    notes.style.height = ""
    dropSpacer()
    void notes.offsetHeight
    notes.style.transition = ""
    const rect = notes.getBoundingClientRect()
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    const docTop = Math.max(0, rect.top + window.scrollY)
    if (rect.top < -1) pinScroll(Math.min(docTop, max))
    else pinScroll(Math.min(window.scrollY, max))
  }
  // One eased scroll on --motion-move / --ease-out, the same interval as the height glide.
  // The spacer tracks the notes' height so it is gone when the glide ends. Wheel, touch or
  // a key cancels the scroll and leaves the reader where they are.
  function easeScroll(plan, to) {
    const generation = motionGeneration
    const duration = motionMs()
    const spacer = document.getElementById("fr-scroll-hold")
    const distance = Math.abs(plan.target - plan.startY)
    if (!(duration > 0) || (distance < 1 && !spacer)) return
    const easing = getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim() || "ease-out"
    const probe = document.createElement("div")
    probe.setAttribute("aria-hidden", "true")
    probe.style.cssText = "position:fixed;inline-size:0;block-size:0;overflow:hidden;opacity:0;pointer-events:none"
    document.body.append(probe)
    probeNode = probe
    let anim
    try {
      anim = probe.animate([{ transform: "translateY(0px)" }, { transform: "translateY(1px)" }], { duration, easing })
    } catch {
      anim = probe.animate([{ transform: "translateY(0px)" }, { transform: "translateY(1px)" }], { duration, easing: "ease-out" })
    }
    let cancelled = false
    let keep = 0
    const startedAt = performance.now()
    // The wheel's own smoothing arrives after the event. Each frame after a cancel
    // raises the spacer to the highest scrollY the reader has actually reached.
    const holdForReader = () => {
      const node = document.getElementById("fr-scroll-hold")
      const spacerNow = node ? node.getBoundingClientRect().height : 0
      const notesNow = notes.getBoundingClientRect().height
      const base = document.documentElement.scrollHeight - spacerNow - notesNow + to
      const needed = Math.max(0, Math.ceil(window.scrollY + window.innerHeight - base))
      if (needed > keep) keep = needed
    }
    const placeHold = (gap) => {
      const extra = cancelled ? keep : 0
      const height = Math.max(0, gap) + extra
      let node = document.getElementById("fr-scroll-hold")
      if (height < 0.5) {
        if (node) node.remove()
        return
      }
      if (!node) node = ensureSpacer()
      node.style.height = height + "px"
    }
    const onCancel = () => {
      if (cancelled || generation !== motionGeneration) return
      cancelled = true
      anim.cancel()
      holdForReader()
    }
    const passive = { capture: true, passive: true }
    const keys = { capture: true }
    window.addEventListener("wheel", onCancel, passive)
    window.addEventListener("touchmove", onCancel, passive)
    window.addEventListener("keydown", onCancel, keys)
    detachInput = () => {
      window.removeEventListener("wheel", onCancel, passive)
      window.removeEventListener("touchmove", onCancel, passive)
      window.removeEventListener("keydown", onCancel, keys)
    }
    let stillFrames = 0
    let lastHeld = -1
    const frame = () => {
      if (generation !== motionGeneration) return
      if (cancelled) holdForReader()
      const timing = anim.effect ? anim.effect.getComputedTiming() : null
      const progress = timing && typeof timing.progress === "number" ? timing.progress : 0
      const glideDone = cancelled || anim.playState === "finished" || progress >= 1
      if (!cancelled && distance >= 1) pinScroll(plan.startY + (plan.target - plan.startY) * progress)
      const visual = notes.getBoundingClientRect().height
      if (glideDone && Math.abs(visual - to) < 1) {
        notes.style.height = ""
        notes.removeEventListener("transitionend", clearHeight)
      }
      if (cancelled) holdForReader()
      const gap = notes.style.height ? Math.max(0, notes.getBoundingClientRect().height - to) : 0
      if (cancelled || spacer) placeHold(gap)
      if (glideDone && !notes.style.height) {
        if (!cancelled && distance >= 1) {
          const rect = notes.getBoundingClientRect()
          const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
          const docTop = Math.max(0, rect.top + window.scrollY)
          if (rect.top < -1) pinScroll(Math.min(docTop, max))
          else if (window.scrollY > max) pinScroll(max)
        }
        if (cancelled) {
          holdForReader()
          placeHold(0)
          const y = window.scrollY
          if (y > lastHeld + 0.5) {
            lastHeld = y
            stillFrames = 0
          } else stillFrames += 1
          // The browser's wheel smoothing can still be moving after the glide.
          if (stillFrames < 4 && performance.now() - startedAt < duration + 700) {
            motionFrame = requestAnimationFrame(frame)
            return
          }
        }
        if (cancelled || spacer) placeHold(0)
        if (probeNode === probe) {
          probe.remove()
          probeNode = null
        }
        detachInput()
        detachInput = () => {}
        motionFrame = 0
        return
      }
      motionFrame = requestAnimationFrame(frame)
    }
    motionFrame = requestAnimationFrame(frame)
  }
  function setMode(next) {
    if (next === mode) return
    const toList = next === "list"
    if (toList) notes.classList.add("is-snap")
    for (const card of cards) card.classList.remove("is-leaving")
    mode = next
    keep(mode)
    if (toList) notes.style.height = ""
    if (mode === "one") { current = open >= 0 ? open : Math.max(current, 0); mark(current) }
    else { open = current; mark(open) }
    paint()
    if (toList) { void notes.offsetHeight; notes.classList.remove("is-snap") }
  }
  function go(step) {
    const next = Math.min(cards.length - 1, Math.max(0, current + step))
    if (next === current) return
    const prev = cards[current]
    const from = notes.getBoundingClientRect().height
    stopMotion()
    notes.style.transition = "none"
    notes.style.height = from + "px"
    void notes.offsetHeight
    notes.style.transition = ""
    for (const card of cards) card.classList.remove("is-leaving")
    if (prev) prev.classList.add("is-leaving")
    notes.dataset.dir = step < 0 ? "-1" : "1"
    current = next
    mark(current)
    paint()
    const arrived = cards[current]
    let to = from
    if (prev) {
      const leaving = noteContext(prev)
      if (leaving) contextOpen = leaving.open
    }
    if (arrived) {
      const details = noteContext(arrived)
      if (details) {
        details.classList.add("is-kept")
        if (details.open !== contextOpen) details.open = contextOpen
      }
      arrived.style.alignSelf = "start"
      arrived.style.height = "max-content"
      to = arrived.getBoundingClientRect().height
      arrived.style.height = ""
      arrived.style.alignSelf = ""
    }
    const plan = scrollTarget(from, to)
    if (!(motionMs() > 0 && motionOn())) {
      settleNow()
      return
    }
    if (from > to + 1) {
      const spacer = ensureSpacer()
      spacer.style.height = (from - to) + "px"
    }
    if (to > 1) glide(to)
    else notes.style.height = ""
    easeScroll(plan, to)
  }

  const start = fromHash()
  mode = saved() === "one" ? "one" : "list"
  if (start >= 0) { current = start; open = start }
  paint()
  if (start >= 0 && mode === "list") scroll(cards[start], "center")

  notes.addEventListener("click", (event) => {
    const summary = event.target instanceof Element ? event.target.closest("summary") : null
    const details = summary ? summary.closest("details.fr-context") : null
    if (details) details.classList.remove("is-kept")
    const row = event.target instanceof Element ? event.target.closest(".fr-row") : null
    if (!row || mode !== "list") return
    const index = cards.indexOf(row.closest(".fr-card"))
    open = open === index ? -1 : index
    mark(open)
    paint()
  })
  notes.addEventListener("toggle", (event) => {
    const details = event.target
    if (!(details instanceof HTMLDetailsElement) || !details.classList.contains("fr-context")) return
    if (details.open === contextOpen) return
    contextOpen = details.open
    applyContext()
  }, true)
  segs.forEach((seg) => seg.addEventListener("click", () => setMode(seg.dataset.mode)))
  if (pager) pager.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-step]") : null
    if (button) go(Number(button.dataset.step))
  })
  document.addEventListener("keydown", (event) => {
    if (mode !== "one" || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (dialog.open) return
    const tag = event.target instanceof Element ? event.target.tagName : ""
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return
    if (event.key === "ArrowLeft") { go(-1); event.preventDefault() }
    if (event.key === "ArrowRight") { go(1); event.preventDefault() }
  })
  let x = 0, y = 0
  notes.addEventListener("touchstart", (event) => { x = event.changedTouches[0].clientX; y = event.changedTouches[0].clientY }, { passive: true })
  notes.addEventListener("touchend", (event) => {
    if (mode !== "one") return
    const dx = event.changedTouches[0].clientX - x
    const dy = event.changedTouches[0].clientY - y
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1)
  }, { passive: true })
  window.addEventListener("hashchange", () => {
    const index = fromHash()
    if (index < 0) return
    current = index
    open = index
    paint()
  })
}
`

const STYLE = `
html{overflow-anchor:none}
.fr{max-inline-size:44rem;margin-inline:auto;padding:var(--space-loose) var(--space-base) var(--space-section)}
:where(.fr) :where(h1,h2,h3,p,dl,dd,ul){margin:0;padding:0}
:where(.fr) :where(ul){list-style:none}
.fr-head{display:flex;flex-wrap:wrap;gap:var(--space-base);align-items:end;justify-content:space-between;padding-block:var(--space-loose) var(--space-block)}
.fr-eyebrow,.fr-meta,.fr-count,.fr-of,.fr-facts,.fr-stat dt,.fr-score dt,.fr-ctx dt,.fr-bar{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking)}
.fr-eyebrow,.fr-stat dt,.fr-score dt,.fr-ctx dt{color:var(--ink-mute)}
.fr-meta,.fr-of,.fr-count,.fr-empty{color:var(--ink-mute)}
.fr-title{font-size:var(--type-title-size);line-height:var(--type-title-leading);letter-spacing:var(--type-title-tracking);font-variation-settings:"MONO" var(--type-title-voice),"wght" var(--type-title-weight)}
.fr-h2{font-size:var(--type-lead-size);line-height:var(--type-lead-leading);font-variation-settings:"MONO" var(--voice-sans),"wght" 600;margin-block-end:var(--space-snug)}
.fr-h3{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);font-variation-settings:"MONO" var(--voice-mono),"wght" 500;color:var(--ink-mute);margin-block:var(--space-loose) var(--space-tight)}
.fr-summary,.fr-filters,.fr-silent{margin-block-end:var(--space-section)}
.fr-stats{display:flex;flex-wrap:wrap;gap:var(--space-base) var(--space-loose)}
.fr-stat dd{font-size:var(--type-lead-size);line-height:1.2;font-variation-settings:"MONO" var(--voice-sans),"wght" 700}
.fr-bars{display:grid;gap:var(--space-tight)}
.fr-bar{display:grid;grid-template-columns:8.5rem 1fr 2rem;gap:var(--space-snug);align-items:center}
.fr-bar-track{block-size:var(--space-snug);background:var(--line);border-radius:var(--radius-pill);overflow:hidden}
.fr-bar-fill{display:block;block-size:100%;background:var(--accent);border-radius:var(--radius-pill)}
.fr-bar-num{text-align:end}
.fr-filters{display:flex;flex-wrap:wrap;gap:var(--space-tight)}
.fr-chip{display:inline-flex;gap:var(--space-tight);align-items:center;min-block-size:2.75rem;padding-inline:var(--space-base);border:1px solid var(--line);border-radius:var(--radius-pill);color:var(--ink);text-decoration:none;background:var(--paper)}
.fr-chip[aria-current]{background:var(--accent-fill);color:var(--on-accent);border-color:var(--accent-fill)}
.fr-chip[aria-current] .fr-count{color:inherit}
.fr-notes-head{display:flex;flex-wrap:wrap;gap:var(--space-snug);align-items:center;justify-content:space-between;margin-block-end:var(--space-snug)}
.fr-notes-head .fr-h2{margin-block-end:0}
.fr-mode{display:inline-flex;border:1px solid var(--line);border-radius:var(--radius-pill);padding:var(--space-hair)}
.fr-seg{font:inherit;font-variation-settings:inherit;min-block-size:2.75rem;padding-inline:var(--space-base);border:0;border-radius:var(--radius-pill);background:transparent;color:var(--ink-mute);cursor:pointer}
.fr-seg[aria-pressed="true"]{background:var(--accent-fill);color:var(--on-accent)}
.fr-card{background:var(--paper-raised);border-radius:var(--radius-panel);margin-block-end:var(--space-snug);overflow:hidden}
.fr-card.is-open{box-shadow:var(--shadow-raised)}
.fr-row{font:inherit;font-variation-settings:inherit;text-align:start;inline-size:100%;display:grid;grid-template-columns:auto 1fr;gap:var(--space-tight);padding:var(--space-base) var(--space-loose);border:0;background:transparent;color:var(--ink);cursor:pointer;min-block-size:2.75rem}
.fr-row::before{grid-row:1 / span 3;align-self:center}
.fr-row>*{grid-column:2}
.fr-row:hover{background:var(--paper)}
.fr-row[aria-expanded="true"]{cursor:default;background:transparent}
.fr-row-top{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-base);justify-content:space-between;align-items:baseline}
.fr-name{font-variation-settings:"MONO" var(--voice-sans),"wght" 650;overflow-wrap:anywhere}
.fr-row-meta{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-snug);align-items:center;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-mini{display:inline-flex;gap:var(--space-hair)}
.fr-mini b{min-inline-size:1.5rem;padding-inline:var(--space-tight);text-align:center;font-variation-settings:"MONO" var(--voice-mono),"wght" 650;color:var(--ink);background:var(--paper);border-radius:var(--radius-mark)}
.fr-tag{white-space:nowrap}
.fr-snippet{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--ink)}
.fr-snippet.fr-empty{color:var(--ink-mute)}
.fr-row[aria-expanded="true"] .fr-snippet{display:none}
.fr-body{display:grid;gap:var(--space-base);padding:0 var(--space-loose) var(--space-loose)}
.fr-name-big{font-size:var(--type-lead-size);line-height:1.25;font-variation-settings:"MONO" var(--voice-sans),"wght" 650;overflow-wrap:anywhere}
.fr-card-head{display:none}
.fr-notes[data-mode="one"] .fr-row{display:none}
.fr-notes[data-mode="one"]{--fr-dir:1;display:grid;position:relative;overflow:hidden;overflow-anchor:none;margin-block-end:var(--space-snug);transition:height var(--motion-move) var(--ease-out)}
.fr-notes[data-mode="one"][data-dir="-1"]{--fr-dir:-1}
/* One step is a fade plus the overlay's 8px travel. The card that leaves shares the cell and is taken out of flow. The container's height runs from the old card to the new one on --motion-move, so the pager glides. A margin keeps the card off the sticky pager. */
.fr-notes[data-mode="one"]>.fr-card{grid-area:1/1;margin:0;box-shadow:var(--shadow-raised);transition-behavior:allow-discrete;transition-property:opacity,translate,display;transition-duration:var(--overlay-exit);transition-timing-function:var(--ease-out)}
.fr-notes[data-mode="one"]>.fr-card:not(.is-current){position:absolute;inset-inline:0;inset-block-start:0;inline-size:100%;z-index:0;pointer-events:none;display:none;opacity:0;translate:0 calc(var(--overlay-from-travel) * var(--fr-dir) * -1)}
.fr-notes[data-mode="one"]>.fr-card.is-current{position:relative;z-index:1;align-self:start;opacity:1;translate:0 0;transition-duration:var(--overlay-enter)}
@starting-style{.fr-notes[data-mode="one"]>.fr-card.is-current{opacity:0;translate:0 calc(var(--overlay-from-travel) * var(--fr-dir))}}
.fr-notes[data-mode="one"]>.fr-card>.ui-expand__panel,.fr-notes[data-mode="one"]>.fr-card>.ui-expand__panel>.ui-expand__content{transition:none}
.fr-notes[data-mode="one"]>.fr-card:is(.is-current,.is-leaving)>.ui-expand__panel{grid-template-rows:1fr}
.fr-notes[data-mode="one"]>.fr-card:is(.is-current,.is-leaving)>.ui-expand__panel>.ui-expand__content{opacity:1}
.fr-notes.is-snap>.fr-card>.ui-expand__panel,.fr-notes.is-snap>.fr-card>.ui-expand__panel>.ui-expand__content{transition:none}
html:not(.js) .fr-card>.ui-expand__panel{grid-template-rows:1fr}
html:not(.js) .fr-card>.ui-expand__panel>.ui-expand__content{opacity:1}
.fr-notes[data-mode="one"] .fr-body{padding-block-start:var(--space-loose)}
.fr-notes[data-mode="one"] .fr-card-head{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base);align-items:baseline;justify-content:space-between}
/* The pressed segment is a colour, which is paint, so it does not fade. The pager is what appears and leaves. */
.fr-pager{position:sticky;inset-block-end:var(--space-base);display:flex;gap:var(--space-snug);align-items:center;justify-content:space-between;padding:var(--space-tight);background:var(--paper-raised);border-radius:var(--radius-pill);box-shadow:var(--shadow-raised);opacity:0;transition-behavior:allow-discrete;transition-property:opacity,display;transition-duration:var(--overlay-exit);transition-timing-function:var(--ease-out)}
.fr-pager:not(.is-on){display:none}
.fr-pager.is-on{opacity:1;transition-duration:var(--overlay-enter)}
@starting-style{.fr-pager.is-on{opacity:0}}
.fr-pager .fr-button{flex:0 0 auto;min-inline-size:6.5rem}
.fr-pager .fr-button:disabled{opacity:.4;cursor:default}
.fr-pos{font-variation-settings:"MONO" var(--voice-mono),"wght" 500}
.fr-signed{font-size:var(--type-body-size);color:var(--ink-mute);font-variation-settings:"MONO" var(--voice-sans),"wght" 400}
.fr-scores{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--space-base)}
.fr-score dd{display:grid;gap:var(--space-tight)}
.fr-marks{display:flex;gap:var(--space-hair)}
.fr-mark{flex:1;block-size:var(--space-tight);border-radius:var(--radius-mark);background:var(--line)}
.fr-mark.is-on{background:var(--accent)}
.fr-num{font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-facts{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-loose);color:var(--ink-mute)}
.fr-facts strong{color:var(--ink);font-variation-settings:"MONO" var(--voice-mono),"wght" 650}
.fr-comment{white-space:pre-wrap;overflow-wrap:anywhere;max-inline-size:62ch}
.fr-context summary,.fr-silent summary{cursor:pointer;min-block-size:2.75rem;display:flex;align-items:center;color:var(--ink-mute)}
/* A step keeps the context open or closed. is-kept shows that choice at full size, so the next note does not grow it again. */
.fr-notes[data-mode="one"] details.fr-context.is-kept[open]::details-content{transition:none;height:auto;opacity:1;content-visibility:visible}
.fr-notes[data-mode="one"] details.fr-context.is-kept:not([open])::details-content{transition:none;height:0;opacity:0}
.fr-ctx{display:grid;grid-template-columns:repeat(auto-fit,minmax(11rem,1fr));gap:var(--space-snug) var(--space-base);padding-block-start:var(--space-tight)}
.fr-card-foot{display:flex;justify-content:flex-end}
.fr-button{font:inherit;font-variation-settings:inherit;display:inline-flex;align-items:center;justify-content:center;min-block-size:2.75rem;padding-inline:var(--space-base);border:1px solid var(--ink);border-radius:var(--radius-pill);background:var(--paper);color:var(--ink);cursor:pointer;text-decoration:none}
.fr-quiet{border-color:var(--line);color:var(--ink-mute)}
.fr-danger{background:var(--accent-fill);border-color:var(--accent-fill);color:var(--on-accent)}
.fr-silent{color:var(--ink-mute)}
.fr-silent-list{display:grid;gap:var(--space-tight);padding-block-start:var(--space-tight)}
.fr-silent-row{display:grid;grid-template-columns:1fr auto;gap:var(--space-tight) var(--space-base);align-items:center;padding-block:var(--space-tight);border-block-end:1px solid var(--line)}
.fr-silent-row .fr-meta:nth-child(2){grid-column:1}
.fr-silent-row .fr-button{grid-row:1 / span 2;grid-column:2}
.fr-dialog{border:0;border-radius:var(--radius-panel);background:var(--paper-raised);color:var(--ink);padding:var(--space-loose);max-inline-size:min(26rem,calc(100vw - 2 * var(--space-base)));box-shadow:var(--shadow-raised)}
.fr-dialog::backdrop{background:var(--veil)}
.fr-actions{display:flex;flex-wrap:wrap;gap:var(--space-snug);justify-content:flex-end;margin-block-start:var(--space-loose)}
@media (max-width:30rem){.fr-scores{gap:var(--space-snug)}.fr-bar{grid-template-columns:7rem 1fr 1.5rem}.fr-row{padding:var(--space-base)}.fr-body{padding:0 var(--space-base) var(--space-base)}.fr-notes[data-mode="one"] .fr-body{padding-block-start:var(--space-base)}}
`
