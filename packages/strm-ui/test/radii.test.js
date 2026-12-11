// Concentric radii utility: outer corners are computed from padding and the child at the edge.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dirname, "..", "src")
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "")

test("the nest utility computes outer radii from pad, border and the child at the edge", () => {
  const tokens = strip(readFileSync(join(root, "tokens", "component.css"), "utf8"))
  const nest = strip(readFileSync(join(root, "utilities", "nest.css"), "utf8"))
  assert.match(
    tokens,
    /--ui-r-out-start:\s*calc\(var\(--ui-r-start\) \+ var\(--ui-pad\) \+ var\(--ui-bw\)\)/
  )
  assert.match(
    tokens,
    /--ui-r-out-end:\s*calc\(var\(--ui-r-end\) \+ var\(--ui-pad\) \+ var\(--ui-bw\)\)/
  )
  assert.match(nest, /border-radius:\s*var\(--ui-r-out-start\) var\(--ui-r-out-end\)/)
})

test("a nested pill uses the mid radius, not a pill inside a pill", () => {
  const nest = strip(readFileSync(join(root, "utilities", "nest.css"), "utf8"))
  assert.match(nest, /\.ui-nest \.ui-pill\s*\{[^}]*border-radius:\s*var\(--ui-r-mid\)/)
})

test("the blob outer radius is computed from its edge child, pad and border", () => {
  const tokens = strip(readFileSync(join(root, "tokens", "component.css"), "utf8"))
  assert.match(
    tokens,
    /--blob-radius:\s*calc\(var\(--blob-r-edge\) \+ var\(--blob-pad\) \+ var\(--blob-bw\)\)/
  )
  assert.match(
    tokens,
    /--blob-radius-open:\s*calc\(var\(--blob-r-edge-open\) \+ var\(--blob-pad\) \+ var\(--blob-bw\)\)/
  )
  assert.doesNotMatch(tokens, /--blob-radius:\s*22px/)
})

test("a panel with a title bar computes its corner from soft-square icons", () => {
  const panel = strip(readFileSync(join(root, "components", "panel.css"), "utf8"))
  assert.match(
    panel,
    /\.ui-panel:has\(\.ui-panel__bar\)[^}]*--panel-radius:\s*var\(--ui-r-out-start\)/
  )
  const nest = strip(readFileSync(join(root, "utilities", "nest.css"), "utf8"))
  assert.match(
    nest,
    /\.ui-panel:has\(\.ui-panel__bar\)\s*\{[^}]*--ui-r-start:\s*var\(--nest-r-icon\)/
  )
})
