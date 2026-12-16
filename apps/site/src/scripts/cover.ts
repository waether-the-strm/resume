// The cover (#291): the blob's menu and settings, and the days to go. The page is complete
// without this: the date is written out, and the countdown stays hidden until it has a number.
// Its words (one, other, today) are in the page, on `[data-days]`.
import { createPrefs } from "../lib/prefs"
import { daysUntil } from "../lib/premiere"
import { blobMenu } from "./parts/blob"

function countdown(): void {
  const days = document.querySelector<HTMLElement>("[data-days]")
  const n = days?.querySelector<HTMLElement>(".cover__days-n")
  const unit = days?.querySelector<HTMLElement>(".cover__days-unit")
  if (!days || !n || !unit) return
  const left = daysUntil(new Date(), days.dataset.premiere)
  n.textContent = left > 0 ? String(left) : ""
  unit.textContent =
    (left === 0 ? days.dataset.today : left === 1 ? days.dataset.one : days.dataset.other) ?? ""
  days.hidden = false
}

blobMenu(createPrefs())
countdown()
