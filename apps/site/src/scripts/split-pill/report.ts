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

const isPointer = (type: string | undefined): type is "mouse" | "touch" | "pen" =>
  type === "mouse" || type === "touch" || type === "pen"

/**
 * What pressed: the press before the click (`press`, from its `pointerdown`), the click's own
 * pointer type, or the keyboard. The press wins: on iOS a tap's click says "mouse" (and in older
 * WebKit it says nothing), while its `pointerdown` says "touch". A click that a key made (or a
 * reader synthesized) has a `detail` of 0 everywhere, so it is a key's whatever press came before;
 * with no press before it, a click with no pointer type of its own is a key's too.
 */
export function pointerOf(
  event: { pointerType?: string; detail?: number },
  press?: string
): Pointer {
  const own = event.pointerType
  if (event.detail !== 0 && isPointer(press)) return press
  if (isPointer(own)) return own
  return "key"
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
