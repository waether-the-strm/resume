// The HTML part of the feedback mail (#273). Quiet and typographic, in the site's voice.
//
// Mail clients ignore custom properties, web fonts and `light-dark()`, so every value here is
// the literal one a strm-ui token resolves to in the light theme (the source token is named
// beside each). A unit test reads `packages/strm-ui/src/tokens/primitives.css` and fails when
// this table drifts from it. Layout is tables with inline styles: no images, no tracking, no
// scripts. Light only; dark-mode styling is out of scope.

import { esc } from "./feedback-page.ts"

export const MAIL_COLORS = {
  /** --paper (paper-100) */
  paper: "#f6f4ef",
  /** --paper-raised (white) */
  card: "#ffffff",
  /** --ink (coal-900) */
  ink: "#161513",
  /** --ink-mute (stone-600) */
  mute: "#6b675f",
  /** --line (paper-300) */
  line: "#d8d3c8",
  /** --accent-text and --accent-fill (red-600) */
  accent: "#c2371d",
  /** --on-accent (white) */
  onAccent: "#ffffff",
} as const

/** --font and the label voice resolve to a monospace; body text is the system sans. */
const SANS = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`
const MONO = `ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace`

export interface MailHtmlNote {
  testerName: string
  /** Set only for a v2 note. */
  persona?: string | undefined
  /** Set only for a v2 note: the label of the variant that was rated. */
  variantRated?: string | undefined
  scores: { label: string; value: number }[]
  /** The label of the favourite variant. */
  favorite: string
  reasons: string[]
  comment: string
  device: string
  theme: string
  feedbackLang: string
  pageLang: string
}

const SCALE_MAX = 5

function label(text: string): string {
  return `<span style="font-family:${MONO};font-size:12px;line-height:1.4;letter-spacing:0.06em;text-transform:uppercase;color:${MAIL_COLORS.mute}">${esc(text)}</span>`
}

function dots(value: number): string {
  const cells: string[] = []
  for (let i = 1; i <= SCALE_MAX; i++) {
    const fill = i <= value ? MAIL_COLORS.accent : MAIL_COLORS.line
    cells.push(
      `<td width="18" height="6" bgcolor="${fill}" style="width:18px;height:6px;line-height:6px;font-size:0;background-color:${fill};border-radius:3px">&nbsp;</td>`
    )
    if (i < SCALE_MAX)
      cells.push(`<td width="4" style="width:4px;font-size:0;line-height:0">&nbsp;</td>`)
  }
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${cells.join("")}</tr></table>`
}

function scoreRow(row: { label: string; value: number }): string {
  return `<tr>
<td style="padding:0 16px 8px 0;width:96px;font-family:${MONO};font-size:13px;line-height:20px;color:${MAIL_COLORS.mute}">${esc(row.label)}</td>
<td style="padding:5px 12px 8px 0">${dots(row.value)}</td>
<td style="padding:0 0 8px 0;font-family:${MONO};font-size:13px;line-height:20px;color:${MAIL_COLORS.ink}">${row.value}/${SCALE_MAX}</td>
</tr>`
}

function fact(name: string, value: string): string {
  return `<tr><td style="padding:0 0 12px 0">${label(name)}<br><span style="font-family:${SANS};font-size:15px;line-height:1.5;color:${MAIL_COLORS.ink}">${esc(value)}</span></td></tr>`
}

/** Escaped, with line breaks kept: Outlook does not honour `white-space: pre-wrap`. */
function paragraphs(text: string): string {
  return esc(text.replace(/\r\n?/g, "\n")).replace(/\n/g, "<br>")
}

export function noteHtml(note: MailHtmlNote, url: string, action: string): string {
  const name = note.testerName || "Anonymous"
  const c = MAIL_COLORS
  const meta = [note.persona, note.variantRated ? `Rated variant ${note.variantRated}` : ""]
    .filter((part): part is string => Boolean(part))
    .join("  ·  ")
  const favourite =
    note.reasons.length > 0 ? `${note.favorite}: ${note.reasons.join(", ")}` : note.favorite
  const comment =
    note.comment.length > 0
      ? `<p style="margin:0;font-family:${SANS};font-size:17px;line-height:1.6;color:${c.ink}">${paragraphs(note.comment)}</p>`
      : `<p style="margin:0;font-family:${SANS};font-size:17px;line-height:1.6;color:${c.mute}">No comment.</p>`
  const footer = `${note.device} · ${note.theme} · feedback ${note.feedbackLang}, page ${note.pageLang}`
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(`Feedback from ${name}`)}</title>
</head>
<body style="margin:0;padding:0;background-color:${c.paper}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${c.paper}" style="background-color:${c.paper}">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" bgcolor="${c.card}" style="width:100%;max-width:560px;background-color:${c.card};border-radius:18px">
<tr><td style="padding:32px 28px 8px 28px">
${label("strm.dev feedback")}
<h1 style="margin:8px 0 0 0;font-family:${SANS};font-size:28px;line-height:1.2;font-weight:600;letter-spacing:-0.025em;color:${c.ink}">${esc(name)}</h1>
${meta ? `<p style="margin:8px 0 0 0;font-family:${SANS};font-size:15px;line-height:1.5;color:${c.mute}">${esc(meta)}</p>` : ""}
</td></tr>
<tr><td style="padding:20px 28px 4px 28px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
${note.scores.map(scoreRow).join("\n")}
</table>
</td></tr>
<tr><td style="padding:16px 28px 0 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${fact("Favourite", favourite)}
</table>
</td></tr>
<tr><td style="padding:8px 28px 8px 28px">
${comment}
</td></tr>
<tr><td style="padding:24px 28px 8px 28px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td bgcolor="${c.accent}" style="background-color:${c.accent};border-radius:8px"><a href="${esc(url)}" style="display:inline-block;padding:12px 22px;font-family:${SANS};font-size:15px;line-height:1.2;font-weight:600;color:${c.onAccent};text-decoration:none">${esc(action)}</a></td>
</tr></table>
</td></tr>
<tr><td style="padding:24px 28px 28px 28px;border-top:0">
<p style="margin:0;font-family:${MONO};font-size:12px;line-height:1.5;color:${c.mute}">${esc(footer)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}
