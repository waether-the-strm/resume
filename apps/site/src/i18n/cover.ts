// The cover's words (#291). The lead session's working draft, for Jan to review on the render.
// Polish joins with #12; every other locale falls back to English until then. Read on the
// server: the page renders them, the script gets the countdown's words from the page.
import type { Locale } from "./locales"

const en = {
  title: "How to build a page",
  line: "Come back in January. I'll tell you my version of the story.",
  /** Before the date: "Opens Monday 11 January 2027". */
  opens: "Opens",
  days: { one: "day to go", other: "days to go" },
  today: "Today",
  cv: "Read the CV",
  /** The two buttons "Read the CV" splits into (ADR 0016), in Jan's words, 16 Dec 2026. */
  split: {
    /** The filled one: opens the micro game. */
    fun: "Boring, gimme some fun!",
    /** The quiet one: goes to the CV. */
    cv: "noo, I really want to see your CV!",
  },
  /**
   * With reduced motion the cover shows two buttons from the start instead of the pill that
   * splits (Jan, 22 Dec 2026): "Read the CV" (`cv`, filled) and this one, which opens the game.
   */
  calm: { fun: "Let's have some fun!" },
  /** The notice about reduced motion (#520). The question in Jan's tone, 22 Dec 2026; the note and
   *  the two confirmations are drafts for him. */
  motion: {
    ask: "Your device asks for less motion, so this page is calmer. Want to see it in full?",
    note: "For this site only; the menu can change it back. The game always moves.",
    on: "Turn motion on",
    off: "Keep motion off",
    toldOn: "Motion is on for this site. You can change it back in the menu.",
    toldOff: "Motion stays off. You can turn it on in the menu.",
  },
  /**
   * What the pill says by itself, in place of its own words, while it is whole (#394).
   * Jan's words, 19 Dec 2026: "pssst…", and then "hold me!" added to it. For a reader the link
   * keeps its name: these are hidden from assistive technology.
   */
  hint: { pssst: "pssst…", hold: "hold me!" },
  /** The game behind "Boring, gimme some fun!" (#317). The lead session's working draft. */
  game: {
    launch: "Click, tap or press Space to launch",
    controls: "Move with the mouse, a finger or the arrow keys. Esc leaves.",
    seconds: "s",
    freed: "letters free",
    won: "Every letter is free",
    yourTime: "Your time",
    name: "Your name for the board",
    /** Under the name field: what saving does (#453). Draft words, Jan's to change. */
    nameNote: "Your name and time will be visible to everyone here.",
    /** The box under it, off by default: saves the name as its first letter and three bullets. */
    nameInitial: "Show only my first letter",
    // The name in the board's row, saved by a button joined to the field, and taken off again
    // (#466). Each of these six is a draft, Jan's to change.
    /** Draft, Jan's to change: the field's placeholder in the player's row. */
    namePlaceholder: "Your name",
    /** Draft, Jan's to change: the button joined to the field. */
    saveShort: "Save",
    /** Draft, Jan's to change: the line under the board once the time is on it. */
    savedNote: "Saved to the board.",
    /** Draft, Jan's to change: the plain button beside that line. */
    remove: "Remove",
    /** Draft, Jan's to change: said to a reader when the time is taken off. */
    removed: "Removed from the board.",
    /** Draft, Jan's to change: the line when taking it off failed. */
    removeFailed: "Could not remove it. Try again.",
    board: "Fastest",
    /** Narrow and wide screens race on boards of their own (ADR 0024, 19 Dec 2026). These two
     * titles and the note are the lead session's draft, for Jan to word. */
    boardNarrow: "Fastest on narrow screens",
    boardWide: "Fastest on wide screens",
    boardNote: "Everyone who played on a screen like yours: the ten fastest.",
    boardLocal: "The shared board could not be reached, so this one lives in this browser.",
    // The two boards as tabs, on the end card and the card the menu opens (Jan, 20 Dec 2026).
    // Each of these five is the lead session's draft, Jan's to change.
    /** Draft: the tabs, beside a phone and a screen. Their full names are the titles above. */
    tabNarrow: "Narrow",
    tabWide: "Wide",
    /** Draft: the note under the tab that is not the player's screen. */
    boardOtherNarrow: "Everyone who played on a narrow screen: the ten fastest.",
    boardOtherWide: "Everyone who played on a wide screen: the ten fastest.",
    /** Draft: the way back from the board the menu opened. */
    boardClose: "Back to the game",
    nameRefused: "That name cannot go on the board. Try another.",
    timeRefused: "The shared board did not take this time, so it is kept in this browser.",
    empty: "Nobody yet. Be first.",
    again: "Again",
    back: "Back to the cover",
    wide: "Wider",
    /** The window changed shape during a game (ADR 0025). The lead session's draft for Jan. */
    resized: {
      title: "Window resized",
      text: "Start over to fill it, or play on as it was.",
      restart: "Start over",
      resume: "Play on",
    },
    // The menu in the corner (menu.ts): drafts for Jan.
    menu: "Game menu",
    menuBoard: "fastest",
    menuSettings: "settings",
    menuAgain: "again",
    menuLeave: "leave",
    menuSound: "sound",
    menuShakes: "shakes",
    menuTheme: "theme",
    menuOn: "on",
    menuOff: "off",
    menuSystem: "system",
    menuLight: "light",
    menuDark: "dark",
  },
  /** What the folded blob shows on the cover. */
  blob: "STRM · Jan Mirecki",
}

// English only for now: the other languages are not launched on the cover.
const copy: Record<Locale, typeof en> = { en, pl: en, no: en }

export const coverCopy = (locale: string): typeof en => copy[locale as Locale] ?? en
