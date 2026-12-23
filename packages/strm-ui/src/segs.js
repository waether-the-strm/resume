// Segments: the behaviour of `ui-segs` (components/segs.css). The markup works without it: one
// row that scrolls, the chosen option filled. With it:
//
//   - the track says which edge has more behind it (`data-more="start|end|both"`), and the CSS
//     fades that edge;
//   - the chosen option is scrolled into view: at once on load, then with the motion setting;
//   - the chosen fill is one shape (`ui-segs__thumb`) that slides and resizes to a new choice,
//     each label lit exactly where the thumb covers it.
//
//   import { segs } from "@strm/ui/segs.js"
//   segs()          // every `.ui-segs__track` in the document
//   segs(element)   // the tracks inside one element
//
// The page's own script makes the choice (it sets `aria-pressed` or `aria-current`, as it does
// without this module); the thumb follows that mark, so a page needs nothing more. A track is
// wired once, so calling it twice is safe.
//
// The function is self-contained: it reads nothing outside its own body, so a page with no
// bundler can inline its source (`(${segs})()`), as the private frame's script does.
//
// Reduced motion: the slide's duration is a motion token, which the reduced profile zeroes; the
// scroll asks the same setting (`data-motion` on <html>, else the system's).

/** @param {ParentNode} [scope] */
export function segs(scope = document) {
  const root = document.documentElement
  const still = () =>
    root.dataset.motion === "reduced" ||
    (root.dataset.motion !== "full" && matchMedia("(prefers-reduced-motion: reduce)").matches)
  const chosen = (track) =>
    track.querySelector('[aria-pressed="true"],[aria-current]:not([aria-current="false"])')

  const more = (track) => {
    const end = track.scrollWidth - track.clientWidth
    const left = Math.abs(track.scrollLeft)
    const value = end < 1 ? "" : left < 1 ? "end" : left > end - 1 ? "start" : "both"
    if (value) track.dataset.more = value
    else delete track.dataset.more
  }

  // Scroll the option clear of the fade (the track's scroll padding), no further.
  const reveal = (track, item, smooth) => {
    if (!item) return
    const fade = parseFloat(getComputedStyle(track).scrollPaddingInlineStart) || 0
    const box = track.getBoundingClientRect()
    const at = item.getBoundingClientRect()
    let by = 0
    if (at.left < box.left + fade) by = at.left - box.left - fade
    else if (at.right > box.right - fade) by = at.right - box.right + fade
    if (by) track.scrollBy({ left: by, behavior: smooth && !still() ? "smooth" : "instant" })
  }

  // The thumb's place and each label's start, from the options' boxes in the track. Placed
  // `still` (no transition) on load and on a resize; moving only for a new choice.
  const place = (track, thumb, moving) => {
    const item = chosen(track)
    thumb.hidden = !item
    if (!item) return
    if (!moving) track.dataset.thumb = "still"
    for (const each of track.querySelectorAll(".ui-segs__item")) {
      each.style.setProperty("--segs-at", each.offsetLeft + "px")
    }
    track.style.setProperty("--segs-x", item.offsetLeft + "px")
    track.style.setProperty("--segs-w", item.offsetWidth + "px")
    thumb.style.setProperty("--segs-y", item.offsetTop + "px")
    thumb.style.setProperty("--segs-h", item.offsetHeight + "px")
    if (!moving)
      requestAnimationFrame(() => requestAnimationFrame(() => delete track.dataset.thumb))
  }

  for (const track of scope.querySelectorAll(".ui-segs__track")) {
    if (track.querySelector(":scope > .ui-segs__thumb")) continue
    const thumb = document.createElement("span")
    thumb.className = "ui-segs__thumb"
    thumb.setAttribute("aria-hidden", "true")
    track.prepend(thumb)
    place(track, thumb, false)
    reveal(track, chosen(track), false)
    more(track)
    track.addEventListener("scroll", () => more(track), { passive: true })
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(() => {
        place(track, thumb, false)
        more(track)
      }).observe(track)
    }
    // A new choice: the thumb slides and the row follows. A count that changes an option's
    // width moves the thumb too.
    new MutationObserver((records) => {
      place(track, thumb, true)
      if (records.some((record) => record.type === "attributes")) reveal(track, chosen(track), true)
    }).observe(track, {
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-pressed", "aria-current"],
      childList: true,
      characterData: true,
    })
  }
}
