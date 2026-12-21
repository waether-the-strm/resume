import assert from "node:assert/strict"
import { test } from "node:test"
import { inlineImports } from "./app-css.ts"

test("inlines relative imports in order, recursively, and keeps the rest", () => {
  const files: Record<string, string> = {
    "file:///s/app.css": '/* head */\n@import "./a.css";\n@import "./d/b.css";\n.x {}\n',
    "file:///s/a.css": ".a {}",
    "file:///s/d/b.css": '@import "./c.css";\n.b {}',
    "file:///s/d/c.css": ".c {}",
  }
  const out = inlineImports(new URL("file:///s/app.css"), (u) => files[u.href]!)
  assert.equal(out, "/* head */\n.a {}\n.c {}\n.b {}\n.x {}\n")
})

test("the real app layer resolves to rules, with no import left", () => {
  const out = inlineImports(new URL("../../../../packages/strm-ui/src/app.css", import.meta.url))
  assert.doesNotMatch(out, /@import/)
  assert.match(out, /\.ui-nav__item/)
  assert.match(out, /\.ui-visually-hidden/)
})
