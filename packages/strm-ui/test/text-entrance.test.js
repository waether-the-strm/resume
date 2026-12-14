// The text entrances, on a small fake of the DOM: only what the module touches.
import { test } from "node:test"
import assert from "node:assert/strict"
import { enter, TIMING, GLYPHS } from "../src/text-entrance.js"

class Node {
  constructor(tag) {
    this.tag = tag
    this.children = []
    this.attrs = {}
    this.className = ""
    this.own = ""
    this.vars = {}
    this.listeners = {}
    this.flaps = 0
    this.style = {
      setProperty: (name, value) => (this.vars[name] = value),
      getPropertyValue: (name) => this.vars[name] ?? "",
    }
  }
  get ownerDocument() {
    return doc
  }
  setAttribute(name, value) {
    this.attrs[name] = value
  }
  getAttribute(name) {
    return this.attrs[name] ?? null
  }
  append(...nodes) {
    this.children.push(...nodes)
  }
  replaceChildren(...nodes) {
    this.children = nodes
  }
  remove() {}
  addEventListener(type, listener) {
    this.listeners[type] = listener
  }
  removeEventListener(type) {
    delete this.listeners[type]
  }
  animate() {
    this.flaps++
  }
  set textContent(value) {
    this.own = value
    this.children = []
  }
  get textContent() {
    return this.own + this.children.map((child) => child.textContent).join("")
  }
  find(className) {
    const found = []
    const walk = (node) => {
      if (node.className.split(" ").includes(className)) found.push(node)
      node.children.forEach(walk)
    }
    walk(this)
    return found
  }
}
const doc = {
  createElement: (tag) => new Node(tag),
  createTextNode: (value) => Object.assign(new Node("#text"), { own: value }),
  documentElement: new Node("html"),
}

/** A clock that runs only when told to. */
function clock() {
  let now = 0
  let next = 1
  const queue = new Map()
  return {
    timers: {
      setTimeout(callback, ms) {
        queue.set(next, { at: now + ms, callback })
        return next++
      },
      clearTimeout(id) {
        queue.delete(id)
      },
    },
    pending: () => queue.size,
    advance(ms) {
      const to = now + ms
      for (;;) {
        const due = [...queue].filter(([, t]) => t.at <= to).sort((a, b) => a[1].at - b[1].at)[0]
        if (!due) break
        queue.delete(due[0])
        now = due[1].at
        due[1].callback()
      }
      now = to
    },
  }
}

const plain = (el) => el.children.length === 1 && el.children[0].tag === "#text" && el.textContent

test("reduced motion: the final text at once, nothing built, done called", () => {
  const el = new Node("h2")
  let done = 0
  const entrance = enter(el, "Now the look.", { reduced: true, onDone: () => done++ })
  assert.equal(plain(el), "Now the look.")
  assert.equal(entrance.running, false)
  assert.equal(done, 1)
})

test("reduced motion is read from the page when not given", () => {
  const el = new Node("h2")
  doc.documentElement.setAttribute("data-motion", "reduced")
  enter(el, "Now the look.", { timers: clock().timers })
  assert.equal(plain(el), "Now the look.")
  doc.documentElement.attrs = {}
})

test("reduced: false never forces motion on over the page's reduced setting", () => {
  const el = new Node("h2")
  doc.documentElement.setAttribute("data-motion", "reduced")
  enter(el, "Now the look.", { reduced: false, timers: clock().timers })
  assert.equal(plain(el), "Now the look.")
  doc.documentElement.attrs = {}
})

test("split-flap: final text for assistive tech, animated copy hidden from it", () => {
  const el = new Node("h2")
  enter(el, "Now the look.", { kind: "split-flap", reduced: false, timers: clock().timers })
  const [sr] = el.find("ui-entrance__text")
  const [visual] = el.find("ui-entrance__visual")
  assert.equal(sr.textContent, "Now the look.")
  assert.equal(visual.attrs["aria-hidden"], "true")
  assert.equal(sr.attrs["aria-hidden"], undefined)
  // every letter's final glyph is laid out in its slot: no layout shift in any face
  const letters = el
    .find("ui-entrance__slot")
    .map((node) => node.textContent)
    .join("")
  assert.equal(letters, "Nowthelook.")
})

test("split-flap: letters land left to right, then the element is plain text", () => {
  const el = new Node("h2")
  const c = clock()
  let done = 0
  const entrance = enter(el, "Hi you", {
    kind: "split-flap",
    reduced: false,
    random: () => 0,
    timers: c.timers,
    onDone: () => done++,
  })
  const slots = el.find("ui-entrance__ch")
  const landed = () => slots.map((s) => s.className.includes("is-landed"))
  assert.deepEqual(landed(), [false, false, false, false, false])
  // random 0 means the fewest flips: a letter lands at index * stagger + flipsMin * step
  const { stagger, flipsMin, step } = TIMING.flap
  c.advance(flipsMin * step)
  assert.deepEqual(landed(), [true, false, false, false, false])
  c.advance(stagger)
  assert.deepEqual(landed(), [true, true, false, false, false])
  assert.equal(entrance.running, true)
  c.advance(10_000)
  assert.equal(plain(el), "Hi you")
  assert.equal(entrance.running, false)
  assert.equal(done, 1)
  assert.equal(c.pending(), 0)
})

test("split-flap: a flipping letter shows a glyph of the set and flaps each time", () => {
  const el = new Node("h2")
  const c = clock()
  enter(el, "A", { reduced: false, random: () => 0.5, timers: c.timers })
  const [flip] = el.find("ui-entrance__flip")
  c.advance(1)
  assert.ok(GLYPHS.includes(flip.textContent))
  assert.equal(flip.flaps, 1)
})

test("a letter flips 4 to 8 times", () => {
  for (const [value, flips] of [
    [0, 4],
    [0.999, 8],
  ]) {
    const c = clock()
    enter(new Node("h2"), "A", { reduced: false, random: () => value, timers: c.timers })
    // the flips, the landing, and the tidy-up after the last one
    assert.equal(c.pending(), flips + 1 + 1)
  }
})

test("cancel lands on the final text and stops the timers; a second cancel is harmless", () => {
  const el = new Node("h2")
  const c = clock()
  let done = 0
  const entrance = enter(el, "Same words, given places.", {
    reduced: false,
    timers: c.timers,
    onDone: () => done++,
  })
  c.advance(100)
  entrance.cancel()
  assert.equal(plain(el), "Same words, given places.")
  assert.equal(c.pending(), 0)
  assert.equal(entrance.running, false)
  entrance.cancel()
  c.advance(10_000)
  assert.equal(plain(el), "Same words, given places.")
  assert.equal(done, 0, "a cancelled entrance is not a finished one")
})

test("a new title mid-flight cancels the old one: only the new text is ever left", () => {
  const el = new Node("h2")
  const c = clock()
  const first = enter(el, "First, only words.", { reduced: false, timers: c.timers })
  c.advance(60)
  const second = enter(el, "Now the look.", { reduced: false, timers: c.timers })
  assert.equal(first.running, false)
  assert.equal(second.running, true)
  assert.equal(el.find("ui-entrance__text")[0].textContent, "Now the look.")
  c.advance(10_000)
  assert.equal(plain(el), "Now the look.")
  assert.equal(c.pending(), 0)
})

test("replay: the same text again plays again, once", () => {
  const el = new Node("h2")
  const c = clock()
  enter(el, "Now the look.", { reduced: false, timers: c.timers })
  c.advance(10_000)
  assert.equal(plain(el), "Now the look.")
  const again = enter(el, "Now the look.", { reduced: false, timers: c.timers })
  assert.equal(again.running, true)
  assert.equal(el.find("ui-entrance__visual").length, 1)
  c.advance(10_000)
  assert.equal(plain(el), "Now the look.")
})

test("rise: one element per word with its index, ends on the last word's animationend", () => {
  const el = new Node("h2")
  let done = 0
  const entrance = enter(el, "Same words, given places.", {
    kind: "rise",
    reduced: false,
    timers: clock().timers,
    onDone: () => done++,
  })
  const [visual] = el.find("ui-entrance__visual")
  const words = el.find("ui-entrance__word")
  assert.deepEqual(
    words.map((w) => [w.textContent, w.vars["--i"]]),
    [
      ["Same", "0"],
      ["words,", "1"],
      ["given", "2"],
      ["places.", "3"],
    ]
  )
  assert.equal(visual.attrs["aria-hidden"], "true")
  assert.equal(entrance.running, true)
  visual.listeners.animationend({ target: words[1] })
  assert.equal(entrance.running, true, "not before the last word")
  visual.listeners.animationend({ target: words[3] })
  assert.equal(plain(el), "Same words, given places.")
  assert.equal(done, 1)
})

test("rise: a timer lands it if the animation event never comes", () => {
  const el = new Node("h2")
  const c = clock()
  enter(el, "Now the look.", { kind: "rise", reduced: false, timers: c.timers })
  c.advance(10_000)
  assert.equal(plain(el), "Now the look.")
})
