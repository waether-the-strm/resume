// The notice about reduced motion (#520): once, after the cover's words have come in, it says why
// the page is calm and offers to turn motion on for this site. The browser has no prompt for this
// and a page cannot change the system's setting; the site's own setting (lib/prefs.ts) wins over it.
//
// Turning motion on needs no reload: the page changes under the blur while the notice confirms the
// choice, and the blur lifts from the finished cover.
import type { Prefs } from "../lib/prefs"
import type { UsageReport } from "../lib/usage.ts"

/** Set once the notice has been answered or closed in this browser. */
export const ASKED_KEY = "strm-motion-asked"

/** From the words at rest to the notice. */
const PAUSE_MS = 900
/** The blur has thickened before the page changes under it. */
const COVERED_MS = 350
/** How long the answer is confirmed. With motion on, the cover's words and sky come in again under
 *  the blur (1.6 s, Cover.astro) and are at rest before it lifts. */
const CONFIRM_MS = { on: 2400, off: 1800 }
/** A press meant for the page as the notice came up is not an answer. */
const SETTLE_MS = 400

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

/** The page is on screen: at once, or when the tab is shown. */
const onScreen = () =>
  new Promise<void>((done) => {
    const look = () => {
      if (document.hidden) return
      document.removeEventListener("visibilitychange", look)
      done()
    }
    document.addEventListener("visibilitychange", look)
    look()
  })

/** `busy`: the game is on or loading, and the notice leaves this visit alone. */
export async function motionNotice(
  prefs: Prefs,
  busy: () => boolean,
  report: UsageReport
): Promise<void> {
  const dialog = document.querySelector<HTMLDialogElement>("[data-motion-notice]")
  const told = dialog?.querySelector<HTMLElement>("[data-told]")
  const ask = dialog?.querySelector<HTMLElement>("[data-ask]")
  if (!dialog || !told || !ask) return
  const wanted = () =>
    asksAboutMotion({
      systemReduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
      choice: prefs.motion(),
      asked: asked(),
    })
  if (!wanted()) return

  await document.fonts.ready
  const words = document.querySelector(".cover__words")
  await Promise.allSettled(
    (words?.getAnimations({ subtree: true }) ?? []).map((animation) => animation.finished)
  )
  await onScreen()
  await wait(PAUSE_MS)
  if (!wanted() || busy() || document.hidden) return

  let answered = false
  const remember = (): void => {
    answered = true
    try {
      localStorage.setItem(ASKED_KEY, "1")
    } catch {
      // Not kept: the notice comes again on the next visit.
    }
  }
  const answer = async (on: boolean): Promise<void> => {
    if (answered) return
    remember()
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

  const shownAt = performance.now()
  dialog.querySelector("[data-turn-on]")?.addEventListener("click", () => void answer(true))
  dialog.querySelector("[data-keep-off]")?.addEventListener("click", () => void answer(false))
  // Escape, or a press beside the notice, closes it: motion stays as it is. While the choice is
  // being confirmed the notice leaves by itself.
  dialog.addEventListener("cancel", (event) => {
    if (answered) event.preventDefault()
    else remember()
  })
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog || answered || performance.now() - shownAt < SETTLE_MS) return
    remember()
    dialog.close()
  })
  dialog.showModal()
  dialog.focus({ preventScroll: true })
}
