// The notice about reduced motion (#520): at once, since with
// reduced motion there is no entrance to wait for, it says why the page is calm and offers to turn
// motion on for this site. It stays until it is answered, and is answered once. The browser has no prompt for this
// and a page cannot change the system's setting; the site's own setting (lib/prefs.ts) wins over it.
//
// Turning motion on needs no reload: the page changes under the blur while the notice confirms the
// choice, and the blur lifts from the finished cover.
import type { Prefs } from "../lib/prefs"
import type { UsageReport } from "../lib/usage.ts"

/** Set once the notice has been answered in this browser. */
export const ASKED_KEY = "strm-motion-asked"

/** The blur has thickened before the page changes under it. */
const COVERED_MS = 350
/** How long the answer is confirmed. With motion on, the cover's words and sky come in again under
 *  the blur (1.6 s, Cover.astro) and are at rest before it lifts. */
const CONFIRM_MS = { on: 2400, off: 1800 }
/** Only for a visitor whose system asks for less motion, who has not chosen here, once. */
export function asksAboutMotion(visitor: {
  systemReduced: boolean
  choice: "reduced" | "full" | null
  asked: string | null
}): boolean {
  return visitor.systemReduced && visitor.choice === null && visitor.asked === null
}

function asked(): string | null {
  try {
    return localStorage.getItem(ASKED_KEY)
  } catch {
    return null
  }
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/** `busy`: the address asked for the game, and the notice leaves this visit alone. */
export function motionNotice(prefs: Prefs, busy: () => boolean, report: UsageReport): void {
  const dialog = document.querySelector<HTMLDialogElement>("[data-motion-notice]")
  const told = dialog?.querySelector<HTMLElement>("[data-told]")
  const ask = dialog?.querySelector<HTMLElement>("[data-ask]")
  if (!dialog || !told || !ask) return
  const wanted = asksAboutMotion({
    systemReduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
    choice: prefs.motion(),
    asked: asked(),
  })
  if (!wanted || busy()) return

  let answered = false
  const answer = async (on: boolean): Promise<void> => {
    if (answered) return
    answered = true
    try {
      localStorage.setItem(ASKED_KEY, "1")
    } catch {
      // Not kept: the notice comes again on the next visit.
    }
    report("setting", { name: "motion", value: on ? "full" : "reduced", where: "notice" })
    dialog.dataset.step = on ? "on" : "off"
    // The buttons leave, so the focus must not be on one of them.
    dialog.focus({ preventScroll: true })
    ask.inert = true
    told.textContent = (on ? told.dataset.on : told.dataset.off) ?? ""
    if (on) {
      await wait(COVERED_MS)
      prefs.setMotion("full")
    }
    await wait(on ? CONFIRM_MS.on : CONFIRM_MS.off)
    dialog.close()
  }

  dialog.querySelector("[data-turn-on]")?.addEventListener("click", () => void answer(true))
  dialog.querySelector("[data-keep-off]")?.addEventListener("click", () => void answer(false))
  // Escape is the answer that changes nothing. A press beside the notice is not an answer.
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault()
    void answer(false)
  })
  dialog.showModal()
  dialog.focus({ preventScroll: true })
}
