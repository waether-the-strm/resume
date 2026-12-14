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
import type { Guide } from "./guide.ts"
import { parts } from "./parts"
import { blobMenu } from "./parts/blob"

const SKINS = ["none", "words", "structure", "look"] as const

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

  // A moment frozen by the URL lands with no entrance and no glide: it is a still.
  const animate = frozen.kind !== "moment"

  // The guide's titles and the arrival (`--arrive`) are a module of their own, fetched once the page
  // has loaded: the first title is several screens away, and the home page's script stays small
  // (the performance budget counts it). Until it is there the guide has said nothing and
  // `--arrive` is 0; a page that starts scrolled (restored, or a frozen moment) asks for it at once.
  let titles: Guide | null = null
  let loading: Promise<void> | undefined
  const loadTitles = () =>
    (loading ??= import("./guide.ts").then((module) => {
      titles = module.createGuide(sign, root, animate, () => laid.stops[settle.to()]?.stage ?? -1)
      const state = store.get()
      titles.paint(state, state)
      titles.say(current)
    }))

  const scenes = createScenes({
    clock: {
      setTimeout: (callback, ms) => window.setTimeout(callback, ms),
      clearTimeout: (id) => window.clearTimeout(id as number),
    },
    // The page follows a heading after 340 ms (it was 480): the scene being left has faded out
    // under the arrival (`--motion-enter`, 300 ms), so its skin changes unseen.
    beat: 340,
    transition: createTransitions({
      startViewTransition:
        "startViewTransition" in document
          ? (change) => document.startViewTransition(change)
          : undefined,
      // Under an arrival the scene is hidden: the words flying into their places would only
      // ghost under the title, so the skin changes directly, unseen.
      motionAllowed: () => prefs.motionAllowed() && !store.get().arrive,
    }),
    heading(next) {
      current = next
      titles?.say(next)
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
    titles?.paint(state, previous)
    scenes.update(state.stage, state.t)
    guide.toggleAttribute("data-pay", state.named)
    guide.toggleAttribute("data-after", state.after)
  })

  if (frozen.kind === "moment") {
    root.setAttribute("data-tour", "moment")
    store.freeze(frozen)
    const state = store.get()
    scenes.jump(state.stage as Stage, state.t)
    void loadTitles()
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
  scenes.jump(state.stage, state.t)
  // The opening question (#236) is in the guide's module and starts when the guide is made, so a
  // page that starts at the top asks for it once it has loaded: nothing the first paint needs
  // waits for it, and the first scroll finds it there.
  if (state.position > 0) void loadTitles()
  else addEventListener("load", loadTitles)
  for (const part of parts) part({ store, track: laid, settle, prefs, onHowMoves })
}

start()
