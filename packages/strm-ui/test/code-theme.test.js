import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { codeTheme } from "../src/code-theme.js"

const component = readFileSync(new URL("../src/tokens/component.css", import.meta.url), "utf8")
const settings = [...codeTheme.tokenColors.map((rule) => rule.settings), codeTheme.colors]
const colours = settings.flatMap((set) =>
  Object.entries(set)
    .filter(([key]) => key !== "fontStyle")
    .map(([, value]) => value)
)

// The theme names no colour of its own: every value is a ui-code token, and every token exists.
test("the code theme reads only ui-code tokens, all declared in component.css", () => {
  assert.ok(colours.length > 0)
  for (const value of colours) {
    const match = /^var\((--code-[a-z-]+)\)$/.exec(value)
    assert.ok(match, `${value} is not a ui-code token`)
    assert.match(component, new RegExp(`${match[1]}:`), `${match[1]} is not declared`)
  }
})
