// The game's menu (#317): the site's blob in its compact draft (`ui-blob is-compact is-down`,
// strm-ui). Folded, one round button with a hamburger in the top corner, clear of the paddle;
// unfolded, the blob as on the rest of the site: a grid of four (the board, the settings, again,
// leave), under it the quiet strip of settings (sound, shakes, theme). The board is not in the
// menu: its cell opens the card the game ends on, with both boards (Jan, 20 Dec 2026).
//
// The game asks `isOpen()` and pauses while it is. Built by the game on the press, like the rest
// of its markup; the words come from the page with the game's other words.

import type { Theme } from "../../lib/prefs"
import type { UsageReport } from "../../lib/usage.ts"

export interface MenuWords {
  menu: string
  menuBoard: string
  menuSettings: string
  menuAgain: string
  menuLeave: string
  menuSound: string
  menuShakes: string
  menuTheme: string
  menuOn: string
  menuOff: string
  menuSystem: string
  menuLight: string
  menuDark: string
}

/** The part of the reader's preferences the menu reads and writes (lib/prefs.ts). */
export interface MenuPrefs {
  sound(): boolean
  setSound(on: boolean): void
  theme(): Theme | null
  setTheme(theme: Theme | null): void
  /** False with reduced motion: the shakes start off. Absent: they start on. */
  motionAllowed?(): boolean
}

export interface MenuOptions {
  words: MenuWords
  /** Opens the board's card (the menu has folded first). */
  board(): void
  prefs?: MenuPrefs | undefined
  /** Where the shakes setting is kept. */
  storage?: Pick<Storage, "getItem" | "setItem"> | undefined
  again(): void
  leave(): void
  /** Told when the menu opens or folds. */
  onToggle?(open: boolean): void
  /** Told what happened, for the site's own measuring (ADR 0022). Absent: nothing is measured. */
  report?: UsageReport | undefined
}

export interface GameMenu {
  root: HTMLElement
  isOpen(): boolean
  close(): void
  /** Whether the stage may shake: the reader's setting, or on unless motion is reduced. */
  shakes(): boolean
  contains(node: EventTarget | null): boolean
}

export const SHAKES_KEY = "strm-play-shakes"

/** The shakes as a game starts: the player's own choice, and without one the reader's motion. */
export function shakesAtFirst(kept: string | null | undefined, motionAllowed: boolean): boolean {
  if (kept === "0") return false
  if (kept === "1") return true
  return motionAllowed
}

/** The theme steps through the system's, light, dark: the blob's order (parts/blob.ts). */
export function nextTheme(theme: Theme | null): Theme | null {
  if (theme === null) return "light"
  return theme === "light" ? "dark" : null
}

const make = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  text?: string
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

const DOTS =
  '<svg viewBox="0 0 13 3"><circle cx="1.5" cy="1.5" r="1.25"/><circle cx="6.5" cy="1.5" r="1.25"/><circle cx="11.5" cy="1.5" r="1.25"/></svg>'

/** A cell of the grid: its word, and a mark at its end. */
function cell(word: string, mark: string, more = false): HTMLButtonElement {
  const button = make("button", more ? "ui-blob__more" : "")
  button.type = "button"
  const end = make("span", "ui-blob__mark")
  end.setAttribute("aria-hidden", "true")
  if (mark === "dots") {
    end.classList.add("ui-blob__dots")
    end.innerHTML = DOTS
  } else end.textContent = mark
  button.append(make("span", "", word), end)
  return button
}

/** A setting of the strip: its name and the values it steps through, one shown. */
function setting(
  name: string,
  values: [string, string][]
): { button: HTMLButtonElement; show(value: string): void } {
  const button = make("button")
  button.type = "button"
  const value = make("span", "ui-blob__value")
  for (const [key, word] of values) {
    const option = make("span", "", word)
    option.dataset.v = key
    value.append(option)
  }
  button.append(make("span", "", name), value)
  return {
    button,
    show(current) {
      for (const option of value.children) {
        option.classList.toggle("is-on", (option as HTMLElement).dataset.v === current)
      }
    },
  }
}

export function gameMenu(options: MenuOptions): GameMenu {
  const { words, prefs, storage, report } = options
  const root = make("nav", "game__menu")
  root.setAttribute("aria-label", words.menu)
  const blob = make("div", "ui-blob is-compact is-down")
  const menu = make("div", "ui-blob__menu")
  menu.id = "game-menu"
  menu.inert = true
  const clip = make("div", "ui-blob__menu-clip")
  const grid = make("div", "ui-blob__grid")
  // Two rows, like the blob elsewhere: the board and again, leave and the settings.
  const boardCell = cell(words.menuBoard, "↑")
  boardCell.classList.add("game__menu-fastest")
  const settingsCell = cell(words.menuSettings, "dots", true)
  settingsCell.setAttribute("aria-controls", "game-menu-settings")
  const againCell = cell(words.menuAgain, "→")
  const leaveCell = cell(words.menuLeave, "←")
  grid.append(boardCell, againCell, leaveCell, settingsCell)

  const settings = make("div", "ui-blob__settings")
  settings.id = "game-menu-settings"
  settings.inert = true
  const settingsClip = make("div", "ui-blob__settings-clip")
  const strip = make("div", "ui-blob__strip")
  const sound = setting(words.menuSound, [
    ["on", words.menuOn],
    ["off", words.menuOff],
  ])
  const shaking = setting(words.menuShakes, [
    ["on", words.menuOn],
    ["off", words.menuOff],
  ])
  const theme = setting(words.menuTheme, [
    ["system", words.menuSystem],
    ["light", words.menuLight],
    ["dark", words.menuDark],
  ])
  if (prefs) strip.append(sound.button)
  strip.append(shaking.button)
  if (prefs) strip.append(theme.button)
  settingsClip.append(strip)
  settings.append(settingsClip)
  clip.append(grid, settings)
  menu.append(clip)

  const title = make("button", "ui-blob__title")
  title.type = "button"
  title.setAttribute("aria-controls", menu.id)
  title.setAttribute("aria-expanded", "false")
  title.setAttribute("aria-label", words.menu)
  const burger = make("span", "ui-blob__burger")
  burger.setAttribute("aria-hidden", "true")
  burger.append(make("i"), make("i"), make("i"))
  const stops = make("span", "ui-blob__stops")
  const stop = make("span", "ui-blob__stop is-current")
  stop.append(make("span", "ui-blob__label", words.menu))
  stops.append(stop)
  title.append(burger, stops)
  // The title first: it opens downwards (`is-down`), so the order on screen is the order of focus.
  blob.append(title, menu)
  root.append(blob)

  let open = false
  let kept: string | null | undefined
  try {
    kept = storage?.getItem(SHAKES_KEY)
  } catch {
    // Unreadable storage: nothing was chosen.
  }
  let shakesOn = shakesAtFirst(kept, prefs?.motionAllowed?.() ?? true)

  const showValues = (): void => {
    if (prefs) {
      sound.show(prefs.sound() ? "on" : "off")
      theme.show(prefs.theme() ?? "system")
    }
    shaking.show(shakesOn ? "on" : "off")
  }

  function unfold(isSettings: boolean): void {
    blob.classList.toggle("is-settings", isSettings)
    settingsCell.setAttribute("aria-expanded", String(isSettings))
    settings.inert = !isSettings
  }

  function setOpen(next: boolean): void {
    if (open === next) return
    open = next
    blob.classList.toggle("is-open", open)
    menu.inert = !open
    title.setAttribute("aria-expanded", String(open))
    if (open) showValues()
    else unfold(false)
    report?.("menu", { where: "game", action: open ? "open" : "close" })
    options.onToggle?.(open)
  }

  title.addEventListener("click", () => setOpen(!open))
  boardCell.addEventListener("click", () => {
    setOpen(false)
    options.board()
  })
  settingsCell.addEventListener("click", () => unfold(!blob.classList.contains("is-settings")))
  againCell.addEventListener("click", () => {
    setOpen(false)
    options.again()
  })
  leaveCell.addEventListener("click", () => {
    setOpen(false)
    options.leave()
  })
  sound.button.addEventListener("click", () => {
    prefs?.setSound(!prefs.sound())
    showValues()
    if (prefs)
      report?.("setting", { name: "sound", value: prefs.sound() ? "on" : "off", where: "game" })
  })
  theme.button.addEventListener("click", () => {
    prefs?.setTheme(nextTheme(prefs.theme()))
    showValues()
    if (prefs)
      report?.("setting", { name: "theme", value: prefs.theme() ?? "system", where: "game" })
  })
  shaking.button.addEventListener("click", () => {
    shakesOn = !shakesOn
    try {
      storage?.setItem(SHAKES_KEY, shakesOn ? "1" : "0")
    } catch {
      // Kept for this visit.
    }
    showValues()
    report?.("setting", { name: "shake", value: shakesOn ? "on" : "off", where: "game" })
  })

  return {
    root,
    isOpen: () => open,
    close: () => {
      // Folded from inside (Escape on an item), the focus goes back to the burger, not the page.
      const inside = root.contains(document.activeElement)
      setOpen(false)
      if (inside) title.focus({ preventScroll: true })
    },
    shakes: () => shakesOn,
    contains: (node) => node instanceof Node && root.contains(node),
  }
}
