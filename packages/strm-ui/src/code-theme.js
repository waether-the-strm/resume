/*
 * Code theme: the colours of a code sample, as a TextMate theme that a highlighter (Shiki, the one
 * Astro ships) reads. It names no colour of its own: every role is a token of
 * `ui-code`, declared in components/code.css, so a sample follows the theme and the motion axes like every
 * other primitive, and keeps 4.5:1 because the roles read text partners.
 *
 * Colour only where it means something, in the language of the structure scene: elements
 * (tags, type selectors) in `--code-element`, names the system gives (classes, in markup and in
 * selectors) in `--code-name`, tokens (custom properties) in `--code-token`. Keywords are set in
 * weight, not colour; comments and punctuation step back to `--code-quiet`; the rest is ink.
 *
 *   import { codeTheme } from "@strm/ui/code-theme.js"
 *   <Code code={markup} lang="html" theme={codeTheme} />
 */
const role = (name) => `var(--code-${name})`

export const codeTheme = {
  name: "strm-ui",
  type: "light",
  colors: {
    "editor.foreground": role("ink"),
    "editor.background": role("paper"),
  },
  tokenColors: [
    { settings: { foreground: role("ink"), background: role("paper") } },
    {
      scope: ["comment", "punctuation.definition.comment"],
      settings: { foreground: role("quiet"), fontStyle: "italic" },
    },
    {
      scope: [
        "punctuation",
        "meta.brace",
        "punctuation.definition.tag",
        "punctuation.separator",
        "punctuation.terminator",
      ],
      settings: { foreground: role("quiet") },
    },
    {
      scope: ["entity.name.tag", "support.class.component"],
      settings: { foreground: role("element") },
    },
    {
      scope: [
        "meta.attribute.class string",
        "entity.other.attribute-name.class",
        "entity.other.attribute-name.id",
        "entity.other.attribute-name.pseudo-class",
      ],
      settings: { foreground: role("name") },
    },
    {
      scope: ["variable.css", "variable.argument.css", "support.type.custom-property"],
      settings: { foreground: role("token") },
    },
    {
      scope: ["keyword", "storage", "keyword.control.at-rule"],
      settings: { fontStyle: "bold" },
    },
  ],
}
