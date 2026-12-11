import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

// The document typefaces of /cv (Inter, Space Grotesk): files, weight budget, and the tier they
// are named at. The budget is what the page fetches on top of nothing else: /cv sets all its type
// in this pair and does not load Recursive.
const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const read = (path) => readFileSync(join(root, path), "utf8")

const BUDGET = {
  "inter.woff2": 20_000,
  "inter-italic.woff2": 14_000,
  "space-grotesk.woff2": 16_000,
}

test("each file is a woff2 inside its size budget, and the three together stay under 45 KB", () => {
  let total = 0
  for (const [name, max] of Object.entries(BUDGET)) {
    const path = join(root, "src/fonts/document", name)
    const size = statSync(path).size
    assert.equal(readFileSync(path).subarray(0, 4).toString("latin1"), "wOF2", name)
    assert.ok(size < max, `${name} is ${size} bytes`)
    total += size
  }
  assert.ok(total < 45_000, `the pair is ${total} bytes`)
})

test("the licences ship with the fonts", () => {
  assert.match(read("src/fonts/document/OFL-Inter.txt"), /SIL OPEN FONT LICENSE Version 1\.1/)
  assert.match(
    read("src/fonts/document/OFL-SpaceGrotesk.txt"),
    /SIL OPEN FONT LICENSE Version 1\.1/
  )
})

test("the families are named once in tier 1, as roles in tier 2, and the CV reads the roles", () => {
  assert.match(read("src/tokens/primitives.css"), /--p-font-inter:\s*"Inter Document"/)
  assert.match(
    read("src/tokens/primitives.css"),
    /--p-font-space-grotesk:\s*"Space Grotesk Document"/
  )
  assert.match(read("src/tokens/semantic.css"), /--font-doc-text:\s*var\(--p-font-inter\)/)
  assert.match(
    read("src/tokens/semantic.css"),
    /--font-doc-heading:\s*var\(--p-font-space-grotesk\)/
  )
  assert.match(read("src/tokens/component.css"), /--cv-font-text:\s*var\(--font-doc-text\)/)
})

test("the document faces are not part of the shared stylesheet", () => {
  assert.doesNotMatch(read("src/index.css"), /document/)
})
