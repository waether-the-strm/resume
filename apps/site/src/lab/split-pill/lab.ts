// The lab around the pill that splits: a panel with every setting as a slider, a scrubber to
// hold any moment of the motion, and the whole set as JSON to copy out and paste back in.
// Lab only. Nothing here ships with the pill; the pill is scripts/split-pill/split-pill.ts and
// its modules, the same ones the cover uses.

import { createPrefs } from "../../lib/prefs"
import {
  GROUPS,
  hintLengthOf,
  hintStagesOf,
  stagesOf,
  strainLength,
  strainStagesOf,
  withDefaults,
  type Knob,
  type Motion,
  type Stage,
  type StageMark,
} from "../../scripts/split-pill/knobs.ts"
import { COLUMN, DEFAULTS, type SplitParams } from "../../scripts/split-pill/params.ts"
import { splitPill, type SplitPill, type SplitState } from "../../scripts/split-pill/split-pill.ts"

const STORE_KEY = "strm-lab-split-pill"
const SPEEDS = [1, 0.5, 0.25, 0.1]
/** Replay this long after the last change of a slider, in milliseconds. */
const REPLAY_AFTER_MS = 350
/** In a loop: how long the pair stands before it merges, and the pill before it splits. */
const LOOP_SPLIT_MS = 1100
const LOOP_WHOLE_MS = 600

interface Stored {
  /** The row's settings. */
  row: SplitParams
  /** The column's settings. */
  columnParams: SplitParams
  labels: { whole: string; left: string; right: string }
  speed: number
  loop: boolean
  replay: boolean
  /** The pair in a column, as on a phone: the vertical split. */
  column: boolean
}

/** An old stored set kept one record; a new one keeps a record per layout. */
interface StoredIn {
  params?: unknown
  row?: unknown
  columnParams?: unknown
  labels?: Partial<Stored["labels"]>
  speed?: number
  loop?: boolean
  replay?: boolean
  column?: boolean
}

const isPair = (given: unknown): given is { row?: unknown; column?: unknown } =>
  typeof given === "object" &&
  given !== null &&
  ("row" in given || "column" in given) &&
  typeof (given as { squeeze?: unknown }).squeeze !== "number"

type Child = Node | string

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}

/** A toggle: native radios in one group, the chosen part filled. Two options, or three. */
interface Segmented {
  element: HTMLElement
  /** Shows the chosen option, by its place, without firing a change. */
  set(index: number): void
}

let segmentedCount = 0

function segmented(
  name: string,
  options: readonly string[],
  index: number,
  change: (index: number) => void
): Segmented {
  const group = el("div", { className: "lab__seg" })
  group.setAttribute("role", "radiogroup")
  group.setAttribute("aria-label", name)
  const field = `lab-seg-${segmentedCount++}`
  const inputs = options.map((option, i) => {
    const input = el("input", { type: "radio", name: field, value: String(i) })
    input.checked = i === index
    input.addEventListener("change", () => {
      if (input.checked) change(i)
    })
    group.append(el("label", { className: "lab__seg-option" }, input, el("span", {}, option)))
    return input
  })
  return {
    element: group,
    set(chosen) {
      inputs.forEach((input, i) => (input.checked = i === chosen))
    },
  }
}

function load(labels: Stored["labels"]): Stored {
  const fresh: Stored = {
    row: { ...DEFAULTS },
    columnParams: { ...COLUMN },
    labels,
    speed: 1,
    loop: false,
    replay: true,
    column: false,
  }
  try {
    const stored = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null") as StoredIn | null
    if (!stored) return fresh
    // An old stored single record is the row; the column starts from its shipped defaults.
    const row = stored.row ?? stored.params
    const columnParams = stored.columnParams
    return {
      row: withDefaults(row, DEFAULTS),
      columnParams: columnParams === undefined ? { ...COLUMN } : withDefaults(columnParams, COLUMN),
      labels: { ...labels, ...stored.labels },
      speed: SPEEDS.includes(stored.speed ?? 1) ? (stored.speed ?? 1) : 1,
      loop: stored.loop === true,
      replay: stored.replay !== false,
      column: stored.column === true,
    }
  } catch {
    return fresh
  }
}

function save(stored: Stored): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(stored))
  } catch {
    // No storage: the settings last until the page is closed.
  }
}

const ms = (seconds: number): string => `${Math.round(seconds * 1000)}`

function lab(): void {
  const root = document.querySelector<HTMLElement>("[data-split]")
  const host = document.querySelector<HTMLElement>("[data-lab-panel]")
  const bar = document.querySelector<HTMLElement>("[data-lab-bar]")
  const animations = document.querySelector<HTMLElement>("[data-lab-anim]")
  const labRoot = document.querySelector<HTMLElement>(".lab")
  const whole = root?.querySelector<HTMLElement>(".ui-split__whole")
  const [left, right] = root?.querySelectorAll<HTMLElement>(".ui-split__parts .ui-pill") ?? []
  if (!root || !host || !bar || !animations || !labRoot || !whole || !left || !right) return
  // Narrowed here, and named again for the functions below, which TypeScript does not narrow for.
  const panelHost: HTMLElement = host
  const barHost: HTMLElement = bar
  const page: HTMLElement = labRoot

  const prefs = createPrefs()
  const text = (element: HTMLElement): string => element.textContent?.trim() ?? ""
  // The pill's words are in a box of their own (the hint moves them); the box is what is edited.
  const wholeWords = whole.querySelector<HTMLElement>(".ui-split__label") ?? whole
  const stored = load({ whole: text(wholeWords), left: text(left), right: text(right) })
  wholeWords.textContent = stored.labels.whole
  left.textContent = stored.labels.left
  right.textContent = stored.labels.right
  // `?column` opens the lab with the pair in a column, and `?set=columnHang:1,pull:80` with
  // those settings over the stored ones: for the film tool, and to send someone one setting.
  const query = new URLSearchParams(location.search)
  if (query.has("column")) stored.column = true
  root.classList.toggle("is-column", stored.column)
  const narrowAtLoad = matchMedia("(max-width: 760px)")
  /** The layout in effect: the Column toggle, or a screen narrow enough to force it. */
  const inColumn = (): boolean => root.classList.contains("is-column") || narrowAtLoad.matches
  /** The record the layout in effect plays, and the panel edits. */
  const playing = (): SplitParams => (inColumn() ? stored.columnParams : stored.row)
  const setPlaying = (next: SplitParams): void => {
    if (inColumn()) stored.columnParams = next
    else stored.row = next
  }
  const set = query.get("set")
  if (set) {
    const pairs = set.split(",").map((pair) => pair.split(":"))
    const given = Object.fromEntries(pairs.map(([key, value]) => [key, Number(value)]))
    const base = inColumn() ? COLUMN : DEFAULTS
    setPlaying(withDefaults({ ...playing(), ...given }, base))
  }

  // The motion chosen, and show mode, are kept in the address and not in storage: a link opens
  // them. `?strain=<ms>` is the strain's, and `?hint=<ms>` the hint's: they open on their motion.
  const strained = query.get("strain")
  const strainAsked = strained !== null && Number.isFinite(Number(strained))
  const hinted = query.get("hint")
  const hintAsked = hinted !== null && Number.isFinite(Number(hinted))
  const named = query.get("motion")
  let motion: Motion =
    named === "hint" || hintAsked ? "hint" : named === "strain" || strainAsked ? "strain" : "split"
  let showing = false
  /** The strain's line while it is frozen at a moment, in milliseconds since the press. */
  let lineAt: number | undefined
  /** The hint's line while it is frozen at a moment, in milliseconds from the last input. */
  let roundAt: number | undefined
  // `?off=split,strain,hint`: which animations the pill on the stage does not answer with: a press
  // that tears it, a held press that strains it, and its hint when nobody is there.
  const offNamed = (query.get("off") ?? "").split(",")
  const off = {
    split: offNamed.includes("split"),
    strain: offNamed.includes("strain"),
    hint: offNamed.includes("hint"),
  }

  let ready = false
  let held = false
  let replayTimer = 0
  let loopTimer = 0
  let seen: SplitState = "whole"

  const pill = splitPill(root, {
    params: stored.row,
    column: stored.columnParams,
    motion: () => prefs.motionAllowed(),
    sound: () => prefs.sound(),
    rate: () => stored.speed,
    splits: () => !off.split,
    strains: () => !off.strain,
    hints: () => !off.hint,
    onChange: () => {
      if (ready) sync()
    },
  })
  if (!pill) return
  const the: SplitPill = pill

  // --- transport -------------------------------------------------------------------------
  // The split's play controls.
  const toggle = el("button", { type: "button", className: "lab__act is-main" }, "Split")
  const replay = el("button", { type: "button", className: "lab__act" }, "Replay")
  // The strain's: Hold keeps the strain going without a mouse, so a slider can be moved while it
  // strains; Tear lets go on the pill, and the split plays on from there.
  const strainToggle = segmented("Hold the strain", ["Off", "Hold"], 0, (index) => {
    held = false
    lineAt = undefined
    window.clearTimeout(loopTimer)
    window.clearTimeout(replayTimer)
    strainToggle.set(the.hold(index === 1) ? 1 : 0)
  })
  // The hint's: Play runs one round now, without waiting for the visitor to be idle.
  const hintPlay = el("button", { type: "button", className: "lab__act is-main" }, "Play")
  hintPlay.title = "Run one round now, without waiting for idleness"
  hintPlay.addEventListener("click", () => {
    roundAt = undefined
    window.clearTimeout(loopTimer)
    window.clearTimeout(replayTimer)
    the.reset()
    the.hintPlay()
  })
  const tear = el("button", { type: "button", className: "lab__act is-main" }, "Tear")
  tear.title = "Let go on the pill: the split plays on from here"
  const hold = el("button", { type: "button", className: "lab__act" }, "Hold at snap")
  const back = el(
    "button",
    { type: "button", className: "lab__act", title: "One frame back" },
    "-1"
  )
  const forth = el("button", { type: "button", className: "lab__act", title: "One frame on" }, "+1")
  const scrub = el("input", { type: "range", className: "lab__scrub", min: "0", step: "1" })
  // The stages of the motion, drawn over the scrubber on its own scale (see drawStages).
  const stageBar = el("div", { className: "lab__stages" })
  stageBar.setAttribute("role", "group")
  stageBar.setAttribute("aria-label", "Stages of the motion")
  // The merge and the letting go are not on a clock: a segment beside it.
  const offSlot = el("div", { className: "lab__stages is-merge" })
  const scrubber = el("div", { className: "lab__scrubber" }, stageBar, offSlot, scrub)
  const readout = el("output", { className: "lab__readout" })
  const aside = el(
    "p",
    { className: "lab__note is-strain-only" },
    "The wind-up and the shape of the gum are set in Split."
  )
  const line = el("div", { className: "lab__line" }, scrubber, readout, aside)

  const speed = el("select", { className: "lab__select" })
  speed.setAttribute("aria-label", "Speed")
  for (const value of SPEEDS) speed.append(el("option", { value: String(value) }, `${value}×`))
  speed.value = String(stored.speed)

  const check = (label: string, checked: boolean, change: (on: boolean) => void): HTMLElement => {
    const input = el("input", { type: "checkbox", checked })
    input.addEventListener("change", () => change(input.checked))
    return el("label", { className: "lab__check" }, input, label)
  }

  function play(): void {
    held = false
    window.clearTimeout(loopTimer)
    the.reset()
    the.split()
  }

  toggle.addEventListener("click", () => {
    window.clearTimeout(loopTimer)
    if (held) return play()
    const state = the.state()
    if (state === "whole" || state === "merging") the.split()
    else the.merge()
  })
  replay.addEventListener("click", play)
  tear.addEventListener("click", () => {
    lineAt = undefined
    the.split()
  })
  hold.addEventListener("click", () => {
    const timeline = the.timeline()
    if (!timeline) return
    held = true
    the.seek((timeline.snap - 1) * timeline.dt)
  })

  const lengthOf = (): number => {
    const timeline = the.timeline()
    return timeline ? strainLength(timeline, playing()) : 0
  }
  /** Shows the strain frozen at a moment of its line: the press held that long past the wait. */
  function seekStrain(at: number): void {
    lineAt = Math.min(lengthOf(), Math.max(0, at))
    the.strain(Math.max(0, lineAt - playing().strainDelay))
  }
  /** Holds the hint's round at a moment of its line. */
  function seekHint(at: number): void {
    const timeline = the.timeline()
    if (!timeline) return
    roundAt = Math.min(hintLengthOf(timeline, playing(), the.hintSaysHold()), Math.max(0, at))
    if (the.state() !== "whole") the.reset()
    the.hintSeek(roundAt)
  }
  const stepBy = (frames: number): void => {
    const timeline = the.timeline()
    if (!timeline) return
    if (motion === "hint") return seekHint(Number(scrub.value) + frames * timeline.dt * 1000)
    if (motion === "strain") return seekStrain(Number(scrub.value) + frames * timeline.dt * 1000)
    held = true
    the.seek(the.time() + frames * timeline.dt)
  }
  back.addEventListener("click", () => stepBy(-1))
  forth.addEventListener("click", () => stepBy(1))
  scrub.addEventListener("input", () => {
    window.clearTimeout(loopTimer)
    if (motion === "hint") return seekHint(Number(scrub.value))
    if (motion === "strain") return seekStrain(Number(scrub.value))
    held = true
    the.seek(Number(scrub.value) / 1000)
  })
  speed.addEventListener("change", () => {
    stored.speed = Number(speed.value)
    save(stored)
  })

  // --- settings --------------------------------------------------------------------------
  const sliders = new Map<keyof SplitParams, { input: HTMLInputElement; value: HTMLElement }>()
  const toggles = new Map<keyof SplitParams, Segmented>()
  /** Each setting's row and each group's element, for showing only what applies. */
  const rowOf = new Map<Knob, HTMLElement>()
  const panels: {
    group: (typeof GROUPS)[number]
    element: HTMLDetailsElement
    count: HTMLElement
    open: boolean
  }[] = []
  /** The stage the panel is filtered to, or none. Not kept across reloads. */
  let filter: Stage | undefined
  const json = el("textarea", { className: "lab__json", spellcheck: false, rows: 8 })
  json.setAttribute("aria-label", "The settings as JSON")

  const show = (knob: Knob, value: number): string =>
    `${Number(value.toFixed(3))}${knob.unit ? ` ${knob.unit}` : ""}`

  function paint(): void {
    for (const group of GROUPS) {
      for (const knob of group.knobs) {
        toggles.get(knob.key)?.set(playing()[knob.key])
        const slider = sliders.get(knob.key)
        if (!slider) continue
        slider.input.value = String(playing()[knob.key])
        slider.value.textContent = show(knob, playing()[knob.key])
      }
    }
    json.value = JSON.stringify({ row: stored.row, column: stored.columnParams }, null, 2)
    json.removeAttribute("aria-invalid")
    refresh()
  }

  // --- only what applies, and one stage at a time ----------------------------------------
  const narrow = narrowAtLoad

  const clear = el("button", { type: "button", className: "lab__act lab__filter", hidden: true })

  /**
   * Shows the settings that do something now, of the motion chosen and, when a stage is chosen,
   * of that stage only. Each group says how many it shows.
   */
  function refresh(): void {
    const column = inColumn()
    for (const panel of panels) {
      let shown = 0
      for (const knob of panel.group.knobs) {
        const applies = knob.shows?.({ params: playing(), column }) ?? true
        const visible = applies && (filter === undefined || knob.stage === filter)
        const row = rowOf.get(knob)
        if (row) row.hidden = !visible
        if (visible) shown++
      }
      panel.count.textContent = String(shown)
      panel.element.hidden = panel.group.motion !== motion || shown === 0
    }
    clear.hidden = filter === undefined
    clear.textContent = filter === undefined ? "" : `Settings of: ${filter} · Show all`
    paintStages()
  }

  /** Choose a stage to filter to, or none. The groups it needs are opened, and put back after. */
  function setFilter(next: Stage | undefined): void {
    if (filter === undefined && next !== undefined) {
      for (const panel of panels) panel.open = panel.element.open
    }
    if (next !== undefined) for (const panel of panels) panel.element.open = true
    if (next === undefined) for (const panel of panels) panel.element.open = panel.open
    filter = next
    refresh()
  }
  clear.addEventListener("click", () => setFilter(undefined))
  narrow.addEventListener("change", () => {
    paint()
    the.configure(stored.row, stored.columnParams)
  })

  // --- the stage bar -----------------------------------------------------------------------
  let drawn = ""
  const stageButtons: { stage: Stage; button: HTMLButtonElement }[] = []

  function paintStages(): void {
    stageBar.dataset.filtered = filter === undefined ? "false" : "true"
    offSlot.dataset.filtered = stageBar.dataset.filtered
    for (const { stage, button } of stageButtons) {
      button.setAttribute("aria-pressed", String(stage === filter))
    }
  }

  /**
   * The stages of the current motion over the scrubber, on its scale: the CSS puts a moment at the
   * centre of the thumb for that time (--from and --to are fractions of the whole). A span is a
   * segment, a moment a tick; the merge and the letting go are a segment of their own after the
   * clock. In show mode a stage names itself on hover and does not filter: there is no panel.
   */
  function drawStages(timeline: NonNullable<ReturnType<SplitPill["timeline"]>> | undefined): void {
    const holdMe = the.hintSaysHold()
    const marks: StageMark[] = !timeline
      ? []
      : motion === "split"
        ? stagesOf(timeline, playing())
        : motion === "hint"
          ? hintStagesOf(timeline, playing(), holdMe)
          : strainStagesOf(timeline, playing())
    const total = !timeline
      ? 0
      : motion === "split"
        ? Math.round(timeline.duration * 1000)
        : motion === "hint"
          ? hintLengthOf(timeline, playing(), holdMe)
          : strainLength(timeline, playing())
    const key = JSON.stringify([motion, showing, marks, total])
    stageBar.hidden = offSlot.hidden = marks.length === 0
    if (key === drawn) return
    drawn = key
    stageButtons.length = 0
    const make = (
      stage: Stage,
      label: string,
      aria: string,
      moment: boolean
    ): HTMLButtonElement => {
      const button = el(
        "button",
        { type: "button", className: `lab__stagebtn ${moment ? "is-moment" : "is-span"}` },
        el("span", { className: "lab__stage-tip" }, label)
      )
      button.setAttribute("aria-label", showing ? aria : `${aria}: show its settings`)
      button.addEventListener("click", () => {
        if (!showing) setFilter(filter === stage ? undefined : stage)
      })
      stageButtons.push({ stage, button })
      return button
    }
    const buttons = marks.map((mark) => {
      const moment = mark.to === mark.from
      const when = moment ? `${mark.from} ms` : `${mark.from}\u2013${mark.to} ms`
      const aria = moment
        ? `${mark.stage}, at ${mark.from} ms`
        : `${mark.stage}, ${mark.from} to ${mark.to} ms`
      const button = make(mark.stage, `${mark.stage} \u00b7 ${when}`, aria, moment)
      const from = mark.from / total
      button.style.setProperty("--from", String(from))
      button.style.setProperty("--to", String(mark.to / total))
      // Near an end the label opens inwards, so it stays inside the panel.
      button.dataset.align = from < 0.2 ? "start" : from > 0.75 ? "end" : "middle"
      return button
    })
    // The hint has nothing off the clock: its way back is a stage of its own.
    const last =
      motion === "hint"
        ? undefined
        : motion === "split"
          ? make(
              "Merge",
              "Merge \u00b7 the split played backwards",
              "Merge, the split played backwards",
              false
            )
          : make(
              "Letting go",
              "Letting go \u00b7 the gum eased back to the one pill",
              "Letting go, the gum easing back to the one pill",
              false
            )
    if (last) last.dataset.align = "end"
    stageBar.replaceChildren(...buttons)
    offSlot.replaceChildren(...(last ? [last] : []))
    paintStages()
  }

  /** The settings changed: the pill takes them, and the motion plays again or is redrawn. */
  function apply(moves: boolean): void {
    paint()
    save(stored)
    the.configure(stored.row, stored.columnParams)
    window.clearTimeout(replayTimer)
    // A round held at a moment stays at the same point of its line, and is drawn again.
    if (motion === "hint") {
      if (roundAt !== undefined) seekHint(roundAt)
      return
    }
    // A strain frozen on its line stays at the same point of the line, and is drawn again.
    if (motion === "strain") {
      if (lineAt !== undefined) seekStrain(lineAt)
      return
    }
    if (!moves || held || the.holding() || !stored.replay) return
    replayTimer = window.setTimeout(play, REPLAY_AFTER_MS)
  }

  /** The tooltip of a setting: which part of the motion to watch, and what a change does. */
  const tipOf = (knob: Knob, id: string): HTMLElement => {
    const tip = el(
      "span",
      { className: "lab__tip", id: `${id}-tip` },
      el(
        "span",
        { className: "lab__stage-name" },
        el("span", { className: "lab__when" }, "When"),
        knob.stage
      ),
      knob.hint
    )
    tip.setAttribute("role", "tooltip")
    return tip
  }

  /** A binary setting: a toggle in place of a slider. */
  function optionRow(knob: Knob, options: [string, string], moves: boolean): HTMLElement {
    const id = `lab-${knob.key}`
    const toggle = segmented(knob.label, options, playing()[knob.key], (index) => {
      playing()[knob.key] = index
      apply(moves)
    })
    toggles.set(knob.key, toggle)
    const tip = tipOf(knob, id)
    toggle.element.setAttribute("aria-describedby", tip.id)
    const row = el(
      "div",
      { className: "lab__knob is-toggle" },
      el("span", { className: "lab__name" }, knob.label),
      toggle.element,
      tip
    )
    rowOf.set(knob, row)
    return row
  }

  /** The group before this one in its motion: a gap opens where the part of the panel changes. */
  const lastPart: Partial<Record<Motion, string>> = {}
  const groups = GROUPS.map((group) => {
    const rows = group.knobs.map((knob) => {
      if (knob.options) return optionRow(knob, knob.options, group.moves)
      const input = el("input", {
        type: "range",
        min: String(knob.min),
        max: String(knob.max),
        step: String(knob.step),
      })
      const value = el("output", { className: "lab__value" })
      sliders.set(knob.key, { input, value })
      input.addEventListener("input", () => {
        playing()[knob.key] = Number(input.value)
        apply(group.moves)
      })
      // The sound's sliders answer with the sound.
      if (group.title === "Ploop") input.addEventListener("change", () => the.pop())
      if (knob.key === "mergeVolume") input.addEventListener("change", () => the.unpop())
      // The tooltip: which part of the motion to watch, and what a change does. It describes
      // the slider, so a screen reader reads it after the name and the value.
      const id = `lab-${knob.key}`
      input.id = id
      const tip = tipOf(knob, id)
      input.setAttribute("aria-describedby", tip.id)
      const row = el(
        "div",
        { className: "lab__knob" },
        el("label", { className: "lab__name", htmlFor: id }, knob.label),
        value,
        input,
        tip
      )
      rowOf.set(knob, row)
      return row
    })
    const count = el("span", { className: "lab__count" })
    const head = el("summary", {}, el("span", { className: "lab__group-name" }, group.title))
    if (group.title === "Ploop") {
      const hear = el("button", { type: "button", className: "lab__act" }, "Play")
      hear.addEventListener("click", (event) => {
        event.preventDefault()
        the.pop()
      })
      head.append(hear)
    }
    if (group.title === "Merge") {
      const hear = el("button", { type: "button", className: "lab__act" }, "Play")
      hear.addEventListener("click", (event) => {
        event.preventDefault()
        the.unpop()
      })
      head.append(hear)
    }
    head.append(count)
    const apart = lastPart[group.motion] !== undefined && lastPart[group.motion] !== group.part
    lastPart[group.motion] = group.part
    const element = el(
      "details",
      { className: `lab__group${apart ? " is-apart" : ""}` },
      head,
      ...rows
    )
    panels.push({ group, element, count, open: false })
    return element
  })

  const word = (label: string, key: keyof Stored["labels"], target: HTMLElement): HTMLElement => {
    const input = el("input", { type: "text", value: stored.labels[key] })
    input.addEventListener("input", () => {
      stored.labels[key] = input.value
      target.textContent = input.value
      apply(true)
    })
    return el(
      "label",
      { className: "lab__word" },
      el("span", { className: "lab__name" }, label),
      input
    )
  }

  const copy = el("button", { type: "button", className: "lab__act is-main" }, "Copy JSON")
  copy.addEventListener("click", (event) => {
    // The button is on the drawer's summary row: one press copies, and the drawer stays as it is.
    event.preventDefault()
    void navigator.clipboard.writeText(json.value).then(() => {
      copy.textContent = "Copied"
      window.setTimeout(() => (copy.textContent = "Copy JSON"), 1200)
    })
  })
  const defaults = el("button", { type: "button", className: "lab__act" }, "Reset")
  defaults.addEventListener("click", () => {
    stored.row = { ...DEFAULTS }
    stored.columnParams = { ...COLUMN }
    apply(true)
  })
  // Pasting a set, or editing one by hand, loads it. Both layouts, or one record for the
  // layout in effect.
  json.addEventListener("change", () => {
    try {
      const given: unknown = JSON.parse(json.value)
      if (isPair(given)) {
        if (given.row !== undefined) stored.row = withDefaults(given.row, DEFAULTS)
        if (given.column !== undefined) stored.columnParams = withDefaults(given.column, COLUMN)
      } else {
        setPlaying(withDefaults(given, inColumn() ? COLUMN : DEFAULTS))
      }
      apply(true)
    } catch {
      json.setAttribute("aria-invalid", "true")
    }
  })

  const systemDark = matchMedia("(prefers-color-scheme: dark)")
  const themeIndex = (): number =>
    prefs.theme() === "dark" || (prefs.theme() === null && systemDark.matches) ? 1 : 0
  const theme = segmented("Theme", ["Light", "Dark"], themeIndex(), (index) =>
    prefs.setTheme(index === 1 ? "dark" : "light")
  )
  // The theme can change another way: the footer, the system.
  prefs.subscribe(() => theme.set(themeIndex()))
  systemDark.addEventListener("change", () => theme.set(themeIndex()))

  // The pair in a column, as a phone has it. Below 760 px wide it is a column anyway.
  const axis = segmented("Layout", ["Row", "Column"], stored.column ? 1 : 0, (index) => {
    the.reset()
    stored.column = index === 1
    root.classList.toggle("is-column", stored.column)
    save(stored)
    paint()
    the.configure(stored.row, stored.columnParams)
  })

  // --- the two motions, and show mode -------------------------------------------------------
  /** Where the mode is kept: the address, not storage, so a link opens it. */
  function address(change: (parts: string[]) => string[]): void {
    const parts = location.search.slice(1).split("&").filter(Boolean)
    const next = change(parts)
    const search = next.length > 0 ? `?${next.join("&")}` : ""
    history.replaceState(history.state, "", `${location.pathname}${search}${location.hash}`)
  }
  const without = (parts: string[], ...keys: string[]): string[] =>
    parts.filter((part) => !keys.includes(part.split("=")[0] ?? ""))

  const MOTIONS: Motion[] = ["split", "strain", "hint"]
  const motionSwitch = segmented(
    "Motion",
    ["Split", "Strain", "Hint"],
    MOTIONS.indexOf(motion),
    (index) => chooseMotion(MOTIONS[index] ?? "split")
  )
  const showButton = el("button", { type: "button", className: "lab__act lab__show" }, "Show")
  showButton.title = "Hide the panel: the pill has the page, and a bar keeps the controls"
  showButton.addEventListener("click", () => setShowing(!showing))

  // The two animations of the pill on the stage, each on or off: how the pill answers a press.
  // Switches of the bench, like sound and motion, kept in the address (`?off=split,strain,hint`).
  const animation = (name: "split" | "strain" | "hint"): HTMLElement => {
    const choice = segmented(
      name === "hint" ? "The hint when nobody is there" : `The ${name} on a press`,
      ["On", "Off"],
      off[name] ? 1 : 0,
      (index) => {
        off[name] = index === 1
        the.reset()
        const switchedOff = (["split", "strain", "hint"] as const).filter((each) => off[each])
        address((parts) => {
          const rest = without(parts, "off")
          return switchedOff.length > 0 ? [...rest, `off=${switchedOff.join(",")}`] : rest
        })
      }
    )
    return el(
      "div",
      { className: "lab__anim-item" },
      el("span", { className: "lab__label" }, name),
      choice.element
    )
  }
  animations.append(animation("split"), animation("strain"), animation("hint"))

  function chooseMotion(next: Motion): void {
    if (next === motion) return
    window.clearTimeout(loopTimer)
    window.clearTimeout(replayTimer)
    held = false
    lineAt = undefined
    roundAt = undefined
    setFilter(undefined)
    motion = next
    motionSwitch.set(MOTIONS.indexOf(motion))
    address((parts) =>
      motion === "split"
        ? without(parts, "motion", "strain", "after", "hint")
        : [...without(parts, "motion", "strain", "after", "hint"), `motion=${motion}`]
    )
    arrange()
    the.reset()
    drawn = ""
    paint()
    sync()
  }

  /** The controls of the motion chosen: the other's are put away. */
  function arrange(): void {
    const strain = motion === "strain"
    const hint = motion === "hint"
    for (const control of [toggle, replay, hold, loopCheck, replayCheck]) {
      control.hidden = strain || hint
    }
    for (const control of [strainToggle.element, tear, aside]) control.hidden = !strain
    hintPlay.hidden = !hint
    scrub.setAttribute(
      "aria-label",
      hint ? "Time since the last input" : strain ? "Time since the press" : "The moment shown"
    )
    stageBar.setAttribute(
      "aria-label",
      hint ? "Stages of the hint" : strain ? "Stages of the strain" : "Stages of the split"
    )
  }

  /** Show mode: the panel is put away and the pill has the page; a bar keeps the controls. */
  function setShowing(on: boolean): void {
    showing = on
    if (on) setFilter(undefined)
    panelHost.hidden = on
    barHost.hidden = !on
    page.toggleAttribute("data-show", on)
    // The same controls, moved: the motion switch, the play controls, the line.
    if (on) barHost.replaceChildren(motionField, playField, line, showButton)
    else {
      transport.replaceChildren(motionField, playField, viewField, line)
      motionCells.append(showButton)
    }
    showButton.textContent = on ? "Panel" : "Show"
    showButton.title = on
      ? "Bring the panel back"
      : "Hide the panel: the pill has the page, and a bar keeps the controls"
    address((parts) => (on ? [...without(parts, "show"), "show"] : without(parts, "show")))
    drawn = ""
    sync()
  }

  // --- the panel ---------------------------------------------------------------------------
  /** A row with its small label at the left; the cells wrap under each other, not under it. */
  const field = (name: string, ...cells: Child[]): { field: HTMLElement; cells: HTMLElement } => {
    const holder = el("div", { className: "lab__cells" }, ...cells)
    return {
      field: el(
        "div",
        { className: "lab__field" },
        el("span", { className: "lab__label" }, name),
        holder
      ),
      cells: holder,
    }
  }
  const motionRow = field("motion", motionSwitch.element, showButton)
  const motionField = motionRow.field
  motionField.classList.add("is-motion")
  const motionCells = motionRow.cells
  const playField = field("play", toggle, replay, strainToggle.element, tear, hintPlay, speed).field
  playField.classList.add("is-play")
  const viewField = field(
    "view",
    theme.element,
    axis.element,
    check("sound", prefs.sound(), (on) => prefs.setSound(on)),
    check("motion", prefs.motionAllowed(), (on) => prefs.setMotion(on ? "full" : "reduced"))
  ).field
  const transport = el(
    "div",
    { className: "lab__transport" },
    motionField,
    playField,
    viewField,
    line
  )

  // Rarely used: kept behind one disclosure.
  const loopCheck = check("loop", stored.loop, (on) => {
    stored.loop = on
    save(stored)
    if (on) play()
    else window.clearTimeout(loopTimer)
  })
  const replayCheck = check("replay on change", stored.replay, (on) => {
    stored.replay = on
    save(stored)
  })
  const more = el(
    "details",
    { className: "lab__more" },
    el("summary", {}, el("span", { className: "lab__group-name" }, "more")),
    el("div", { className: "lab__row" }, back, forth, hold),
    el("div", { className: "lab__row" }, loopCheck, replayCheck),
    word("one", "whole", wholeWords),
    word("left", "left", left),
    word("right", "right", right)
  )

  // The JSON is a drawer at the bottom. Copy is on its summary row, so one press copies both
  // records without opening it; Reset and the text are inside.
  const drawer = el(
    "details",
    { className: "lab__drawer" },
    el("summary", {}, el("span", { className: "lab__group-name" }, "Settings as JSON"), copy),
    el("div", { className: "lab__row" }, defaults),
    json,
    el(
      "p",
      { className: "lab__note" },
      "Paste both layouts, or one record for the layout in effect, and leave the field to load it."
    )
  )

  host.append(transport, more, clear, el("div", { className: "lab__groups" }, ...groups), drawer)

  /** The stage of the hint's line a moment is in, named as on the line above the readout. */
  function stageAt(timeline: NonNullable<ReturnType<SplitPill["timeline"]>>, at: number): string {
    const marks = hintStagesOf(timeline, playing(), the.hintSaysHold())
    const inside = marks.filter((mark) => at >= mark.from && at < mark.to)
    return (inside[inside.length - 1] ?? marks[marks.length - 1])?.stage ?? ""
  }

  /** The pill moved or changed state: the transport shows where it is. */
  function sync(): void {
    const timeline = the.timeline()
    const state = the.state()
    // A strain frozen on its line is a strain held at a moment: once it is anything else, it is not.
    if (state !== "straining") lineAt = undefined
    if (state !== "whole") roundAt = undefined
    strainToggle.set(the.holding() ? 1 : 0)
    tear.disabled = state !== "straining"
    const gum = timeline !== undefined
    for (const control of [scrub, hold, back, forth]) control.disabled = !gum
    drawStages(timeline)
    if (!timeline) {
      readout.textContent = "no gum: the pair is not on one row"
    } else if (motion === "split") {
      toggle.textContent =
        state === "straining"
          ? "Let go"
          : held || state === "whole" || state === "merging"
            ? "Split"
            : "Merge"
      scrub.max = ms(timeline.duration)
      scrub.value = ms(the.time())
      const snap = ms(timeline.snap * timeline.dt)
      const pressable = ms(timeline.ready * timeline.dt)
      const strainedFor = the.held()
      readout.textContent =
        (strainedFor === undefined
          ? `${ms(the.time())} / ${ms(timeline.duration)} ms`
          : `straining · held ${Math.round(strainedFor)} ms · playhead ${ms(the.time())} ms`) +
        ` · snap ${snap} · pressable ${pressable}` +
        (held ? " · held" : "")
    } else if (motion === "hint") {
      // The hint's line: the time since the visitor's last input. The thumb follows a round while
      // it runs, and holds where the scrubber put it.
      const length = hintLengthOf(timeline, playing(), the.hintSaysHold())
      scrub.max = String(length)
      const at = the.hintTime()
      scrub.value = String(Math.round(Math.min(length, at ?? 0)))
      readout.textContent =
        state !== "whole"
          ? `the pair is ${state}: a press ended the hint`
          : at === undefined
            ? `0 / ${length} ms · waiting for the visitor to be idle`
            : `${Math.round(at)} / ${length} ms · ${stageAt(timeline, at)}` +
              (the.hintSaysHold() ? "" : ' · no "hold me!" here')
    } else {
      // The strain's line: the time since the press. The thumb follows the time held, and stays
      // at the end of the line when that is past it, while the readout goes on counting.
      const length = strainLength(timeline, playing())
      scrub.max = String(length)
      if (state === "straining") {
        const heldFor = the.held() ?? 0
        const at = lineAt ?? playing().strainDelay + heldFor
        scrub.value = String(Math.min(length, Math.round(at)))
        readout.textContent =
          `${Math.round(at)} / ${length} ms · held ${Math.round(heldFor)} ms` +
          (the.holding() ? " · holding" : lineAt !== undefined ? " · frozen" : "")
      } else if (state === "whole") {
        scrub.value = "0"
        readout.textContent = `0 / ${length} ms · the whole pill`
      } else {
        readout.textContent = `let go · the pair is ${state}`
      }
    }
    if (state !== seen) {
      seen = state
      window.clearTimeout(loopTimer)
      if (motion === "split" && stored.loop && !held && state === "split") {
        loopTimer = window.setTimeout(() => the.merge(), LOOP_SPLIT_MS)
      }
      if (motion === "split" && stored.loop && !held && state === "whole") {
        loopTimer = window.setTimeout(() => the.split(), LOOP_WHOLE_MS)
      }
    }
  }

  arrange()
  paint()
  ready = true
  if (query.has("show")) setShowing(true)
  else sync()

  // `?strain=800` holds the strain as it is 800 ms into a press, and `&after=60` the split 60 ms
  // after letting go on the pill at that moment: for the film tool, which needs an address.
  if (strainAsked) {
    held = true
    the.strain(Number(strained), Number(query.get("after") ?? 0))
  }
  // `?hint=3000` holds the hint's round 3000 ms after the last input, for the same tool.
  if (hintAsked) seekHint(Number(hinted))
  // The thumb of a round that runs by itself follows it, also through the stretches where nothing
  // moves and the pill reports nothing.
  window.setInterval(() => {
    if (motion === "hint" && roundAt === undefined && the.hintTime() !== undefined) sync()
  }, 100)
}

lab()
