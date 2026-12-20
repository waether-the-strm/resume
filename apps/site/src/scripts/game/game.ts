// The game behind "Boring, gimme some fun!" (#317), the MVP's controller: the only module of
// the game that touches the page. Loaded on the press, never with the cover.
//
// 1. The flood: the accent spreads from the pressed pill over the view. Each word of the cover
//    turns into a brick when the flood reaches it: the same word, in the same face, frozen in a
//    block of the accent.
// 2. The pill falls to the bottom, bounces once and is the paddle.
// 3. Play (sim.ts): the ball breaks the bricks, a broken brick lets its letters go, a crumb may
//    fall and be caught. The score is the time.
// 4. The end: the time, a name, the board (board.ts).
//
// Everything is drawn as elements over the cover, moved by `translate`: the words keep the
// page's own font (a canvas cannot set the variable axes the title uses). The cover underneath
// is hidden while the game runs and comes back as it was on leaving. Escape leaves at any time;
// with the menu open (menu.ts), it folds the menu first.
//
// The warmth (round 2) is drawn here too, from pure helpers, and never touches the play: the
// splat of paint (splat.ts), the rubber paddle and the shakes (jelly.ts), the sounds
// (sound-plan.ts, sound.ts), and the bricks' pops and cracks, the ball's trail, the combo.

import type { UsageReport } from "../../lib/usage.ts"
import {
  BOARD_SIZE,
  cleanName,
  maskName,
  NAME_MAX,
  placeOf,
  type Added,
  type Board,
  type Entry,
  type Standing,
} from "./board.ts"
import { asksOnResize, SCREENS, screenOf, type Screen } from "../../lib/board-screen.ts"
import { JUICE, PARAMS, scaleOf } from "./params.ts"
import { covers, makeSplat, splatPath, type Splat } from "./splat.ts"
import { createJelly, createShake, kick, shake, stepJelly, stepShake } from "./jelly.ts"
import { gameSound } from "./sound.ts"
import { createGems, readColor, type GemTile, type NoGems } from "./gems.ts"
import { pack, textLayer } from "./text-layer.ts"
import { gameMenu, type MenuPrefs, type MenuWords } from "./menu.ts"
import { boardTabs, type BoardTabs } from "./standings.ts"
import {
  controlOf,
  controls,
  countFrame,
  fpsClass,
  noFrames,
  wholeSecondsMs,
  type Control,
} from "./report.ts"
import {
  aim,
  ballRadius,
  create,
  crumbSize,
  paddleWidth,
  rescale,
  step,
  timeOf,
  type BrickSpec,
  type GameEvent,
  type Input,
  type State,
} from "./sim.ts"
// The look comes with the game: imported as text and laid in on the press, so the cover's
// own stylesheet holds none of it (a plain import would be hoisted into the page).
import gameCss from "../../styles/game.css?inline"

/** The game's words, from the page (`[data-game-words]` on the cover). */
export interface GameWords extends MenuWords {
  launch: string
  controls: string
  seconds: string
  freed: string
  won: string
  yourTime: string
  name: string
  nameNote: string
  nameInitial: string
  namePlaceholder: string
  saveShort: string
  savedNote: string
  remove: string
  removed: string
  removeFailed: string
  board: string
  /** The board's title on each screen size: narrow and wide play on boards of their own. */
  boardNarrow: string
  boardWide: string
  /** The tabs, short, beside each device's mark. */
  tabNarrow: string
  tabWide: string
  /** The note under the board that is not the player's screen. */
  boardOtherNarrow: string
  boardOtherWide: string
  /** The way back from the board the menu opened. */
  boardClose: string
  boardNote: string
  boardLocal: string
  nameRefused: string
  timeRefused: string
  empty: string
  again: string
  back: string
  wide: string
  /** The notice when the window changes shape during a game (ADR 0025). */
  resized: { title: string; text: string; restart: string; resume: string }
}

export interface PlayOptions {
  /** The pill that was pressed: the flood starts there, and it becomes the paddle. */
  from: HTMLElement
  words: GameWords
  board: Board
  /** The page's words that become bricks. */
  targets: readonly HTMLElement[]
  /** What to hide while playing (the cover's words, the pill, the blob). */
  hide: readonly HTMLElement[]
  /** A bot plays: for tests, and to look at the end without playing. */
  bot?: boolean
  /** The audio context, made inside the press so the browser lets it play. */
  audio?: AudioContext | undefined
  /** Whether sound is on: the reader's preference, asked before every sound. */
  sound?: () => boolean
  /** The reader's preferences, for the menu's settings (sound, theme). */
  prefs?: MenuPrefs | undefined
  /** Where the menu keeps the shakes setting. */
  storage?: Pick<Storage, "getItem" | "setItem"> | undefined
  /** Called once the game has left and the cover is back. */
  onLeave?: () => void
  /** Told what happened in the game, for the site's own measuring (ADR 0022). Absent: nothing
   *  is measured. The game never posts by itself. */
  report?: UsageReport
  /** What started the game, for the measuring: the pair's pill, or `?play`. */
  via?: "pair" | "query"
  /** When the player pressed to play (`performance.now()`), for the measuring of the load. */
  pressedAt?: number
}

/** The games of this visit so far: the measuring numbers each game from 1. */
let games = 0

/** The paddle's flash on a hit, and a brick's wobble, keyframes (the times are in JUICE). */
const WOBBLE: Keyframe[] = [
  { rotate: "0deg", scale: "1" },
  { rotate: "-2.5deg", scale: "1.04" },
  { rotate: "1.8deg", scale: "0.98" },
  { rotate: "-0.8deg", scale: "1.01" },
  { rotate: "0deg", scale: "1" },
]
const SET_POP: Keyframe[] = [
  { scale: "0.9", offset: 0 },
  { scale: "1.07", offset: 0.45 },
  { scale: "0.98", offset: 0.75 },
  { scale: "1", offset: 1 },
]
/** The keys that move the paddle. */
const LEFT = new Set(["ArrowLeft", "a", "A"])
const RIGHT = new Set(["ArrowRight", "d", "D"])
const SPRING_EASE = "cubic-bezier(0.2, 0.7, 0.3, 1)"

interface Letter {
  ch: string
  x: number
  y: number
}

interface Measured {
  spec: BrickSpec
  text: string
  font: string
  color: string
  letters: Letter[]
}

interface Particle {
  el: HTMLElement
  x: number
  y: number
  vx: number
  vy: number
  turn: number
  spin: number
  age: number
  life: number
}

/** Each word of the targets, with its box, its face and where each of its letters stands. */
export function measureWords(targets: readonly HTMLElement[]): Measured[] {
  const out: Measured[] = []
  for (const target of targets) {
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? ""
      const parent = node.parentElement
      if (!parent || parent.closest("[hidden]")) continue
      const style = getComputedStyle(parent)
      const font = [
        `font-family:${style.fontFamily}`,
        `font-size:${style.fontSize}`,
        `font-weight:${style.fontWeight}`,
        `font-style:${style.fontStyle}`,
        `font-variation-settings:${style.fontVariationSettings}`,
        `letter-spacing:${style.letterSpacing}`,
        `font-variant-numeric:${style.fontVariantNumeric}`,
      ].join(";")
      for (const match of text.matchAll(/\S+/g)) {
        const start = match.index
        const word = match[0]
        const range = document.createRange()
        range.setStart(node, start)
        range.setEnd(node, start + word.length)
        const box = range.getBoundingClientRect()
        if (box.width < 1 || box.height < 1) continue
        const letters: Letter[] = []
        for (let i = 0; i < word.length; i++) {
          range.setStart(node, start + i)
          range.setEnd(node, start + i + 1)
          const r = range.getBoundingClientRect()
          letters.push({ ch: word[i] ?? "", x: r.left, y: r.top })
        }
        // A little room around the word, so the block holds it, and still a gap between two.
        const padX = Math.min(2, box.height * 0.06)
        out.push({
          spec: {
            rect: { x: box.left - padX, y: box.top, w: box.width + padX * 2, h: box.height },
            letters: [...word].length,
          },
          text: word,
          font,
          color: style.color,
          letters,
        })
      }
    }
  }
  return out
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/**
 * Puts an element at a place on the board. The place is the `translate` property, and anything
 * extra (a turn, a stretch) the `transform`: then a `scale` or `rotate` that an animation adds
 * turns the element about its own middle where it stands, not about the board's corner.
 */
const place = (node: HTMLElement, x: number, y: number, extra = ""): void => {
  node.style.translate = `${x}px ${y}px`
  node.style.transform = extra.trim()
}

const formatTime = (seconds: number): string => seconds.toFixed(1)

/** How the player left the game, for the measuring. */
type Via = "back" | "escape" | "menu" | "other"

export function play(options: PlayOptions): { leave(): void } {
  const { from, words, board, hide, report } = options
  const root = document.documentElement
  // The pill and the words where the page sets them; measured again when a new game starts in a
  // window of another size, so its stones are those of the page as it is laid out now.
  let start = from.getBoundingClientRect()
  let measured = measureWords(options.targets)
  let measuredAt = { w: window.innerWidth, h: window.innerHeight }
  const pillText = from.textContent?.trim() ?? ""

  // The stage, laid over the whole view.
  const stage = el("div", "game")
  const juice = JUICE
  const sound = gameSound({
    context: options.audio,
    enabled: options.sound ?? (() => false),
    volume: juice.volume,
  })
  stage.setAttribute("role", "application")
  stage.setAttribute("aria-label", words.controls)
  stage.tabIndex = -1
  const flood = el("div", "game__flood")
  // The world: everything a shake moves. The words on screen (the clock, the hint) stay still.
  const world = el("div", "game__world")
  const field = el("div", "game__field")
  const ball = el("div", "game__ball")
  const trail = Array.from({ length: juice.trail }, (_, i) => {
    const ghost = el("div", "game__trail")
    ghost.style.setProperty("--ghost", String(1 - (i + 1) / (juice.trail + 1)))
    return ghost
  })
  const paddle = el("div", "ui-pill game__paddle")
  const paddleLabel = el("span", "game__paddle-label", pillText)
  const paddleFlash = el("span", "game__paddle-flash")
  paddle.append(paddleLabel, paddleFlash)
  world.append(field, ...trail, ball, paddle)
  const hud = el("div", "game__hud")
  const clock = el("span", "game__clock")
  const freed = el("span", "game__freed")
  hud.append(clock, freed)
  const hint = el("p", "game__hint")
  hint.append(el("span", "game__hint-launch", words.launch), el("span", "", words.controls))
  const live = el("p", "game__live")
  live.setAttribute("aria-live", "polite")
  // What the site measures about the game (ADR 0022), counted here beside the loop and never in
  // the simulation. `said` is one game's; `build` starts a new one. The bot is not a player: its
  // controls are not counted.
  const fresh = () => ({
    /** The number of the game in this visit. */
    game: 0,
    /** Where it came from, and when the press was. */
    from: options.via ?? ("pair" as "pair" | "query" | "again"),
    pressedAt: options.pressedAt ?? performance.now(),
    /** `game_start` waits for the first frame. */
    shown: false,
    /** When the ball could first be launched. */
    playable: 0,
    launched: false,
    moved: false,
    /** The control of the last launch asked for. */
    launchBy: undefined as Control | undefined,
    controls: controls(),
    lost: 0,
    menus: 0,
    combo: 0,
    frames: noFrames(),
    /** `game_end` was said (won or left), or `hidden` was. */
    ended: false,
    hidden: false,
  })
  let said = fresh()
  /** Why the board is drawn as it is: the stones, or why not. */
  let why: "chosen" | NoGems | "off" | "lost" = "chosen"
  const now = (): number => performance.now()

  // The menu (menu.ts): the board and the settings, in the corner. Open, it pauses the play.
  const menu = gameMenu({
    words,
    board: () => void openBoard(),
    prefs: options.prefs,
    storage: options.storage,
    again: () => restart(),
    leave: () => leave("menu"),
    report,
    onToggle: (open) => {
      if (open) said.menus += 1
      // Read now, so the board the menu may open comes whole, while the player chooses.
      if (open && !card) {
        forget()
        void readTop(screenOf(played.w))
      }
      stage.classList.toggle("is-paused", open || asking || viewCard !== undefined)
      // Folding leaves the focus where it is (the burger); again and leave move it themselves.
      if (open) {
        keys.left = keys.right = false
        launch = false
      }
    },
  })
  // The gem look (gems.ts), a prototype: on unless `?gems=0`, and only with WebGL2 on a real
  // GPU; `?gems=1` forces it on a software one (screenshots in CI-like browsers).
  const gemsAsked = new URLSearchParams(location.search).get("gems")
  const gemCanvas = el("canvas", "game__gems") as HTMLCanvasElement
  stage.append(flood, gemCanvas, world, hud, hint, live, menu.root)
  // The window changed shape during a game (ADR 0025): the board keeps its own and is drawn
  // whole, scaled to fit, on a quiet backdrop that shows as bars; the play waits on a notice.
  const bars = el("div", "game__bars")
  bars.hidden = true
  const notice = el("section", "game__resized")
  notice.hidden = true
  notice.setAttribute("role", "alertdialog")
  notice.setAttribute("aria-modal", "true")
  notice.setAttribute("aria-labelledby", "game-resized-title")
  notice.setAttribute("aria-describedby", "game-resized-text")
  const noticeTitle = el("h2", "game__resized-title", words.resized.title)
  noticeTitle.id = "game-resized-title"
  const noticeText = el("p", "game__resized-text", words.resized.text)
  noticeText.id = "game-resized-text"
  const noticeActions = el("div", "game__actions")
  const restartButton = el("button", "ui-pill game__resized-restart", words.resized.restart)
  restartButton.type = "button"
  const resumeButton = el("button", "ui-pill is-quiet game__resized-resume", words.resized.resume)
  resumeButton.type = "button"
  noticeActions.append(restartButton, resumeButton)
  notice.append(noticeTitle, noticeText, noticeActions)
  /** The game let the stones' context go itself (leaving): that is not a loss. */
  let released = false
  let gems =
    gemsAsked === "0"
      ? undefined
      : createGems(gemCanvas, { force: gemsAsked === "1", without: (reason) => (why = reason) })
  if (gemsAsked === "0") why = "off"
  if (gems) stage.classList.add("has-gems")
  else gemCanvas.remove()
  // The stones are a layer over the content, never the content: a lost context (a tab in the
  // background, a driver reset) gives the board back to the CSS blocks and the DOM's words, and
  // the play goes on.
  gemCanvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault()
    // Only stones that were drawn can be lost (a software GPU's context is let go on purpose).
    if (gems && !released) {
      why = "lost"
      report?.("error", { kind: "webgl-lost" })
    }
    gems = undefined
    textTurn += 1
    stage.classList.remove("has-gems", "has-gem-text")
    world.style.transform = ""
    gemCanvas.remove()
    // Without the stones the paddle is the pill again, words and all, on the same line.
    if (state) {
      state.paddle.h = start.height
      state.params = { ...state.params, paddleLift: PARAMS.paddleLift }
    }
  })
  let gemColor: [number, number, number] = [0.95, 0.45, 0.25]
  let tiles: (GemTile & { setAt: number })[] = []
  /** The shake's last offset, for the tilt's speed. */
  let lastOff = { x: 0, y: 0 }
  const tilt = { x: 0, y: 0 }
  let lastPaddle = 0
  let lastBall = { x: 0, y: 0 }
  let spin = 0
  let paddleLean = 0

  let width = window.innerWidth
  let height = window.innerHeight
  /** The board's size this game, for the board of times. It follows the window until the play
   * starts; after that the board keeps it, and a resized window only scales it (ADR 0025). */
  let played = { w: width, h: height }
  /** How the board is drawn in a window of another shape: scaled by `s`, moved by `x`, `y`. */
  let fit = { on: false, s: 1, x: 0, y: 0 }
  /** The resize notice is open: the play waits for the player's answer. */
  let asking = false
  /** The window the player last accepted (the board's own, or one they chose to play on in): a
   * resize asks again only when it is a large change, or crosses 760 px, from that. */
  let accepted = { w: 0, h: 0 }
  let state: State
  let bricks: HTMLElement[] = []
  let crumbs: (HTMLElement | undefined)[] = []
  const particles: Particle[] = []
  let phase: "intro" | "play" | "end" = "intro"
  let began = 0
  let last = 0
  let frame = 0
  let card: HTMLElement | undefined
  /** The board the menu opened, before the game's end (`openBoard`). */
  let viewCard: HTMLElement | undefined
  /** The board is asked for and its card about to open (`openBoard`). */
  let opening = false
  // The paddle's fall: from the pill to the bottom, with a bounce that the jelly rings out.
  const fall = { y: 0, v: 0, landed: false }
  let splat: Splat
  let jelly = createJelly()
  let rumble = createShake()
  /** The play is frozen until then (a hit-stop on a break). */
  let stopUntil = 0
  /** Breaks since the ball last touched the paddle. */
  let combo = 0
  /** The board has been told this game started (on its first launch). */
  let told = false
  /** The ball's last positions, newest first, for its trail. */
  const past: { x: number; y: number }[] = []
  // Input.
  let target: number | undefined
  const keys = { left: false, right: false }
  let launch = false

  function build(): void {
    // A key held at the end of the last game is not held in this one.
    release()
    const first = said.game === 0
    const pressedAt = first ? said.pressedAt : now()
    said = fresh()
    games += 1
    said.game = games
    said.pressedAt = pressedAt
    if (!first) said.from = "again"
    field.replaceChildren()
    crumbs = []
    for (const p of particles.splice(0)) p.el.remove()
    if (width !== measuredAt.w || height !== measuredAt.h) remeasure()
    played = { w: Math.round(width), h: Math.round(height) }
    accepted = { w: width, h: height }
    // With the stones the pill sheds its words and slims into a slab on the way down (Jan).
    const slimH = gems ? Math.round(Math.max(12, start.height * 0.4)) : start.height
    state = create({
      width,
      height,
      bricks: measured.map((m) => m.spec),
      paddle: {
        w: Math.max(120, Math.min(start.width, width * 0.32)),
        h: slimH,
      },
      // The slab keeps the pill's line above the bottom: its lift grows as it thins.
      params: { ...PARAMS, paddleLift: (PARAMS.paddleLift * start.height) / slimH },
    })
    state.paddle.x = Math.min(
      width - state.paddle.w / 2,
      Math.max(state.paddle.w / 2, start.left + start.width / 2)
    )
    const scatter = Math.random
    bricks = measured.map((m, i) => {
      const brick = el("div", "game__brick")
      // Each crack runs its own way.
      brick.style.setProperty("--crack", `${Math.round(95 + scatter() * 50)}deg`)
      brick.style.setProperty("--crack-at", `${Math.round(30 + scatter() * 40)}%`)
      const word = el("span", "game__word", m.text)
      word.setAttribute("style", m.font)
      brick.style.setProperty("--word-color", m.color)
      brick.append(word)
      const r = state.bricks[i]?.rect ?? m.spec.rect
      brick.style.width = `${r.w}px`
      brick.style.height = `${r.h}px`
      word.style.lineHeight = `${r.h}px`
      place(brick, r.x, r.y)
      field.append(brick)
      return brick
    })
    tiles = measured.map(() => ({
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      set: 0,
      setAt: -1,
      cracked: false,
      hitAge: 99,
      brokenAge: -1,
      seed: Math.random(),
      src: { x: 0, y: 0, w: 1, h: 1 },
      grow: { x: 0, y: 0 },
    }))
    drawText()
    gemColor = readColor(getComputedStyle(flood).backgroundColor)
    const size = crumbSize(state)
    stage.style.setProperty("--crumb", `${size}px`)
    stage.style.setProperty("--ball", `${ballRadius(state) * 2}px`)
    paddle.style.height = `${state.paddle.h}px`
    fall.y = start.top + start.height / 2
    fall.v = 0
    fall.landed = false
    const cx = start.left + start.width / 2
    const cy = start.top + start.height / 2
    splat = makeSplat(cx, cy, width, height, Math.floor(Math.random() * 2 ** 31), juice)
    flood.style.clipPath = `path("${splatPath(splat, 0, 0)}")`
    jelly = createJelly()
    rumble = createShake()
    stopUntil = 0
    combo = 0
    told = false
    past.length = 0
    world.style.transform = ""
    phase = "intro"
    began = performance.now()
    sound.play({ type: "flood", length: juice.floodMs / 1000 })
    stage.classList.remove("is-playing", "is-ended")
    for (const node of [ball, paddle, hud, hint]) node.hidden = false
    ball.hidden = true
    flood.style.opacity = "1"
    hud.hidden = true
    hint.hidden = true
    render()
  }

  /** The page has been laid out for another window since it was measured (a resize, then Start
   * over): its words and the pill are measured again where they stand now. */
  function remeasure(): void {
    const found = measureWords(options.targets)
    const pill = from.getBoundingClientRect()
    measuredAt = { w: width, h: height }
    // Nothing to measure (the cover is gone): the last measure stays.
    if (found.length > 0) measured = found
    if (pill.width > 0 && pill.height > 0) start = pill
  }

  /** A word sets into its brick: it pops, a little late or early, so a row does not tick. */
  function setBrick(i: number): void {
    const brick = bricks[i]
    if (!brick || brick.classList.contains("is-set")) return
    brick.classList.add("is-set")
    const tile = tiles[i]
    if (tile) tile.setAt = performance.now() + Math.random() * juice.setJitterMs
    brick.animate(SET_POP, {
      duration: juice.setPopMs,
      delay: Math.random() * juice.setJitterMs,
      easing: SPRING_EASE,
      fill: "backwards",
    })
  }

  function intro(now: number, dt: number): void {
    const t = now - began
    const k = Math.min(1, t / juice.floodMs)
    const seconds = t / 1000
    flood.style.clipPath = k >= 1 ? "none" : `path("${splatPath(splat, k, seconds)}")`
    if (t > juice.floodMs) {
      flood.style.opacity = String(Math.max(0, 1 - (t - juice.floodMs) / juice.floodFadeMs))
    }
    // A word sets into its brick when the paint reaches its middle: the front or a droplet.
    state.bricks.forEach((b, i) => {
      if (k >= 1 || covers(splat, b.rect.x + b.rect.w / 2, b.rect.y + b.rect.h / 2, k, seconds)) {
        setBrick(i)
      }
    })
    // The fall.
    if (t > juice.fallAfterMs && !fall.landed) {
      const floor = state.paddle.y
      fall.v += 2.4 * height * (dt / 1000)
      fall.y += fall.v * (dt / 1000)
      if (fall.y >= floor) {
        fall.y = floor
        // The landing kicks the jelly: harder the faster it fell.
        kick(jelly, Math.min(0.5, (juice.landDip * fall.v) / height), juice)
        fall.v = -fall.v * 0.32
        if (Math.abs(fall.v) < height * 0.12) {
          fall.v = 0
          fall.landed = true
        }
      }
    }
    if (fall.landed && t > juice.floodMs + juice.floodFadeMs) begin()
  }

  function begin(): void {
    phase = "play"
    said.playable = now()
    flood.style.opacity = "0"
    bricks.forEach((_, i) => setBrick(i))
    stage.classList.add("is-playing")
    ball.hidden = false
    hud.hidden = false
    hint.hidden = false
  }

  function input(): Input {
    if (options.bot) return { dir: 0, launch: true, target: aim(state) }
    const dir = keys.left === keys.right ? 0 : keys.left ? -1 : 1
    const result: Input = { dir, launch, target }
    launch = false
    return result
  }

  function onEvent(e: GameEvent): void {
    const unit = scaleOf(width, height)
    switch (e.type) {
      case "launch":
        hint.hidden = true
        if (!said.launched) {
          said.launched = true
          report?.("game_launch", {
            game: said.game,
            ...(said.launchBy ? { control: said.launchBy } : {}),
            waitMs: Math.round(now() - said.playable),
          })
        }
        if (!told) {
          told = true
          board.start?.()
        }
        break
      case "paddle":
        combo = 0
        kick(jelly, juice.hitDip, juice)
        paddleFlash.animate([{ opacity: 0.6 }, { opacity: 0 }], {
          duration: 220,
          easing: "ease-out",
        })
        sound.play({ type: "paddle", off: e.off })
        break
      case "hit": {
        const brick = bricks[e.brick]
        brick?.classList.add("is-cracked")
        const tile = tiles[e.brick]
        if (tile) {
          tile.cracked = true
          tile.hitAge = 0
          gems?.burst(tile.x + tile.w / 2, tile.y + tile.h / 2, Math.min(tile.w, tile.h) * 0.4, 4)
        }
        brick?.animate(WOBBLE, { duration: juice.wobbleMs, easing: "ease-out" })
        if (menu.shakes()) shake(rumble, juice.shakeBreak * unit * 0.5, juice.shakeMax * unit)
        sound.play({ type: "hit" })
        break
      }
      case "break":
        combo += 1
        said.combo = Math.max(said.combo, combo)
        shatter(e.brick)
        if (menu.shakes()) shake(rumble, juice.shakeBreak * unit, juice.shakeMax * unit)
        stopUntil = performance.now() + juice.hitStopMs
        sound.play({ type: "break", combo })
        break
      case "crumb": {
        const crumb = state.crumbs[e.crumb]
        const node = el("div", `game__crumb is-${crumb?.kind ?? "time"}`)
        field.append(node)
        crumbs[e.crumb] = node
        break
      }
      case "catch":
        sound.play({ type: "catch" })
        paddleFlash.animate([{ opacity: 0.8 }, { opacity: 0 }], {
          duration: 360,
          easing: "ease-out",
        })
        float(
          e.kind === "time" ? `–${state.params.timeBonus} ${words.seconds}` : words.wide,
          state.paddle.x,
          state.paddle.y - state.paddle.h
        )
        break
      case "miss":
        said.lost += 1
        report?.("game_ball_lost", {
          game: said.game,
          n: said.lost,
          atMs: Math.round(state.clock * 1000),
          broken: state.broken,
          freed: state.freed,
        })
        combo = 0
        if (menu.shakes()) shake(rumble, juice.shakeMiss * unit, juice.shakeMax * unit)
        sound.play({ type: "miss" })
        float(`+${state.params.missPenalty} ${words.seconds}`, state.paddle.x, height - 40)
        hint.hidden = false
        break
      case "win":
        finish("won")
        sound.play({ type: "win" })
        end(e.time)
        break
    }
  }

  /** The brick goes; its letters are free and float away. */
  function shatter(i: number): void {
    const brick = bricks[i]
    const m = measured[i]
    if (!brick || !m) return
    brick.classList.add("is-broken")
    const tile = tiles[i]
    if (tile) {
      tile.brokenAge = 0
      gems?.burst(tile.x + tile.w / 2, tile.y + tile.h / 2, Math.min(tile.w, tile.h) * 0.5, 10)
    }
    window.setTimeout(() => brick.remove(), 200)
    for (const letter of m.letters) {
      const node = el("span", "game__letter", letter.ch)
      node.setAttribute("style", m.font)
      node.style.setProperty("--word-color", m.color)
      field.append(node)
      // Where the letter stands now (the board may have been resized since it was measured).
      const r = state.bricks[i]?.rect
      const sx = r ? r.w / m.spec.rect.w : 1
      const sy = r ? r.h / m.spec.rect.h : 1
      const x = r ? r.x + (letter.x - m.spec.rect.x) * sx : letter.x
      const y = r ? r.y + (letter.y - m.spec.rect.y) * sy : letter.y
      // A combo throws them harder.
      const burst = 1 + Math.min(combo, juice.comboCap) * juice.comboBurst
      particles.push({
        el: node,
        x,
        y,
        vx: (Math.random() - 0.5) * 220 * burst,
        vy: -(140 + Math.random() * 200) * burst,
        turn: 0,
        spin: (Math.random() - 0.5) * 540 * burst,
        age: 0,
        life: 1.4 + Math.random() * 0.6,
      })
    }
    live.textContent = `${state.freed} / ${state.letters} ${words.freed}`
  }

  /** A short word that rises from a place and fades: a bonus, a penalty. */
  function float(text: string, x: number, y: number): void {
    const node = el("span", "game__float", text)
    // Its own `translate` is its rise (game.css), so the place goes in the transform.
    node.style.transform = `translate(${x}px, ${y}px)`
    field.append(node)
    window.setTimeout(() => node.remove(), 1200)
  }

  function moveParticles(dt: number): void {
    const s = dt / 1000
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      if (!p) continue
      p.age += s
      if (p.age > p.life) {
        p.el.remove()
        particles.splice(i, 1)
        continue
      }
      // Freed: they rise, slow down and fade.
      p.vy += -60 * s
      p.vx *= 1 - 0.8 * s
      p.x += p.vx * s
      p.y += p.vy * s
      p.turn += p.spin * s
      place(p.el, p.x, p.y, ` rotate(${p.turn}deg)`)
      p.el.style.opacity = String(1 - p.age / p.life)
    }
  }

  function render(dt = 0): void {
    const s = state
    const r = ballRadius(s)
    place(ball, s.ball.x - r, s.ball.y - r)
    // The pebble rolls the way it flies: its grain turns, its light stays (game.css).
    if (gems && !s.ball.stuck) {
      const dx = s.ball.x - lastBall.x
      const dy = s.ball.y - lastBall.y
      spin += ((Math.hypot(dx, dy) / Math.max(1, r)) * (dx >= 0 ? 1 : -1) * 180) / Math.PI
      ball.style.setProperty("--spin", `${spin.toFixed(1)}deg`)
    }
    lastBall = { x: s.ball.x, y: s.ball.y }
    // The trail: ghosts of where the ball was, only while it flies.
    if (s.ball.stuck || ball.hidden) past.length = 0
    else {
      past.unshift({ x: s.ball.x, y: s.ball.y })
      past.length = Math.min(past.length, juice.trail * juice.trailGap + 1)
    }
    trail.forEach((ghost, i) => {
      const at = past[(i + 1) * juice.trailGap]
      ghost.hidden = !at
      if (at) place(ghost, at.x - r, at.y - r)
    })
    const w = phase === "intro" ? lerpWidth() : paddleWidth(s)
    const y = phase === "intro" ? fall.y : s.paddle.y
    const k = phase === "intro" ? fallShare() : 1
    const h = start.height + (s.paddle.h - start.height) * k
    paddle.style.width = `${w}px`
    paddle.style.height = `${h}px`
    // The words go as it slims, before it lands.
    paddleLabel.style.opacity = s.paddle.h < start.height ? String(Math.max(0, 1 - k * 1.8)) : ""
    const pose = stepJelly(jelly, s.paddle.x, dt / 1000, { w, h, width }, juice)
    place(
      paddle,
      s.paddle.x - w / 2 + pose.dx,
      y - h / 2 + pose.dy,
      ` scale(${pose.sx.toFixed(4)}, ${pose.sy.toFixed(4)})`
    )
    // The label keeps its shape while the rubber stretches round it.
    paddleLabel.style.transform = `scale(${(1 / pose.sx).toFixed(4)}, ${(1 / pose.sy).toFixed(4)})`
    const off = stepShake(rumble, dt / 1000, juice.shakeDecay)
    const unit = scaleOf(width, height)
    if (gems) {
      // The tilt: the shake rocks the board in 3D, and the paddle leans the light a little.
      const k = dt > 0 ? 1000 / dt : 0
      const vx = ((off.x - lastOff.x) * k) / unit
      const vy = ((off.y - lastOff.y) * k) / unit
      lastOff = { x: off.x, y: off.y }
      // A slide of the paddle turns the view a touch, the way it went, and lets it come back:
      // enough to see the stones are solid, never enough to get in the way of the play.
      const slide = dt > 0 ? (s.paddle.x - lastPaddle) / Math.max(1, width) / (dt / 1000) : 0
      lastPaddle = s.paddle.x
      paddleLean +=
        (Math.max(-0.1, Math.min(0.1, slide * 0.06)) - paddleLean) * Math.min(1, (dt / 1000) * 6)
      // The shakes setting covers the lean too: off, the board stays level.
      const lean = menu.shakes() ? paddleLean + (s.paddle.x / Math.max(1, width) - 0.5) * 0.05 : 0
      const goal = {
        x: (off.x / unit) * 22 + vx * 0.25 + lean,
        y: (off.y / unit) * 22 + vy * 0.25,
      }
      const ease = Math.min(1, (dt / 1000) * 18)
      tilt.x += (goal.x - tilt.x) * ease
      tilt.y += (goal.y - tilt.y) * ease
      // The ball and the paddle stay flat; the stones' board leans (gems.ts, `u_board`).
      world.style.transform =
        off.x || off.y ? `translate(${off.x.toFixed(2)}px, ${off.y.toFixed(2)}px)` : ""
      drawGems(dt)
    } else {
      world.style.transform =
        off.x || off.y ? `translate(${off.x.toFixed(2)}px, ${off.y.toFixed(2)}px)` : ""
    }
    const size = crumbSize(s)
    s.crumbs.forEach((c, i) => {
      const node = crumbs[i]
      if (!node) return
      if (!c.alive) {
        node.remove()
        crumbs[i] = undefined
        return
      }
      place(node, c.x - size / 2, c.y - size / 2)
    })
    clock.textContent = `${formatTime(timeOf(s))} ${words.seconds}`
    freed.textContent = `${s.freed} / ${s.letters} ${words.freed}`
  }

  /** The words, drawn once into a picture the stones look through (text-layer.ts). */
  let textTurn = 0
  function drawText(): void {
    if (!gems) return
    const turn = ++textTurn
    // Each word in its slot at the size it was measured, once: the stones map their own size,
    // however the board is resized, onto it (gems.ts, `v_srcScale`).
    const layerWords = measured.map((m) => ({ text: m.text, font: m.font, rect: m.spec.rect }))
    const w = 1024
    const { slots, height: h } = pack(layerWords, w)
    // Within the GPU's largest texture, or the words would be blank in both places.
    const dpr = Math.min(2, window.devicePixelRatio || 1, gems.maxTexture / w, gems.maxTexture / h)
    slots.forEach((slot, i) => {
      const tile = tiles[i]
      if (tile) tile.src = slot
    })
    void textLayer(layerWords, slots, w, h, dpr).then((image) => {
      if (!image || turn !== textTurn || !gems) return
      gems.setText(image, w, h)
      stage.classList.add("has-gem-text")
    })
  }

  /** The stones where their words stand now: a pop, a wobble and the shake included. */
  function drawGems(dt: number): void {
    if (!gems) return
    const now = performance.now()
    const s = dt / 1000
    tiles.forEach((t, i) => {
      const node = bricks[i]
      if (t.brokenAge >= 0) t.brokenAge += s
      t.hitAge += s
      t.set = t.setAt < 0 ? 0 : Math.min(1, Math.max(0, (now - t.setAt) / 160))
      if (!node || !node.isConnected || t.set <= 0) return
      const r = toBoard(node.getBoundingClientRect())
      // The stone sits a little proud of the word: taller than the CSS block, a touch wider.
      const iy = Math.min(4, Math.max(0.5, r.height * 0.03))
      // Small words stand close together, so their stones keep inside their boxes.
      const ix = r.height > 40 ? -Math.min(8, r.height * 0.1) : 1.5
      t.x = r.left + ix
      t.y = r.top + iy
      t.w = r.width - ix * 2
      t.h = r.height - iy * 2
      t.grow = { x: -ix, y: -iy }
    })
    // The board leans about 5 degrees at most from a slide, a little more in a hard shake.
    const board = { x: tilt.x * 0.8, y: -tilt.y * 0.8 }
    gems.draw({ tiles, tilt, board, color: gemColor, time: now / 1000, dt: s })
  }

  /** The pill's width shrinks to the paddle's on the way down. */
  function lerpWidth(): number {
    return start.width + (state.paddle.w - start.width) * fallShare()
  }

  /** How far down the pill has fallen, 0 at the press to 1 on the floor. */
  function fallShare(): number {
    const from = start.top + start.height / 2
    return Math.min(1, Math.max(0, (fall.y - from) / Math.max(1, state.paddle.y - from)))
  }

  function tick(now: number): void {
    // Counted beside the loop: one class per game, never a report per frame.
    if (phase === "play" && !held()) countFrame(said.frames, now - (last || now))
    if (!said.shown) {
      said.shown = true
      report?.("game_start", {
        game: said.game,
        from: said.from,
        // A frame's time is where the frame began, which can be before the press it follows.
        loadMs: Math.max(0, Math.round(now - said.pressedAt)),
        render: gems ? "gems" : "css",
        why,
        bricks: measured.length,
      })
    }
    const dt = Math.min(100, now - (last || now))
    last = now
    // Nothing moves behind a card or the open menu: the frame is not drawn, so the card's entrance
    // and the menu's unfolding have the phone to themselves (Jan, 20 Dec 2026). The loop goes on.
    if (still()) {
      // The trail is the ball's motion; still, it would stand beside the ball like a second one.
      if (past.length) {
        past.length = 0
        for (const ghost of trail) ghost.hidden = true
      }
      frame = requestAnimationFrame(tick)
      return
    }
    if (phase === "intro") intro(now, dt)
    else if (phase === "play" && now >= stopUntil && !held()) {
      for (const e of step(state, dt / 1000, input())) onEvent(e)
    }
    moveParticles(dt)
    render(dt)
    frame = requestAnimationFrame(tick)
  }

  async function end(time: number): Promise<void> {
    phase = "end"
    ball.hidden = true
    hint.hidden = true
    const ms = Math.round(time * 1000)
    // The clock alone, without the penalties and bonuses: what the shared board checks.
    const play = Math.round(state.clock * 1000)
    const size = { ...played }
    const screen = screenOf(size.w)
    const timeText = `${formatTime(time)} ${words.seconds}`
    live.textContent = `${words.won}. ${words.yourTime}: ${timeText}`
    // The board is read while the last letters fly, so the card opens with it in place.
    const read: Promise<Standing> = board.around
      ? board.around(screen, ms)
      : board.top(screen).then((entries) => ({ entries }))
    await new Promise((done) => window.setTimeout(done, 700))
    stage.classList.add("is-ended")
    // Three groups (#466): the result, the board with the player's row in it, the ways out.
    card = el("section", "game__card")
    card.setAttribute("aria-labelledby", "game-won")
    const head = el("header", "game__head")
    const title = el("h2", "game__won", words.won)
    title.id = "game-won"
    const result = el("p", "game__result")
    result.append(
      el("span", "game__result-label", words.yourTime),
      el("span", "game__result-time", timeText)
    )
    head.append(title, result)

    const list = el("ol", "game__board")
    // Under the list, what belongs to saving: before, what it does and the box; after, the line
    // that says it was done, and Remove.
    const under = el("div", "game__under")
    // The note under the tabs, for this game's board: whose times, or where they are kept.
    let ownNote = words.boardNote
    // The two boards as tabs; this game's is shown first, with the player's row in it.
    const {
      section: standings,
      note,
      tabs,
    } = twoBoards(screen, "game-board", {
      nodes: [list, under],
      note: () => ownNote,
    })
    const say = (text: string): void => {
      ownNote = text
      if (tabs.shown() === screen) note.textContent = text
    }
    const tell = (): void => say(board.shared?.() === false ? words.boardLocal : words.boardNote)

    // The player's row: one control, the field and the button joined to it, standing where the
    // time would take its place.
    const mine = el("li", "game__entry is-mine is-open")
    const form = el("form", "game__name")
    const nameInput = el("input", "game__input")
    nameInput.name = "name"
    nameInput.maxLength = NAME_MAX
    nameInput.placeholder = words.namePlaceholder
    nameInput.setAttribute("autocomplete", "nickname")
    nameInput.setAttribute("aria-label", words.name)
    nameInput.required = true
    const save = el("button", "game__name-save", words.saveShort)
    save.type = "submit"
    form.append(nameInput, save)
    mine.append(form, el("span", "game__entry-time", timeText))
    // What saving does, said before it is done (#453); a reader hears it as the field's description.
    const nameNote = el("p", "game__name-note", words.nameNote)
    nameNote.id = "game-name-note"
    nameInput.setAttribute("aria-describedby", nameNote.id)
    // Off by default. On, the name is masked here, before anything is sent (`maskName`).
    const initial = el("label", "game__initial")
    const initialBox = el("input", "game__initial-box")
    initialBox.type = "checkbox"
    initialBox.name = "initial"
    initial.append(initialBox, el("span", "game__initial-text", words.nameInitial))
    const status = el("p", "game__status")
    const statusText = el("span", "game__status-text", words.savedNote)
    const remove = el("button", "game__remove", words.remove)
    remove.type = "button"
    status.append(statusText)
    if (board.remove) status.append(remove)

    const actions = el("div", "game__actions")
    const again = el("button", "ui-pill is-quiet game__again", words.again)
    again.type = "button"
    const back = el("button", "game__back", words.back)
    back.type = "button"
    actions.append(again, back)
    card.append(head, standings, actions)
    stage.append(card)

    const row = entryRow
    /** A row after the ten: its place over every time on the board when the board knows it
     *  (`data-place`, drawn by game.css), else a dash. */
    const outside = (node: HTMLElement, out: boolean, place: number | undefined): void => {
      node.classList.toggle("is-out", out)
      if (out && place !== undefined && place > BOARD_SIZE) node.dataset.place = String(place)
      else delete node.dataset.place
    }
    /** The board as it stands, without this time, and the place the time would take on it. */
    let others: Standing = { entries: [] }
    /** Before saving: the board with the player's row where the time would go (the rule of
     *  `insert`), the rows after it numbered as they will be. The row's node is never taken out,
     *  so the field keeps its focus, its text and its caret when the board arrives around it. */
    const drawOpen = (): void => {
      const { entries } = others
      const at = placeOf(entries, ms)
      for (const node of [...list.children]) if (node !== mine) node.remove()
      if (mine.parentNode !== list) list.append(mine)
      outside(mine, at === -1, others.place)
      mine.before(...entries.slice(0, at === -1 ? BOARD_SIZE : at).map((e) => row(e)))
      if (at !== -1) mine.after(...entries.slice(at, BOARD_SIZE - 1).map((e) => row(e)))
    }
    /** After saving: the answer's board, the player's row a row like the others, marked. */
    const drawSaved = (answer: Added, name: string): void => {
      const { entries, rank, place } = answer
      const rows = entries.map((e, i) => row(e, i === rank ? "game__entry is-mine" : undefined))
      if (rank === -1) {
        const node = row({ name, ms, at: "" }, "game__entry is-mine")
        outside(node, true, place)
        rows.push(node)
      }
      list.replaceChildren(...rows)
    }
    const showUnder = (done: boolean): void =>
      under.replaceChildren(...(done ? [status] : [nameNote, initial]))
    /** The field, its button and the box: off while a save is in flight. */
    const lock = (on: boolean): void => {
      nameInput.disabled = save.disabled = initialBox.disabled = on
    }
    /** The button waits for a name. */
    const ready = (): void => {
      save.disabled = nameInput.disabled || !cleanName(nameInput.value)
    }
    nameInput.addEventListener("input", ready)
    drawOpen()
    showUnder(false)

    // The card works at once; the board fills in when it arrives, unless a save answered first.
    let saved = false
    // What became of the time: each save and each removal says its own here (#466); skipped is
    // said when the player plays again or leaves, only if nothing was. The name itself is never
    // said; whether it went as its first letter is.
    const keeping = { game: said.game, said: false, refusedName: false, initial: false }
    pending = keeping
    initialBox.addEventListener("change", () => {
      keeping.initial = initialBox.checked
    })
    const kept = (
      result: "saved" | "local" | "refused" | "failed" | "removed",
      rank = -1
    ): void => {
      keeping.said = true
      report?.("game_save", {
        game: keeping.game,
        result,
        place: rank >= 0 ? rank + 1 : 0,
        initial: keeping.initial,
      })
    }
    form.addEventListener("submit", async (event) => {
      event.preventDefault()
      if (saved || nameInput.disabled) return
      keeping.initial = initialBox.checked
      const name = keeping.initial ? maskName(nameInput.value) : cleanName(nameInput.value)
      if (!name) return
      lock(true)
      const answer = await board
        .add({
          name,
          ms,
          play,
          w: size.w,
          h: size.h,
          at: new Date().toISOString(),
        })
        .catch((error: unknown) => {
          kept("failed")
          throw error
        })
      const { rank, refused } = answer
      if (refused === "name") {
        // Another name may pass: the time is still the player's to save, at the place it had.
        keeping.refusedName = true
        others = { ...others, entries: answer.entries }
        drawOpen()
        tell()
        nameNote.textContent = words.nameRefused
        lock(false)
        ready()
        nameInput.select()
        return
      }
      if (refused === "time") kept("refused", rank)
      else kept(board.shared?.() === true ? "saved" : "local", rank)
      forget()
      saved = true
      drawSaved(answer, name)
      tell()
      if (refused === "time") say(words.timeRefused)
      statusText.textContent = words.savedNote
      remove.disabled = false
      showUnder(true)
      live.textContent = words.savedNote
      again.focus()
    })
    // Remove: the time comes off the board and the card is as it was before saving, the name
    // still in the field, so it can be saved again.
    remove.addEventListener("click", async () => {
      if (!saved || remove.disabled) return
      remove.disabled = true
      const after = await (board.remove?.() ?? Promise.resolve(null)).catch(() => null)
      if (!after) {
        statusText.textContent = words.removeFailed
        remove.disabled = false
        remove.focus()
        return
      }
      forget()
      kept("removed")
      saved = false
      others = after
      list.replaceChildren(mine)
      drawOpen()
      tell()
      nameNote.textContent = words.nameNote
      showUnder(false)
      lock(false)
      ready()
      live.textContent = words.removed
      nameInput.focus()
    })
    again.addEventListener("click", restart)
    back.addEventListener("click", () => leave("back"))
    if (options.bot) {
      nameInput.value = "Bot"
    }
    ready()
    // A key still held from the play repeats into the field it lands in: its repeats are dropped
    // until a key is pressed afresh.
    let fresh = false
    nameInput.addEventListener("keydown", (event) => {
      if (!event.repeat) fresh = true
      else if (!fresh) event.preventDefault()
    })
    nameInput.focus({ preventScroll: true })
    void read.then((answer) => {
      if (saved) return
      others = answer
      drawOpen()
      tell()
    })
  }

  /** The boards as last read, for the cards' tabs. The menu reads afresh each time it opens. */
  let cached: Partial<Record<Screen, Promise<Entry[]>>> = {}
  const readTop = (s: Screen): Promise<Entry[]> =>
    (cached[s] ??= board.top(s).catch((): Entry[] => []))
  const forget = (): void => {
    cached = {}
  }

  /** A row of a board: the place (drawn by game.css), the name and the time. */
  function entryRow(e: Entry, className = "game__entry"): HTMLLIElement {
    const node = el("li", className)
    node.append(
      el("span", "game__entry-name", e.name),
      el("span", "game__entry-time", `${formatTime(e.ms / 1000)} ${words.seconds}`)
    )
    return node
  }

  /**
   * Both boards, as tabs (standings.ts), the one of `own` screen shown first. A board is read when
   * it is first shown. `drawn` is the end card's own board: its nodes and its note are the card's,
   * drawn and told by it.
   */
  function twoBoards(
    own: Screen,
    prefix: string,
    drawn?: { nodes: Node[]; note: () => string }
  ): { section: HTMLElement; note: HTMLElement; tabs: BoardTabs } {
    const section = el("section", "game__standings")
    section.setAttribute("aria-label", words.board)
    const head = el("div", "game__standings-head")
    const note = el("p", "game__note")
    const lists = {} as Record<Screen, HTMLOListElement>
    const read = new Set<Screen>()
    const noteOf = (s: Screen): string => {
      if (drawn && s === own) return drawn.note()
      if (board.shared?.() === false) return words.boardLocal
      if (s === own) return words.boardNote
      return s === "narrow" ? words.boardOtherNarrow : words.boardOtherWide
    }
    const tabs = boardTabs(
      own,
      words,
      (s) => {
        note.textContent = noteOf(s)
        if ((drawn && s === own) || read.has(s)) return
        read.add(s)
        void readTop(s).then((entries) => {
          lists[s].replaceChildren(
            ...(entries.length
              ? entries.map((e) => entryRow(e))
              : [el("li", "game__entry is-empty", words.empty)])
          )
          if (tabs.shown() === s) note.textContent = noteOf(s)
        })
      },
      prefix
    )
    for (const s of SCREENS) {
      if (drawn && s === own) {
        tabs.panels[s].append(...drawn.nodes)
        continue
      }
      lists[s] = el("ol", "game__board")
      tabs.panels[s].append(lists[s])
    }
    head.append(tabs.tabs, note)
    section.append(head, tabs.panels.narrow, tabs.panels.wide)
    tabs.show(own)
    return { section, note, tabs }
  }

  /** The board the menu opens: the end card itself once the game has ended; before that, a card
   *  of its own with both boards, no name to give, and the way back. The play waits while it is
   *  open. */
  async function openBoard(): Promise<void> {
    if (card) {
      card.querySelector<HTMLElement>('.game__tab[aria-selected="true"]')?.focus({
        preventScroll: true,
      })
      return
    }
    if (viewCard || opening) return
    // Opened whole: the card waits a moment for its board, so it does not grow while it enters.
    // The play waits meanwhile.
    opening = true
    release()
    stage.classList.add("is-paused")
    const own = screenOf(played.w)
    await Promise.race([readTop(own), new Promise((done) => window.setTimeout(done, 400))])
    opening = false
    if (viewCard || card || !stage.isConnected || phase === "end") {
      stage.classList.toggle("is-paused", menu.isOpen() || asking || viewCard !== undefined)
      return
    }
    const view = el("section", "game__card is-view")
    view.setAttribute("aria-labelledby", "game-view-title")
    const head = el("header", "game__head")
    const title = el("h2", "game__won", words.board)
    title.id = "game-view-title"
    head.append(title)
    const { section, tabs } = twoBoards(own, "game-view")
    const actions = el("div", "game__actions")
    const close = el("button", "ui-pill is-quiet game__close", words.boardClose)
    close.type = "button"
    close.addEventListener("click", closeBoard)
    actions.append(close)
    view.append(head, section, actions)
    viewCard = view
    stage.append(view)
    stage.classList.add("is-paused")
    tabs.current().focus({ preventScroll: true })
  }

  function closeBoard(): void {
    if (!viewCard) return
    viewCard.remove()
    viewCard = undefined
    stage.classList.toggle("is-paused", menu.isOpen() || asking)
    stage.focus({ preventScroll: true })
  }

  /** The game ended: won, left by the player, or the page was hidden under it (once a game).
   *  A game not yet on screen (`game_start` waits for its first frame, and a hidden page draws
   *  none) has not ended: it says nothing, and if the page is shown again it starts then. */
  function finish(outcome: "won" | "left" | "hidden"): void {
    if (!said.shown || said.ended || (outcome === "hidden" && said.hidden)) return
    if (outcome === "hidden") said.hidden = true
    else said.ended = true
    const control = said.controls.most(now())
    const fps = fpsClass(said.frames)
    report?.("game_end", {
      game: said.game,
      outcome,
      // Whole seconds: never equal to a time on the board, so never joined to a name.
      playMs: wholeSecondsMs(state.clock),
      scoreMs: wholeSecondsMs(timeOf(state)),
      lost: said.lost,
      bricks: state.bricks.length,
      broken: state.broken,
      freed: state.freed,
      ...(control ? { control } : {}),
      switches: said.controls.switches,
      menus: said.menus,
      combo: said.combo,
      ...(fps ? { fps } : {}),
      render: gems ? "gems" : "css",
    })
  }

  /** The time of the game that ended, not yet saved. */
  let pending: { game: number; said: boolean; refusedName: boolean; initial: boolean } | undefined
  /** The game is over for the player: unless it was won, it was left; a time not saved, skipped. */
  function done(): void {
    if (phase !== "end") finish("left")
    else if (pending && !pending.said) {
      pending.said = true
      report?.("game_save", {
        game: pending.game,
        result: pending.refusedName ? "refused" : "skipped",
        place: 0,
        initial: pending.initial,
      })
    }
    pending = undefined
  }

  /** The player used a control: the first move, and another control than before. */
  function use(control: Control | undefined, moves: boolean): void {
    if (options.bot || !control) return
    const at = now()
    if (said.controls.take(control, at) === "switch") {
      report?.("game_control", { game: said.game, to: control, n: said.controls.switches })
    }
    if (moves && !said.moved) {
      said.moved = true
      report?.("game_move", { game: said.game, control, waitMs: Math.round(at - said.playable) })
    }
  }

  function restart(): void {
    done()
    closeBoard()
    closeNotice()
    unfit()
    card?.remove()
    card = undefined
    width = window.innerWidth
    height = window.innerHeight
    build()
    stage.focus({ preventScroll: true })
  }

  // Input.
  const onPointer = (event: PointerEvent): void => {
    // The mouse steers again: its cursor is shown (the keys hide it, see `onKey`).
    if (event.pointerType === "mouse") stage.classList.remove("is-keyed")
    if (phase !== "play" || held()) return
    target = toBoardX(event.clientX)
    use(controlOf(event.pointerType), true)
  }
  const onDown = (event: PointerEvent): void => {
    sound.wake()
    if (menu.contains(event.target)) return
    // A press outside the open menu folds it, and launches nothing; so does one outside the board.
    if (menu.isOpen()) {
      menu.close()
      return
    }
    if (viewCard) {
      if (!viewCard.contains(event.target as Node)) closeBoard()
      return
    }
    if (phase !== "play" || asking || (event.target as HTMLElement).closest(".game__card")) return
    target = toBoardX(event.clientX)
    launch = true
    said.launchBy = controlOf(event.pointerType)
    use(said.launchBy, true)
  }
  const onKey = (event: KeyboardEvent, down: boolean): void => {
    if (down) sound.wake()
    if (event.key === "Escape" && down) {
      event.preventDefault()
      // Escape answers the resize notice first (play on), folds the menu next, then leaves.
      if (asking) resume()
      else if (menu.isOpen()) menu.close()
      else if (viewCard) closeBoard()
      else leave("escape")
      return
    }
    // The notice keeps Tab between its two buttons.
    if (asking && down && event.key === "Tab") {
      event.preventDefault()
      const next = document.activeElement === restartButton ? resumeButton : restartButton
      next.focus({ preventScroll: true })
      return
    }
    // A key let go always lets go, whatever the phase: else a key held across the end stays held.
    if (!down) {
      if (LEFT.has(event.key)) keys.left = false
      else if (RIGHT.has(event.key)) keys.right = false
      return
    }
    // Keys on the menu's buttons are the menu's: Space and Enter press them, never launch.
    if (menu.contains(event.target)) return
    if (phase !== "play" || held()) return
    if (LEFT.has(event.key)) {
      keys.left = down
      target = undefined
      stage.classList.add("is-keyed")
      event.preventDefault()
      use("keys", true)
    } else if (RIGHT.has(event.key)) {
      keys.right = down
      target = undefined
      stage.classList.add("is-keyed")
      event.preventDefault()
      use("keys", true)
    } else if (down && (event.key === " " || event.key === "ArrowUp")) {
      launch = true
      event.preventDefault()
      said.launchBy = "keys"
      use("keys", false)
    }
  }
  /** Nothing held: a new game, or the page lost the keyboard (another window, a hidden tab). */
  function release(): void {
    keys.left = keys.right = false
    launch = false
  }
  const onHidden = (): void => {
    if (!document.hidden) return
    release()
    // Heard before the measuring sends its last batch (it listens on `window`, after this).
    if (phase !== "end") finish("hidden")
  }
  const keydown = (event: KeyboardEvent): void => onKey(event, true)
  const keyup = (event: KeyboardEvent): void => onKey(event, false)
  const onResize = (): void => {
    // Still, the loop draws nothing: the resized view is drawn once here, after the change below.
    queueMicrotask(() => {
      if (still()) render()
    })
    const w = window.innerWidth
    const h = window.innerHeight
    // Before the play the board is simply the window: it follows it.
    if (phase === "intro" && !fit.on) {
      if (w === width && h === height) return
      rescale(state, w, h)
      width = w
      height = h
      played = { w: Math.round(w), h: Math.round(h) }
      accepted = { w, h }
      state.bricks.forEach((b, i) => {
        const node = bricks[i]
        if (!node) return
        node.style.width = `${b.rect.w}px`
        node.style.height = `${b.rect.h}px`
        place(node, b.rect.x, b.rect.y)
      })
      fall.y = Math.min(fall.y, state.paddle.y)
      return
    }
    // Once it is played, the board keeps its size and shape, so a time stays a time of that
    // board (ADR 0024): it is drawn whole in the new window. A small change (a browser's bar) is
    // only fitted; a larger one, or one across the narrow and wide line, pauses and asks.
    if (w === width && h === height) {
      unfit()
      if (asking) resume()
      accepted = { w, h }
      return
    }
    fitTo(w, h)
    if (phase === "play" && asksOnResize(accepted, { w, h })) ask()
  }

  /** Draws the board whole and centred in a window of `w` by `h`. */
  function fitTo(w: number, h: number): void {
    const s = Math.min(w / width, h / height)
    fit = { on: true, s, x: (w - width * s) / 2, y: (h - height * s) / 2 }
    stage.classList.add("is-fitted")
    stage.style.width = `${width}px`
    stage.style.height = `${height}px`
    stage.style.transform = `translate(${fit.x}px, ${fit.y}px) scale(${s})`
    bars.hidden = false
  }

  function unfit(): void {
    accepted = { w: width, h: height }
    if (!fit.on) return
    fit = { on: false, s: 1, x: 0, y: 0 }
    stage.classList.remove("is-fitted")
    stage.style.width = stage.style.height = stage.style.transform = ""
    bars.hidden = true
  }

  /** A point of the window on the board. */
  const toBoardX = (x: number): number => (x - fit.x) / fit.s
  function toBoard(r: DOMRect): { left: number; top: number; width: number; height: number } {
    return {
      left: (r.left - fit.x) / fit.s,
      top: (r.top - fit.y) / fit.s,
      width: r.width / fit.s,
      height: r.height / fit.s,
    }
  }

  /** The view does not change: the play waits behind the menu or the board it opened, or the game
   *  has ended under its card and the last freed letters have flown. Before the play (the flood,
   *  the fall) the frames are drawn whatever is open. */
  const still = (): boolean =>
    phase !== "intro" &&
    (menu.isOpen() ||
      opening ||
      viewCard !== undefined ||
      (phase === "end" && card !== undefined && particles.length === 0))

  /** The play waits: the menu is open, the board it opened, or the resize notice. */
  const held = (): boolean => menu.isOpen() || asking || opening || viewCard !== undefined

  function ask(): void {
    if (asking) return
    asking = true
    release()
    menu.close()
    stage.classList.add("is-paused")
    // Modal: the game behind it is out of reach until the player answers.
    stage.inert = true
    notice.hidden = false
    resumeButton.focus({ preventScroll: true })
  }

  function closeNotice(): void {
    if (!asking) return
    asking = false
    notice.hidden = true
    stage.inert = false
    stage.classList.toggle("is-paused", menu.isOpen() || viewCard !== undefined)
  }

  /** Play on, between the bars, in the window as it is now. */
  function resume(): void {
    accepted = { w: window.innerWidth, h: window.innerHeight }
    closeNotice()
    stage.focus({ preventScroll: true })
  }

  function leave(via: Via = "other"): void {
    const after = phase === "end" ? "end" : "play"
    done()
    // Left before its first frame: no start was said, so no exit is.
    if (said.shown) report?.("game_exit", { game: said.game, via, after })
    cancelAnimationFrame(frame)
    sound.close()
    released = true
    gems?.destroy()
    stage.removeEventListener("pointermove", onPointer)
    stage.removeEventListener("pointerdown", onDown)
    document.removeEventListener("keydown", keydown)
    document.removeEventListener("keyup", keyup)
    window.removeEventListener("resize", onResize)
    window.removeEventListener("blur", release)
    document.removeEventListener("visibilitychange", onHidden)
    stage.remove()
    bars.remove()
    notice.remove()
    root.classList.remove("is-gaming")
    for (const node of hide) node.style.visibility = ""
    if (from.isConnected && from.checkVisibility?.()) from.focus({ preventScroll: true })
    options.onLeave?.()
  }

  stage.addEventListener("pointermove", onPointer)
  stage.addEventListener("pointerdown", onDown)
  // Between the bars the pointer still steers.
  bars.addEventListener("pointermove", onPointer)
  bars.addEventListener("pointerdown", onDown)
  restartButton.addEventListener("click", restart)
  resumeButton.addEventListener("click", resume)
  document.addEventListener("keydown", keydown)
  document.addEventListener("keyup", keyup)
  window.addEventListener("resize", onResize)
  window.addEventListener("blur", release)
  document.addEventListener("visibilitychange", onHidden)

  if (!document.querySelector("style[data-game]")) {
    const style = document.createElement("style")
    style.dataset.game = ""
    style.textContent = gameCss
    document.head.append(style)
  }
  document.body.append(bars, stage, notice)
  build()
  root.classList.add("is-gaming")
  for (const node of hide) node.style.visibility = "hidden"
  stage.focus({ preventScroll: true })
  frame = requestAnimationFrame(tick)
  return { leave: () => leave() }
}
