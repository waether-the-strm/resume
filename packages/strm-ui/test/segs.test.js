import { test } from "node:test"
import assert from "node:assert/strict"
import { segs } from "../src/segs.js"

// The private frame inlines the function's source into a page with no bundler, so the source
// alone must run: nothing it reads may come from this module's scope.
test("segs is self-contained: its source alone runs, and does nothing without tracks", () => {
  const document = {
    documentElement: { dataset: {} },
    querySelectorAll: () => [],
  }
  const inlined = new Function("document", `return (${segs.toString()})`)(document)
  assert.doesNotThrow(() => inlined())
  assert.doesNotThrow(() => inlined({ querySelectorAll: () => [] }))
})
