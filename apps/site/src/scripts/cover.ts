// The cover (#291): the blob's menu and settings, and the days to go. The page is complete
// without this: the date is written out, and the countdown stays hidden until it has a number.
// Its words (one, other, today) are in the page, on `[data-days]`.
import { createPrefs } from "../lib/prefs"
import { daysUntil } from "../lib/premiere"
import { blobMenu } from "./parts/blob"
import { motionNotice } from "./motion-notice.ts"
import { pressMemory } from "./split-pill/report.ts"
import { startUsage, track } from "./usage.ts"

function countdown(): void {
  const days = document.querySelector<HTMLElement>("[data-days]")
  const n = days?.querySelector<HTMLElement>(".cover__days-n")
  const unit = days?.querySelector<HTMLElement>(".cover__days-unit")
  if (!days || !n || !unit) return
  const left = daysUntil(new Date(), days.dataset.premiere)
  n.textContent = left > 0 ? String(left) : ""
  unit.textContent =
    (left === 0 ? days.dataset.today : left === 1 ? days.dataset.one : days.dataset.other) ?? ""
  days.hidden = false
}

/**
 * The game (#317): "Boring, gimme some fun!" plays it on the cover instead of going to /play/.
 * With reduced motion the button of the plain pair does the same: whoever asks for the game gets
 * it, whatever the motion setting (Jan, 22 Dec 2026); only its shakes start off. Without
 * JavaScript, or with a modified click, the pill stays the link to /play/. The game's code is
 * loaded on the press. Returns whether a game is on, loading or asked for by the address. `?play` starts it at once from the button on show (/play/ links to it),
 * and `?play=bot` lets a bot play.
 */
function game(prefs: ReturnType<typeof createPrefs>): () => boolean {
  const source = document.querySelector<HTMLScriptElement>("script[data-game-words]")
  const fun = document.querySelector<HTMLElement>(
    ".cover__cv .ui-split__parts .ui-pill:not(.is-quiet)"
  )
  const whole = document.querySelector<HTMLElement>(".cover__cv .ui-split__whole")
  const calm = document.querySelector<HTMLElement>("[data-calm-pair]")
  const calmFun = calm?.querySelector<HTMLElement>(".ui-pill.is-quiet")
  if (!source || !fun || !whole || !calm || !calmFun) return () => false
  let running = false
  /** Made inside the press, while the browser still counts it as a gesture; only with sound on. */
  const audio = (): AudioContext | undefined => {
    if (!prefs.sound()) return undefined
    try {
      return new AudioContext()
    } catch {
      return undefined
    }
  }
  /** How the game was asked for, and when (the press), for the measuring of its load. */
  type Asked = { via: "pair" | "query"; at: number }
  const start = async (
    from: HTMLElement,
    bot: boolean,
    asked: Asked,
    context?: AudioContext
  ): Promise<void> => {
    if (running) return
    running = true
    try {
      await launch(from, bot, asked, context)
    } catch (error) {
      // The game did not load (the connection dropped, or a deploy renamed its files under an open
      // tab), or it failed to start: the pill is a link again, and a press follows it.
      track("error", {
        kind: "game-load",
        message: (error instanceof Error ? error.message : String(error)).slice(0, 120),
      })
      running = false
      void context?.close().catch(() => undefined)
      if (from instanceof HTMLAnchorElement && from !== whole && asked.via === "pair")
        location.assign(from.href)
    }
  }
  const launch = async (
    from: HTMLElement,
    bot: boolean,
    asked: Asked,
    context?: AudioContext
  ): Promise<void> => {
    const [{ play }, { localBoard, remoteBoard }] = await Promise.all([
      import("./game/game"),
      import("./game/board"),
    ])
    let storage: Storage | undefined
    try {
      storage = window.localStorage
    } catch {
      storage = undefined
    }
    const hidden = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)]
    play({
      from,
      bot,
      audio: context,
      sound: () => prefs.sound(),
      prefs,
      storage,
      words: JSON.parse(source.textContent ?? "{}"),
      // Everyone's board; this browser's when it cannot be reached (ADR 0021). A bot's time
      // never goes on the shared board, except on a local server, where the tests run.
      board:
        bot && !["localhost", "127.0.0.1"].includes(location.hostname)
          ? localBoard(storage)
          : remoteBoard((url, init) => fetch(url, init), localBoard(storage)),
      targets: hidden(".cover__title, .cover__line, .cover__when"),
      hide: hidden(".cover__words, .blob"),
      // Leaving puts the cover back; the next press plays again.
      onLeave: () => {
        running = false
      },
      // The site's own rows and the traffic panel hear the game start from this one place.
      report: (type, fields) => {
        track(type, fields)
        if (type === "game_start") {
          // TRAFFIC_SIGNAL (lib/traffic.ts), written out: an import would put that module, which the
          // sender loads after the page, into the script loaded before it.
          dispatchEvent(new CustomEvent("strm:traffic", { detail: "game-start" }))
        }
      },
      via: asked.via,
      pressedAt: asked.at,
    })
  }
  for (const button of [fun, calmFun]) {
    button.addEventListener("click", (event) => {
      const at = performance.now()
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      if (running) return
      void start(button, false, { via: "pair", at }, audio())
    })
  }
  // The plain pair says what was chosen, as the pill's own pair does (split-pill.ts). It always
  // stands, so there is no opening to time.
  const press = pressMemory()
  let choices = 0
  calm.addEventListener("pointerdown", press.note, { passive: true })
  calm.addEventListener(
    "click",
    (event) => {
      const pointer = press.of(event)
      const pill = event.target instanceof Element ? event.target.closest(".ui-pill") : null
      if (!pill || running) return
      choices += 1
      track("pill_choice", { choice: pill === calmFun ? "fun" : "cv", pointer, n: choices })
    },
    { capture: true }
  )
  const asked = new URLSearchParams(location.search).get("play")
  if (asked !== null) {
    const at = performance.now()
    void document.fonts.ready.then(() =>
      start(prefs.motionAllowed() ? whole : calmFun, asked === "bot", { via: "query", at })
    )
  }
  return () => running || asked !== null
}

/** The words the cover's own parts are reported by, nearest first. A press elsewhere on the
 *  cover, not on a control, is on the sky. */
const DEAD = [
  [".cover__title", "title"],
  [".cover__line", "line"],
  ["[data-days]", "days"],
  [".cover__when", "when"],
  [".cover", "sky"],
] as const
/** The cover's controls: its links and buttons are in the blob and the pill. */
const ACTIVE = "a,button,[tabindex],.ui-blob,.ui-split"

/**
 * Presses on the cover that land on nothing (ADR 0022). It only listens: nothing here changes
 * what a press does. The pill, the blob and the game report themselves.
 */
function deadClicks(): void {
  const root = document.documentElement
  // A press that began with the blob open folds it (the blob's own press outside): it did
  // something. Read before the blob hears the press.
  let folds = false
  // A click's own pointer type is not believed when a press came before it: on iOS a tap's click
  // says "mouse" (or nothing), its press "touch".
  const press = pressMemory()
  document.addEventListener(
    "pointerdown",
    (event) => {
      folds = !!document.querySelector(".ui-blob.is-open")
      press.note(event)
    },
    { capture: true, passive: true }
  )
  document.addEventListener("click", (event) => {
    const target = event.target
    // While the game is on, the cover is its field: a press there is play.
    if (
      folds ||
      !(target instanceof Element) ||
      target.closest(ACTIVE) ||
      root.classList.contains("is-gaming")
    )
      return
    const where = DEAD.find(([selector]) => target.closest(selector))?.[1]
    // Only a pointer lands on something that is not a control.
    const pointer = press.of(event)
    if (where) track("dead_click", { target: where, pointer })
  })
}

// What the cover reports about its own use (ADR 0022): the visit, the first sign of a person,
// leaving, a script that failed. Off for a visitor who asks not to be tracked.
startUsage("cover")

const prefs = createPrefs()
blobMenu(prefs, track)
deadClicks()
countdown()
const playing = game(prefs)
motionNotice(prefs, playing, track)
