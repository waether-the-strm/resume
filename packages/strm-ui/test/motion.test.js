// The shared motion for a change of state: tokens, and compositor properties on overlays.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const src = join(import.meta.dirname, "..", "src")
const read = (file) => readFileSync(join(src, file), "utf8")
const code = (file) => read(file).replace(/\/\*[\s\S]*?\*\//g, "")

const compositor = new Set(["opacity", "scale", "translate", "overlay", "display"])

test("expand and overlay are part of the bundle", () => {
  const index = read("components/index.css")
  assert.match(index, /expand\.css/)
  assert.match(index, /overlay\.css/)
})

test("state motion is timed by roles, not raw durations", () => {
  for (const file of ["components/expand.css", "components/overlay.css"]) {
    const css = code(file)
    assert.equal(css.match(/\d+m?s\b/g), null, `${file} has a raw duration`)
    assert.equal(css.match(/--p-/g), null, `${file} reads a primitive`)
    assert.equal(css.match(/#[0-9a-f]{3,8}\b|\brgba?\(/gi), null, `${file} has a raw colour`)
  }
})

test("an overlay moves only compositor properties", () => {
  const css = code("components/overlay.css")
  const props = [...css.matchAll(/transition-property:\s*([^;]+)/g)].map((match) => match[1])
  assert.ok(props.length >= 2)
  for (const list of props) {
    for (const prop of list.split(",").map((name) => name.trim())) {
      assert.ok(compositor.has(prop), `${prop} is not a compositor or discrete top-layer property`)
    }
  }
  assert.match(css, /@starting-style/)
  assert.match(css, /transition-behavior:\s*allow-discrete/)
  assert.doesNotMatch(css, /ease-spring/)
  assert.doesNotMatch(css, /grid-template-rows/)
})

test("a disclosure grows with grid rows and fades its content", () => {
  const css = code("components/expand.css")
  assert.match(css, /grid-template-rows:\s*0fr/)
  assert.match(css, /grid-template-rows:\s*1fr/)
  assert.match(css, /opacity:\s*0/)
  assert.match(css, /opacity:\s*1/)
  assert.match(css, /\[aria-expanded="true"\]/)
  assert.match(css, /\[open\]/)
  assert.match(css, /content-visibility/)
  assert.match(css, /allow-discrete/)
  assert.match(css, /@starting-style/)
  assert.match(css, /details\.ui-expand\s*\{[^}]*interpolate-size:\s*allow-keywords/)
  assert.match(
    css,
    /@starting-style\s*\{[\s\S]*details\.ui-expand\[open\] > \.ui-expand__panel > \.ui-expand__content\s*\{[^}]*opacity:\s*0/
  )
  assert.match(css, /details\.ui-expand::details-content\s*\{[^}]*opacity:\s*0/)
  assert.match(
    css,
    /@starting-style\s*\{[^}]*details\.ui-expand\[open\]::details-content\s*\{[^}]*opacity:\s*0/
  )
  const direct = css.match(/:has\(> \.ui-expand__trigger\[aria-expanded="true"\]\)/g)
  assert.equal(direct?.length, 3)
  assert.doesNotMatch(css, /:has\(\[aria-expanded="true"\]\)/)
  assert.doesNotMatch(css, /ease-spring/)
  assert.doesNotMatch(code("base.css"), /interpolate-size/)
  assert.doesNotMatch(code("tokens/semantic.css"), /interpolate-size/)
})

test("the blob keeps the prototype spring, and a hide no longer skips its fade", () => {
  const css = code("components/blob.css")
  assert.match(
    css,
    /\.ui-blob__menu \{[^}]*grid-template-rows var\(--motion-move\) var\(--ease-spring\)/
  )
  assert.match(
    css,
    /\.ui-blob__settings \{[^}]*grid-template-rows var\(--motion-move\) var\(--ease-spring\)/
  )
  assert.match(css, /\.ui-blob__tldr \{[^}]*visibility var\(--motion-move\)/)
  assert.match(css, /\.ui-blob__tldr\[data-after\] \{[^}]*opacity: 0/)
  assert.match(css, /\.ui-blob__id \{[^}]*visibility var\(--motion-move\)/)
  assert.match(css, /\.ui-blob\.is-slim \.ui-blob__id \{[^}]*visibility: hidden/)
})

test("expand and overlay durations are motion roles, and exit is the shorter one", () => {
  const tokens = code("tokens/component.css")
  assert.match(tokens, /--expand-open:\s*var\(--motion-enter\)/)
  assert.match(tokens, /--expand-close:\s*var\(--motion-micro\)/)
  assert.match(tokens, /--overlay-enter:\s*var\(--motion-enter\)/)
  assert.match(tokens, /--overlay-exit:\s*var\(--motion-micro\)/)
  assert.match(tokens, /--overlay-from-scale:\s*0\.96/)
  assert.match(tokens, /--overlay-from-travel:\s*var\(--space-tight\)/)
})
