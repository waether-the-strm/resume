// The two boards side by side as tabs (Jan, 20 Dec 2026): Narrow and Wide, each with its device's
// mark (lib/screen-icons.ts, the panel's own). The board of the player's screen is chosen first,
// and the other is always one press away. Used by the end card, and by the card the menu opens.
//
// The tabs follow the ARIA tabs pattern: one stop in the order of focus, the arrow keys move
// between them and show the board at once (two tabs, nothing to load that the press would wait
// for), Home and End go to the ends.

import { SCREENS, type Screen } from "../../lib/board-screen.ts"
import { DEVICE_PATHS, DEVICE_SVG } from "../../lib/screen-icons.ts"

export interface TabWords {
  /** The tabs' group, for a reader: the board. */
  board: string
  tabNarrow: string
  tabWide: string
  /** Each tab's full name for a reader: whose times it shows. */
  boardNarrow: string
  boardWide: string
}

export interface BoardTabs {
  /** The tab list. */
  tabs: HTMLElement
  /** Each board's panel, empty: the caller fills it. */
  panels: Record<Screen, HTMLElement>
  shown(): Screen
  /** Shows a board; with `focus`, moves the focus to its tab. */
  show(screen: Screen, focus?: boolean): void
  /** The tab now shown, to give the focus to. */
  current(): HTMLButtonElement
}

const MARK: Record<Screen, keyof typeof DEVICE_PATHS> = { narrow: "phone", wide: "desktop" }

export function boardTabs(
  own: Screen,
  words: TabWords,
  onShow: (screen: Screen) => void,
  /** Ids are made from it: two cards never share one. */
  prefix: string
): BoardTabs {
  const tabs = document.createElement("div")
  tabs.className = "game__tabs"
  tabs.setAttribute("role", "tablist")
  tabs.setAttribute("aria-label", words.board)
  const buttons = {} as Record<Screen, HTMLButtonElement>
  const panels = {} as Record<Screen, HTMLElement>
  for (const screen of SCREENS) {
    const tab = document.createElement("button")
    tab.type = "button"
    tab.className = "game__tab"
    tab.id = `${prefix}-tab-${screen}`
    tab.dataset.screen = screen
    tab.setAttribute("role", "tab")
    tab.setAttribute("aria-label", screen === "narrow" ? words.boardNarrow : words.boardWide)
    const label = document.createElement("span")
    label.textContent = screen === "narrow" ? words.tabNarrow : words.tabWide
    tab.innerHTML = `<svg class="game__tab-mark" ${DEVICE_SVG} aria-hidden="true">${DEVICE_PATHS[MARK[screen]]}</svg>`
    tab.append(label)
    const panel = document.createElement("div")
    panel.className = "game__panel"
    panel.id = `${prefix}-panel-${screen}`
    panel.setAttribute("role", "tabpanel")
    panel.setAttribute("aria-labelledby", tab.id)
    tab.setAttribute("aria-controls", panel.id)
    tabs.append(tab)
    buttons[screen] = tab
    panels[screen] = panel
  }

  let shown: Screen = own
  function show(screen: Screen, focus = false): void {
    shown = screen
    for (const s of SCREENS) {
      const on = s === screen
      buttons[s].setAttribute("aria-selected", String(on))
      buttons[s].tabIndex = on ? 0 : -1
      buttons[s].classList.toggle("is-own", s === own)
      panels[s].hidden = !on
    }
    if (focus) buttons[screen].focus({ preventScroll: true })
    onShow(screen)
  }

  tabs.addEventListener("click", (event) => {
    const tab = (event.target as HTMLElement).closest<HTMLButtonElement>(".game__tab")
    const screen = tab?.dataset.screen as Screen | undefined
    if (screen && screen !== shown) show(screen)
  })
  tabs.addEventListener("keydown", (event) => {
    const at = SCREENS.indexOf(shown)
    const to =
      event.key === "ArrowRight"
        ? (at + 1) % SCREENS.length
        : event.key === "ArrowLeft"
          ? (at - 1 + SCREENS.length) % SCREENS.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? SCREENS.length - 1
              : -1
    if (to === -1) return
    // The tabs' keys, not the paddle's.
    event.preventDefault()
    event.stopPropagation()
    show(SCREENS[to] as Screen, true)
  })

  return { tabs, panels, shown: () => shown, show, current: () => buttons[shown] }
}
