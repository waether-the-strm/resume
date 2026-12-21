// The app layer of strm-ui (`@strm/ui/app.css`: the primitives of the private dashboard, #496) as
// one file. The Worker's pages under /_/ cannot import CSS through Vite, and the public pages
// must not carry it (the CSS budget, tests/perf-budget.ts), so the build writes it to
// `dist/_/app.css`: behind the Worker's gate on every stage, linked by the private frame.
// strm-ui has no build step, so this only inlines its relative `@import` lines, in order.

import { readFileSync } from "node:fs"

/** The path the Worker links, on every stage. */
export const APP_CSS_PATH = "/_/app.css"

const IMPORT = /^@import\s+"(\.[^"]+)";\s*$/gm

/** `file` with every relative `@import "./x.css";` replaced by that file, recursively. */
export function inlineImports(
  file: URL,
  read: (url: URL) => string = (u) => readFileSync(u, "utf8")
): string {
  return read(file).replace(IMPORT, (_, path: string) => inlineImports(new URL(path, file), read))
}
