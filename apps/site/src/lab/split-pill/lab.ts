// The lab around the pill that splits: a panel with every setting as a slider, a scrubber to
// hold any moment of the motion, and the whole set as JSON to copy out and paste back in.
// Lab only. Nothing here ships with the pill; the pill is scripts/split-pill/split-pill.ts and
// its modules, the same ones the cover uses.

import { createPrefs } from "../../lib/prefs"
import {
  GROUPS,
  stagesOf,
  withDefaults,
  type Knob,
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

/** A two-option toggle: two native radios in one group, the chosen half filled. */
interface Segmented {
  element: HTMLElement
  /** Shows the chosen half, 0 or 1, without firing a change. */
  set(index: number): void
}

let segmentedCount = 0

function segmented(
  name: string,
  options: [string, string],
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
  const whole = root?.querySelector<HTMLElement>(".ui-split__whole")
  const [left, right] = root?.querySelectorAll<HTMLElement>(".ui-split__parts .ui-pill") ?? []
  if (!root || !host || !whole || !left || !right) return

  const prefs = createPrefs()
  const text = (element: HTMLElement): string => element.textContent?.trim() ?? ""
  const stored = load({ whole: text(whole), left: text(left), right: text(right) })
  whole.textContent = stored.labels.whole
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
    onChange: () => {
      if (ready) sync()
    },
  })
  if (!pill) return
  const the: SplitPill = pill

  // --- transport -------------------------------------------------------------------------
  const toggle = el("button", { type: "button", className: "lab__act is-main" }, "Split")
  const replay = el("button", { type: "button", className: "lab__act" }, "Replay")
  const hold = el("button", { type: "button", className: "lab__act" }, "Hold at snap")
  const back = el(
    "button",
    { type: "button", className: "lab__act", title: "One frame back" },
    "-1"
  )
  const forth = el("button", { type: "button", className: "lab__act", title: "One frame on" }, "+1")
  const scrub = el("input", { type: "range", className: "lab__scrub", min: "0", step: "1" })
  scrub.setAttribute("aria-label", "The moment shown")
  // The stages of the motion, drawn over the scrubber on its own scale (see drawStages).
  const stageBar = el("div", { className: "lab__stages" })
  stageBar.setAttribute("role", "group")
  stageBar.setAttribute("aria-label", "Stages of the motion")
  // The strain and the merge are not on the split's clock: a segment each, beside it.
  const strainSlot = el("div", { className: "lab__stages is-strain" })
  const mergeSlot = el("div", { className: "lab__stages is-merge" })
  const scrubber = el("div", { className: "lab__scrubber" }, stageBar, strainSlot, mergeSlot, scrub)
  const readout = el("output", { className: "lab__readout" })
  // Keeps the strain going without a mouse, so a slider can be moved while it strains.
  const strainToggle = segmented("Hold the strain", ["Off", "Hold"], 0, (index) => {
    held = false
    window.clearTimeout(loopTimer)
    window.clearTimeout(replayTimer)
    strainToggle.set(the.hold(index === 1) ? 1 : 0)
  })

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
  hold.addEventListener("click", () => {
    const timeline = the.timeline()
    if (!timeline) return
    held = true
    the.seek((timeline.snap - 1) * timeline.dt)
  })
  const stepBy = (frames: number): void => {
    const timeline = the.timeline()
    if (!timeline) return
    held = true
    the.seek(the.time() + frames * timeline.dt)
  }
  back.addEventListener("click", () => stepBy(-1))
  forth.addEventListener("click", () => stepBy(1))
  scrub.addEventListener("input", () => {
    held = true
    window.clearTimeout(loopTimer)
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
  const panels: { group: (typeof GROUPS)[number]; element: HTMLDetailsElement; open: boolean }[] =
    []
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
  const words = el("details", { className: "lab__group" })

  /** Shows the settings that do something now, and, when a stage is chosen, only its own. */
  function refresh(): void {
    const column = inColumn()
    for (const panel of panels) {
      let any = false
      for (const knob of panel.group.knobs) {
        const applies = knob.shows?.({ params: playing(), column }) ?? true
        const visible = applies && (filter === undefined || knob.stage === filter)
        const row = rowOf.get(knob)
        if (row) row.hidden = !visible
        any ||= visible
      }
      panel.element.hidden = !any
    }
    words.hidden = filter !== undefined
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
    mergeSlot.dataset.filtered = strainSlot.dataset.filtered = stageBar.dataset.filtered
    for (const { stage, button } of stageButtons) {
      button.setAttribute("aria-pressed", String(stage === filter))
    }
  }

  /**
   * The stages of the current timeline over the scrubber, on its scale: the CSS puts a moment at
   * the centre of the thumb for that time (--from and --to are fractions of the whole). A span is
   * a segment, a moment a tick; the merge is a segment of its own after the clock.
   */
  function drawStages(timeline: NonNullable<ReturnType<SplitPill["timeline"]>> | undefined): void {
    const marks: StageMark[] = timeline ? stagesOf(timeline, playing()) : []
    const total = timeline ? Math.round(timeline.duration * 1000) : 0
    const key = JSON.stringify([marks, total])
    stageBar.hidden = strainSlot.hidden = mergeSlot.hidden = marks.length === 0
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
      button.setAttribute("aria-label", aria)
      button.addEventListener("click", () => setFilter(filter === stage ? undefined : stage))
      stageButtons.push({ stage, button })
      return button
    }
    const buttons = marks.map((mark) => {
      const moment = mark.to === mark.from
      const when = moment ? `${mark.from} ms` : `${mark.from}\u2013${mark.to} ms`
      const aria = moment
        ? `${mark.stage}, at ${mark.from} ms: show its settings`
        : `${mark.stage}, ${mark.from} to ${mark.to} ms: show its settings`
      const button = make(mark.stage, `${mark.stage} \u00b7 ${when}`, aria, moment)
      const from = mark.from / total
      button.style.setProperty("--from", String(from))
      button.style.setProperty("--to", String(mark.to / total))
      // Near an end the label opens inwards, so it stays inside the panel.
      button.dataset.align = from < 0.2 ? "start" : from > 0.75 ? "end" : "middle"
      return button
    })
    const merge = make(
      "Merge",
      "Merge \u00b7 the split played backwards",
      "Merge, the split played backwards: show its settings",
      false
    )
    merge.dataset.align = "end"
    const strain = make(
      "Strain",
      "Strain \u00b7 the mouse held on the pill, before the split",
      "Strain, the mouse held on the pill: show its settings",
      false
    )
    strain.dataset.align = "end"
    stageBar.replaceChildren(...buttons)
    strainSlot.replaceChildren(strain)
    mergeSlot.replaceChildren(merge)
    paintStages()
  }

  /** The settings changed: the pill takes them, and the motion plays again or is redrawn. */
  function apply(moves: boolean): void {
    paint()
    save(stored)
    the.configure(stored.row, stored.columnParams)
    window.clearTimeout(replayTimer)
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
    const head = el("summary", {}, group.title)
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
    const element = el("details", { className: "lab__group", open: true }, head, ...rows)
    panels.push({ group, element, open: true })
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
  copy.addEventListener("click", () => {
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

  words.append(
    el("summary", {}, "Words"),
    word("one", "whole", whole),
    word("left", "left", left),
    word("right", "right", right)
  )

  host.append(
    el(
      "div",
      { className: "lab__transport" },
      el("div", { className: "lab__row" }, toggle, replay, speed, theme.element, axis.element),
      el(
        "div",
        { className: "lab__row" },
        el("span", { className: "lab__name" }, "strain"),
        strainToggle.element
      ),
      scrubber,
      el("div", { className: "lab__row" }, back, forth, hold, readout),
      el(
        "div",
        { className: "lab__row" },
        check("loop", stored.loop, (on) => {
          stored.loop = on
          save(stored)
          if (on) play()
          else window.clearTimeout(loopTimer)
        }),
        check("replay on change", stored.replay, (on) => {
          stored.replay = on
          save(stored)
        }),
        check("sound", prefs.sound(), (on) => prefs.setSound(on)),
        check("motion", prefs.motionAllowed(), (on) => prefs.setMotion(on ? "full" : "reduced"))
      )
    ),
    clear,
    words,
    ...groups,
    el(
      "div",
      { className: "lab__out" },
      el("div", { className: "lab__row" }, copy, defaults),
      json,
      el(
        "p",
        { className: "lab__note" },
        "Paste both layouts, or one record for the layout in effect, and leave the field to load it."
      )
    )
  )

  /** The pill moved or changed state: the transport shows where it is. */
  function sync(): void {
    const timeline = the.timeline()
    const state = the.state()
    toggle.textContent =
      state === "straining"
        ? "Let go"
        : held || state === "whole" || state === "merging"
          ? "Split"
          : "Merge"
    strainToggle.set(the.holding() ? 1 : 0)
    const gum = timeline !== undefined
    for (const control of [scrub, hold, back, forth]) control.disabled = !gum
    drawStages(timeline)
    if (timeline) {
      scrub.max = ms(timeline.duration)
      scrub.value = ms(the.time())
      const snap = ms(timeline.snap * timeline.dt)
      const pressable = ms(timeline.ready * timeline.dt)
      const strained = the.held()
      readout.textContent =
        (strained === undefined
          ? `${ms(the.time())} / ${ms(timeline.duration)} ms`
          : `straining · held ${Math.round(strained)} ms · playhead ${ms(the.time())} ms`) +
        ` · snap ${snap} · pressable ${pressable}` +
        (held ? " · held" : "")
    } else {
      readout.textContent = "no gum: the pair is not on one row"
    }
    if (state !== seen) {
      seen = state
      window.clearTimeout(loopTimer)
      if (stored.loop && !held && state === "split") {
        loopTimer = window.setTimeout(() => the.merge(), LOOP_SPLIT_MS)
      }
      if (stored.loop && !held && state === "whole") {
        loopTimer = window.setTimeout(() => the.split(), LOOP_WHOLE_MS)
      }
    }
  }

  paint()
  ready = true
  sync()

  // `?strain=800` holds the strain as it is 800 ms into a press, and `&after=60` the split 60 ms
  // after letting go on the pill at that moment: for the film tool, which needs an address.
  const strained = query.get("strain")
  if (strained !== null && Number.isFinite(Number(strained))) {
    held = true
    the.strain(Number(strained), Number(query.get("after") ?? 0))
  }
}

lab()
