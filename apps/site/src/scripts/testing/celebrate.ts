// The unlock moment, once. The card, the button's spring and the arrow are the
// entrance. Then one accent burst, the lock's three nudges, and the open shackle.
// Reduced motion shows the open lock, the card and the button, and nothing else.
// Timings: end.ts. The geometry is not the lab's script.

import type { TestingPhrases } from "./copy.ts"
import {
  CARD_STAY_MS,
  CONFETTI_COUNT,
  LOCK_OPEN_AT,
  achievementOrigin,
  arrowCurve,
  arrowEnds,
  lockBeats,
} from "./end.ts"

const SVG = "http://www.w3.org/2000/svg"

export interface UnlockMoment {
  hide(): void
}

export function mountUnlockMoment(
  doc: Document,
  root: HTMLElement,
  button: HTMLElement,
  phrases: TestingPhrases,
  motion: boolean,
  phone: boolean
): UnlockMoment {
  const view = doc.defaultView
  const card = achievement(doc, phrases)
  const arrow = doc.createElementNS(SVG, "svg")
  arrow.dataset.testing = "arrow"
  arrow.setAttribute("aria-hidden", "true")
  arrow.classList.add("testing-arrow")
  const path = doc.createElementNS(SVG, "path")
  arrow.append(path)
  root.append(arrow, card)

  const timers: number[] = []
  let gone = false
  const later = (fn: () => void, ms: number) => {
    if (!view) return
    timers.push(view.setTimeout(fn, ms))
  }

  const hide = () => {
    if (gone) return
    gone = true
    view?.removeEventListener("resize", onResize)
    for (const id of timers) view?.clearTimeout(id)
    card.classList.remove("is-on")
    arrow.classList.remove("is-drawn")
    for (const piece of root.querySelectorAll("[data-testing='confetti']")) piece.remove()
    const remove = () => {
      card.remove()
      arrow.remove()
    }
    if (!motion) {
      remove()
      return
    }
    later(remove, 400)
  }

  card.addEventListener("click", hide)
  const onResize = () => hide()
  view?.addEventListener("resize", onResize)

  const placeCard = () => {
    const width = Math.min(320, doc.documentElement.clientWidth - 32)
    card.style.width = `${width}px`
    // Before `.is-unlock`. The spring only transforms the button, so this is
    // where the card sits for the whole moment.
    const box = button.getBoundingClientRect()
    const origin = achievementOrigin(box, width, doc.documentElement.clientWidth, phone)
    card.style.left = `${origin.x}px`
    card.style.top = `${origin.y}px`
  }

  // The tip is the settled edge, never a frame of `scale: 0.6`. Reduced motion
  // has no spring, so the arrow is drawn with the card.
  const drawArrow = () => {
    if (gone || arrow.classList.contains("is-drawn")) return
    const box = button.getBoundingClientRect()
    const cardBox = card.getBoundingClientRect()
    const ends = arrowEnds(cardBox, box, phone)
    const curve = arrowCurve(ends.start, ends.tip, ends.bend)
    path.setAttribute("d", curve.d)
    const length = path.getTotalLength()
    arrow.style.setProperty("--arrow-length", `${length}`)
    arrow.classList.add("is-drawn")
  }

  placeCard()
  view?.requestAnimationFrame(() => {
    if (gone) return
    card.classList.add("is-on")
    if (!motion) {
      drawArrow()
      card.classList.add("is-open")
      return
    }
    const springOf = () =>
      button.getAnimations().find((anim) => {
        return "animationName" in anim && anim.animationName === "testing-spring"
      }) ?? null
    const whenSettled = (attempt: number) => {
      if (gone || !view) return
      const spring = springOf()
      if (spring) {
        spring.finished.then(() => view.requestAnimationFrame(drawArrow)).catch(() => drawArrow())
        return
      }
      // The class lands in the same turn as this moment. Give the animation
      // one more frame to exist before treating the button as already settled.
      if (attempt < 1) {
        view.requestAnimationFrame(() => whenSettled(attempt + 1))
        return
      }
      drawArrow()
    }
    whenSettled(0)
    const mark = card.querySelector(".testing-achievement__mark")
    if (mark) burst(doc, root, mark.getBoundingClientRect())
    const body = card.querySelector(".testing-lock__body")
    if (body) {
      for (const beat of lockBeats) {
        later(() => nudge(body, beat.deg, beat.jit, beat.ms), beat.at)
      }
    }
    later(() => {
      card.classList.add("is-open")
      const shackle = card.querySelector(".testing-lock__shackle")
      const mark = card.querySelector(".testing-achievement__mark")
      shackle?.animate(
        [
          { translate: "0 0", rotate: "0deg" },
          { translate: "0 -4.5px", rotate: "8deg", offset: 0.25 },
          { translate: "0 -2.2px", rotate: "52deg", offset: 0.6 },
          { translate: "0 -2.2px", rotate: "34deg", offset: 0.82 },
          { translate: "0 -2.2px", rotate: "38deg" },
        ],
        { duration: 620, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)", fill: "forwards" }
      )
      mark?.animate(
        { scale: [1, 1.22, 0.96, 1] },
        { duration: 560, easing: "cubic-bezier(0.3, 1.35, 0.5, 1)" }
      )
    }, LOCK_OPEN_AT)
  })
  later(hide, CARD_STAY_MS)

  return { hide }
}

function achievement(doc: Document, phrases: TestingPhrases): HTMLButtonElement {
  const card = doc.createElement("button")
  card.type = "button"
  card.dataset.testing = "achievement"
  card.className = "testing-achievement"
  const mark = doc.createElement("span")
  mark.className = "testing-achievement__mark"
  mark.append(lockIcon(doc))
  const copy = doc.createElement("span")
  copy.className = "testing-achievement__copy"
  const kicker = doc.createElement("span")
  kicker.className = "testing-achievement__kicker"
  kicker.textContent = phrases.achieved
  const title = doc.createElement("strong")
  title.textContent = phrases.achievedTitle
  const note = doc.createElement("span")
  note.textContent = phrases.achievedNote
  copy.append(kicker, title, note)
  card.append(mark, copy)
  return card
}

export function lockIcon(doc: Document): SVGSVGElement {
  const node = doc.createElementNS(SVG, "svg")
  node.setAttribute("viewBox", "0 0 20 20")
  node.setAttribute("aria-hidden", "true")
  node.classList.add("testing-lock")
  const body = doc.createElementNS(SVG, "g")
  body.classList.add("testing-lock__body")
  const shackle = doc.createElementNS(SVG, "path")
  shackle.classList.add("testing-lock__shackle")
  shackle.setAttribute("d", "M7 9V6.5a3 3 0 0 1 6 0V9")
  const rect = doc.createElementNS(SVG, "rect")
  rect.setAttribute("x", "4")
  rect.setAttribute("y", "9")
  rect.setAttribute("width", "12")
  rect.setAttribute("height", "8")
  rect.setAttribute("rx", "2")
  const hole = doc.createElementNS(SVG, "circle")
  hole.setAttribute("cx", "10")
  hole.setAttribute("cy", "13")
  hole.setAttribute("r", "1")
  hole.setAttribute("fill", "currentColor")
  for (const part of [shackle, rect]) {
    part.setAttribute("fill", "none")
    part.setAttribute("stroke", "currentColor")
    part.setAttribute("stroke-width", "1.8")
    part.setAttribute("stroke-linecap", "round")
    part.setAttribute("stroke-linejoin", "round")
  }
  body.append(shackle, rect, hole)
  node.append(body)
  return node
}

function nudge(body: Element, deg: number, jit: number, ms: number): void {
  body.animate(
    {
      rotate: [0, -deg, deg, -deg * 0.7, deg * 0.5, 0].map((value) => `${value}deg`),
      translate: [
        "0 0",
        `${-jit}px 0`,
        `${jit}px ${-jit * 0.5}px`,
        `${-jit * 0.6}px 0`,
        `${jit * 0.4}px 0`,
        "0 0",
      ],
    },
    { duration: ms, easing: "ease-in-out" }
  )
}

/** One colour, from the lock, falling. Each piece is a square, a dot or a bar. */
function burst(doc: Document, root: HTMLElement, from: DOMRect): void {
  const originX = from.left + from.width / 2
  const originY = from.top + from.height / 2
  for (let i = 0; i < CONFETTI_COUNT; i += 1) {
    const piece = doc.createElement("i")
    piece.dataset.testing = "confetti"
    piece.className = `testing-confetti testing-confetti--${["square", "dot", "bar"][i % 3]}`
    piece.style.left = `${originX}px`
    piece.style.top = `${originY}px`
    root.append(piece)
    const angle = ((-90 + (Math.random() * 130 - 65)) * Math.PI) / 180
    const speed = 90 + Math.random() * 110
    const gx = Math.cos(angle) * speed
    const gy = Math.sin(angle) * speed
    const spin = Math.random() * 540 - 270
    const sway = Math.random() * 40 - 20
    const opacity = 0.55 + Math.random() * 0.45
    piece.style.opacity = String(opacity)
    piece
      .animate(
        [
          { translate: "0 0", rotate: "0deg", opacity },
          {
            translate: `${gx}px ${gy}px`,
            rotate: `${spin * 0.4}deg`,
            opacity,
            offset: 0.28,
            easing: "cubic-bezier(0.3, 0.6, 0.4, 1)",
          },
          {
            translate: `${gx + sway}px ${gy + 90}px`,
            rotate: `${spin * 0.7}deg`,
            opacity,
            offset: 0.62,
          },
          { translate: `${gx - sway}px ${gy + 190}px`, rotate: `${spin}deg`, opacity: 0 },
        ],
        {
          duration: 2100 + Math.random() * 400,
          delay: Math.random() * 90,
          easing: "cubic-bezier(0.25, 0.75, 0.4, 1)",
          fill: "both",
        }
      )
      .finished.then(() => piece.remove())
      .catch(() => piece.remove())
  }
}
