// What the pill says about itself for the site's own measuring (ADR 0022), as words of the list
// (`lib/usage.ts`). Pure: the controller reads the page and hands the facts in. The pill only
// calls the `report` it is handed; it never posts and never imports the tracker.

import type { UsageFields } from "../../lib/usage.ts"

export type Pointer = NonNullable<UsageFields<"pill_press">["pointer"]>
export type HintOnScreen = NonNullable<UsageFields<"pill_press">["hint"]>
export type HintSeen = NonNullable<UsageFields<"pill_press">["seen"]>

/** The moments of a round, in the order a round reaches them. "back" is the words returning:
 *  it is on screen, but it is not further than "hold". */
const REACHED: readonly HintSeen[] = ["none", "twitch", "pssst", "hold"]

/** The furthest moment the hint has reached, once `moment` has been shown. */
export function furthest(seen: HintSeen, moment: string | undefined): HintSeen {
  const at = REACHED.indexOf(moment as HintSeen)
  return at > REACHED.indexOf(seen) ? (REACHED[at] ?? seen) : seen
}

/**
 * What pressed: a pointer's own type, or the keyboard. A click that a key made (or a reader
 * synthesized) has a `detail` of 0 everywhere. In WebKit, which every iOS browser is, a click is
 * a plain MouseEvent with no pointer type: the type then is the one of the press before it
 * (`press`, from its `pointerdown`), and with no press before it the click is a key's.
 */
export function pointerOf(
  event: { pointerType?: string; detail?: number },
  press?: string
): Pointer {
  const own = event.pointerType
  if (own === "mouse" || own === "touch" || own === "pen") return own
  if (event.detail === 0) return "key"
  return press === "mouse" || press === "touch" || press === "pen" ? press : "key"
}

/**
 * The type of the last press, for the click it makes. `of` reads a click's pointer and forgets
 * the press, so a later click that no press made is not given its type.
 */
export function pressMemory(): {
  note: (event: { pointerType?: string }) => void
  of: (event: { pointerType?: string; detail?: number }) => Pointer
} {
  let last: string | undefined
  return {
    note: (event) => (last = event.pointerType),
    of: (event) => {
      const pointer = pointerOf(event, last)
      last = undefined
      return pointer
    },
  }
}

/**
 * Where the pill's link leads, as a word of `nav`, or undefined for a place of the site the list
 * does not name. The address itself is never told. A link of the site starts with "/", in any
 * language; anything else leaves it.
 */
export function navTo(href: string | null | undefined): UsageFields<"nav">["to"] | undefined {
  if (!href) return undefined
  if (!href.startsWith("/") || href.startsWith("//")) return "external"
  const first = href.replace(/^\/(pl|no)(?=[/?#]|$)/, "").split(/[/?#]/)[1] ?? ""
  if (first === "") return "home"
  return first === "cv" || first === "play" || first === "cover" ? first : undefined
}
