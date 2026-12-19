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
 * synthesized) has no pointer type in Chromium and a `detail` of 0 everywhere.
 */
export function pointerOf(event: { pointerType?: string; detail?: number }): Pointer {
  const type = event.pointerType
  if (type === "mouse" || type === "touch" || type === "pen") return type
  return event.detail === 0 ? "key" : "mouse"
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
