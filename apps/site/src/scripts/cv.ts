// The CV page: the blob's menu and settings, and the title that follows the reader through the
// sections. The page is complete without this; the blob's title then keeps "the CV" (the server's
// state), and the noscript navigation of the page stands in for the menu.
import { currentSection } from "../lib/current-section"
import { createPrefs } from "../lib/prefs"
import { blobMenu, markStop } from "./parts/blob"

function start(): void {
  blobMenu(createPrefs())
  const blob = document.querySelector<HTMLElement>(".ui-blob")
  if (!blob) return
  const sections = [...blob.querySelectorAll<HTMLElement>(".ui-blob__stop[data-section]")]
    .map((stop) => document.getElementById(stop.dataset.section ?? ""))
    .filter((element): element is HTMLElement => element !== null)
  if (sections.length === 0) return
  let waiting = false
  const update = (): void => {
    waiting = false
    const line = window.innerHeight * 0.4
    const tops = sections.map((section) => section.getBoundingClientRect().top)
    const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
    markStop(blob, String(currentSection(tops, line, atEnd)))
  }
  window.addEventListener(
    "scroll",
    () => {
      if (waiting) return
      waiting = true
      window.requestAnimationFrame(update)
    },
    { passive: true }
  )
  update()
}

start()
