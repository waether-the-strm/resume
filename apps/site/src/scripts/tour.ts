// The tour: the adapter between the engine and the page. It reads the scroll position,
// asks the engine where that is in the story, and writes four things to the page the
// server rendered: which scene (`data-scene`, `data-skin`), how far through it (`--t`),
// what the guide says, and how much of the scene's arrival is on show (`--arrive` on <html>:
// 1 while the title stands alone in the middle, 0 once it is in its corner). All the looks
// are CSS (styles/tour.css). The engine knows no DOM; this file knows nothing about the story.
//
// It does not run under reduced motion: that reader keeps the finished page, with the blob's
// menu started on its own (blobMenu), so language and theme are one press away there too.
import {
  createScenes,
  createSettle,
  createStore,
  createTransitions,
  layout,
  parseFrozen,
  type Stage,
  type StopDef,
  type Track,
} from "@strm/narrative"
import { createPrefs } from "../lib/prefs"
import { applyCopyVariant } from "./copy-variant.ts"
import { createEquationView } from "./equation"
import { parts } from "./parts"
import { blobMenu } from "./parts/blob"

const SKINS = ["none", "words", "structure", "look"] as const

/**
 * The page follows a new heading after this long: the scene being left has faded out under the
 * arrival (`--motion-enter`, 300 ms), so its skin changes unseen.
 */
const ARRIVAL_BEAT_MS = 340

function start(): void {
  // Temporary (#163). A known `?copy=` swaps the opening and the card before a word is
  // read. No parameter, and an unknown value, leave the server's YAML.
  applyCopyVariant()
  const root = document.documentElement
  const track = document.querySelector<HTMLElement>(".track")
  const stage = document.querySelector<HTMLElement>(".stage")
  const message = document.querySelector<HTMLElement>(".message")
  const guide = document.querySelector<HTMLElement>(".guide")
  const prefs = createPrefs()
  const frozen = parseFrozen(location.search)

  if (!track || !stage || !message || !guide || !prefs.motionAllowed() || frozen.kind === "card") {
    root.removeAttribute("data-tour")
    if (frozen.kind === "card") document.getElementById("jan")?.scrollIntoView()
    blobMenu(prefs)
    return
  }

  const data = JSON.parse(track.dataset.track ?? "null") as {
    stops: StopDef[]
    weights: Track["weights"]
  } | null
  if (!data) {
    root.removeAttribute("data-tour")
    blobMenu(prefs)
    return
  }
  const laid = layout(data.stops, data.weights)
  const store = createStore(laid)

  // Each word is one element in every scene. Its name lets the browser fly it to its new
  // place when the scene changes; its index lets the weight wave find it.
  let word = 0
  for (const block of message.querySelectorAll<HTMLElement>(".blk")) {
    block.style.viewTransitionName = `block-${block.dataset.block}`
    const words = block.querySelectorAll<HTMLElement>(".ui-w")
    words.forEach((element, index) => {
      element.style.viewTransitionName = `word-${word++}`
      element.style.setProperty("--j", String(index))
    })
  }

  const sign: HTMLElement = guide

  // `how` belongs to the guide from the moment it leaves the equation, and through every
  // later scene.
  let current: Stage = 0
  const equationRoot = document.querySelector<HTMLElement>(".equation")
  const howMoves = new Set<(direction: 1 | -1) => void>()
  const onHowMoves = (listener: (direction: 1 | -1) => void) => {
    howMoves.add(listener)
    return () => {
      howMoves.delete(listener)
    }
  }
  const equation = equationRoot
    ? createEquationView(
        equationRoot,
        (on) => sign.toggleAttribute("data-how", on || current > 0),
        (direction) => {
          for (const listener of [...howMoves]) listener(direction)
        }
      )
    : null

  // Where the reader is, as the last sample said, for the moments the guide changes its title.
  let latest = 0
  // What `--arrive` was before the last sample: the title that is leaving stays where it was.
  let before = 0
  // A moment frozen by the URL lands with no entrance: it is a still, not an arrival.
  const animate = frozen.kind !== "moment"

  // The entrance is a module of its own, fetched on the first scroll: the first title is several
  // screens away, and the home page's script stays small (the performance budget counts it).
  type Enter = typeof import("@strm/ui/text-entrance.js").enter
  let entrance: Enter | null = null
  const load = (): Promise<Enter> => {
    return import("@strm/ui/text-entrance.js").then((module) => (entrance = module.enter))
  }
  addEventListener("scroll", () => void load(), { once: true, passive: true })

  // The text of each title, read once: while an entrance runs, the element holds it twice.
  const titles = new Map<HTMLElement, string>()
  function introduce(step: Stage): void {
    const title = sign.querySelector<HTMLElement>(`.step[data-for="${step}"] .title`)
    if (!title) return
    if (!titles.has(title)) titles.set(title, title.textContent ?? "")
    const text = titles.get(title) ?? ""
    // The title arrives with an entrance when it arrives in the middle. Said again from the
    // corner (the reader came back up), it melts in as the sentences did.
    const arriving = animate && latest > 0
    sign.toggleAttribute("data-melt", !arriving)
    if (entrance) {
      entrance(title, text, { kind: "split-flap", reduced: !arriving })
    } else if (arriving) {
      // A jump (a key, the rail) beat the first scroll to it: the title waits, hidden, for the module.
      title.setAttribute("data-wait", "")
      void load().then((enter) => {
        title.removeAttribute("data-wait")
        enter(title, text, { kind: "split-flap", reduced: !(animate && latest > 0) })
      })
    }
  }

  // A title of the guide leaves before the next one arrives (the prototype's 400 ms). While it
  // leaves it stays where it was, in the middle or in its corner.
  let leaving = 0
  function say(step: Stage): void {
    window.clearTimeout(leaving)
    const from = sign.dataset.step ?? "0"
    const set = () => {
      sign.removeAttribute("data-leaving")
      sign.style.removeProperty("--arrive")
      sign.dataset.step = String(step)
      if (step > 0) introduce(step)
    }
    if (from === String(step)) {
      sign.removeAttribute("data-leaving")
      sign.style.removeProperty("--arrive")
      return
    }
    if (from === "0" || step === 0) {
      set()
      return
    }
    sign.setAttribute("data-leaving", "")
    sign.style.setProperty("--arrive", before.toFixed(3))
    leaving = window.setTimeout(set, 400)
  }

  // A change of scene moves the guide, the content and the chrome with a short glide, once;
  // between changes they follow the scroll one to one.
  let gliding = 0
  let started = false
  function glide(): void {
    root.setAttribute("data-jump", "")
    window.clearTimeout(gliding)
    gliding = window.setTimeout(() => root.removeAttribute("data-jump"), 700)
  }
  function paintArrive(arrive: number): void {
    root.style.setProperty("--arrive", arrive.toFixed(3))
    root.toggleAttribute("data-arrive", arrive > 0)
  }

  const scenes = createScenes({
    clock: {
      setTimeout: (callback, ms) => window.setTimeout(callback, ms),
      clearTimeout: (id) => window.clearTimeout(id as number),
    },
    // The scene's content fades out under the arrival: the page follows when it is gone.
    beat: ARRIVAL_BEAT_MS,
    transition: createTransitions({
      startViewTransition:
        "startViewTransition" in document
          ? (change) => document.startViewTransition(change)
          : undefined,
      // Under an arrival the scene is hidden: the words flying into their places would only
      // ghost under the title, so the skin changes directly, unseen.
      motionAllowed: () => prefs.motionAllowed() && latest === 0,
    }),
    heading(next) {
      current = next
      say(next)
      guide.toggleAttribute("data-how", next > 0 || (equation?.corner() ?? false))
    },
    show(scene) {
      stage.dataset.scene = String(scene)
      message.dataset.skin = SKINS[scene]
    },
    progress(scene, t) {
      const value = t.toFixed(3)
      if (scene === 0) {
        equation?.update(t)
        return
      }
      message.style.setProperty("--t", value)
      // The notes of the structure scene unfold in steps: name, capital, element, tokens.
      if (scene === 2) message.dataset.note = String(t < 0.2 ? 0 : t < 0.4 ? 1 : t < 0.7 ? 2 : 3)
    },
  })

  store.subscribe((state, previous) => {
    before = previous.arrive
    latest = state.arrive
    if (started && animate && state.stage !== previous.stage) glide()
    scenes.update(state.stage, state.t)
    paintArrive(state.arrive)
    guide.toggleAttribute("data-pay", state.named)
    guide.toggleAttribute("data-after", state.after)
  })

  if (frozen.kind === "moment") {
    root.setAttribute("data-tour", "moment")
    store.freeze(frozen)
    const state = store.get()
    latest = state.arrive
    paintArrive(state.arrive)
    scenes.jump(state.stage as Stage, state.t)
    guide.toggleAttribute("data-pay", state.named)
    for (const part of parts) part({ store, track: laid, settle: null, prefs, onHowMoves })
    return
  }

  root.setAttribute("data-tour", "on")

  const screen = () => stage.offsetHeight
  const top = () => track.getBoundingClientRect().top + window.scrollY
  const read = () => (window.scrollY - top()) / screen()

  const settle = createSettle({
    track: laid,
    store,
    scroller: {
      read,
      write: (position) => window.scrollTo(0, top() + position * screen()),
    },
    clock: {
      now: () => performance.now(),
      setTimeout: (callback, ms) => window.setTimeout(callback, ms),
      clearTimeout: (id) => window.clearTimeout(id as number),
      requestFrame: (callback) => requestAnimationFrame(callback),
      cancelFrame: (id) => cancelAnimationFrame(id as number),
    },
    motionAllowed: () => prefs.motionAllowed(),
    screenHeight: screen,
  })

  let frame = 0
  const sample = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => store.setPosition(read()))
  }
  addEventListener(
    "scroll",
    () => {
      sample()
      settle.scroll()
    },
    { passive: true }
  )
  addEventListener("resize", sample)
  addEventListener("scrollend", () => settle.scrollEnd())
  addEventListener("wheel", () => settle.wheel(), { passive: true })
  addEventListener("touchstart", () => settle.touchStart(), { passive: true })
  addEventListener("touchend", () => settle.touchEnd(), { passive: true })
  addEventListener("touchcancel", () => settle.touchEnd(), { passive: true })
  addEventListener("pointerdown", () => settle.pointerDown())

  // The first paint: where the page already is, with no beat.
  store.setPosition(read())
  const state = store.get()
  latest = state.arrive
  paintArrive(state.arrive)
  scenes.jump(state.stage, state.t)
  started = true
  for (const part of parts) part({ store, track: laid, settle, prefs, onHowMoves })
}

start()
