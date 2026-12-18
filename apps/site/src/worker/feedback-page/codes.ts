// The codes the panel shares (#358): one way to draw each kind of information, so the sections
// only apply them. The colours are local to the panel until #351 lifts them into strm-ui.

import type { FlagId } from "@strm/feedback"
import { FLAG_LABELS, FLAG_RULES_TEXT, FLAG_SHORT } from "../feedback-labels.ts"
import { esc, formatDate } from "./shared.ts"

/** Style: the colour block, written once as `light-dark()`, and the marks that use it. */
export const codesStyle = `/* Local to the panel until #351 lifts them into strm-ui. */
:root{--fr-scale:light-dark(#4d443a,var(--ink));--fr-scale-0:light-dark(#d6cfc3,transparent);--fr-bar:light-dark(#8f8678,var(--ink-mute));--fr-warn-fill:light-dark(#f6cf47,#3a3020);--fr-warn-on:light-dark(#3d2c00,#e6c376);--fr-warn-text:light-dark(#7a5400,#e6c376);--fr-danger-fill:#d90429;--fr-danger-on:#fff;--fr-danger-text:light-dark(#c8102e,#ff4d5e);--fr-who:light-dark(var(--p-steel-600),var(--p-steel-300));--fr-ok:light-dark(var(--p-moss-600),var(--p-moss-300))}
.fr-tone{background:color-mix(in oklab,var(--fr-scale) var(--tone,100%),var(--fr-scale-0))}
.fr-badge{display:inline-block;box-sizing:border-box;min-inline-size:2.25rem;padding:0 var(--space-tight);text-align:center;border-radius:var(--radius-mark);background:var(--fr-warn-fill);color:var(--fr-warn-on);font-variation-settings:"MONO" var(--voice-mono),"wght" 600;font-size:var(--type-micro-size);line-height:1.5;letter-spacing:0;text-decoration:none;white-space:nowrap;cursor:help}
.fr-letter{font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-ico{flex:none;inline-size:1rem;block-size:1rem;color:var(--ink-mute)}
.fr-sw{flex:none;display:inline-block;inline-size:var(--space-snug);block-size:var(--space-snug);border-radius:var(--radius-mark);align-self:center}
.fr-sw.is-void{background:repeating-linear-gradient(135deg,var(--ink-soft) 0 2px,transparent 2px 5px)}`

/** The short flag: a badge; the full name and its rule are in the title. */
export function flagBadge(flag: FlagId): string {
  return `<abbr class="fr-badge" title="${esc(`${FLAG_LABELS[flag]}: ${FLAG_RULES_TEXT[flag]}`)}">${esc(FLAG_SHORT[flag])}</abbr>`
}

/** `Def` for Default, the name when it has up to 3 characters, else its first 3. */
export function variantLetter(name: string): string {
  if (name === "Default") return "Def"
  return [...name].slice(0, 3).join("")
}

export function letterMark(name: string): string {
  return `<span class="fr-letter" title="${esc(`Variant ${name}`)}">${esc(variantLetter(name))}</span>`
}

const ICONS = {
  phone: '<rect x="5" y="1.5" width="6" height="13" rx="1.5"/><path d="M7.25 12.25h1.5"/>',
  tablet: '<rect x="3" y="1.5" width="10" height="13" rx="1.5"/><path d="M7.25 12.25h1.5"/>',
  desktop: '<rect x="1.5" y="2.5" width="13" height="8.5" rx="1"/><path d="M5.5 14h5M8 11v3"/>',
}

export function deviceIcon(kind: "phone" | "tablet" | "desktop", title: string): string {
  return `<svg class="fr-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>${ICONS[kind] ?? ICONS.desktop}</svg>`
}

function shortTime(iso: string, parts: Intl.DateTimeFormatOptions): string {
  const known = formatDate(iso) !== "unknown time"
  if (!known) return `<time title="unknown time">unknown time</time>`
  const text = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", ...parts }).format(
    new Date(iso)
  )
  return `<time datetime="${esc(iso)}" title="${esc(formatDate(iso))}">${esc(text)}</time>`
}

/** `11 Dec, 00:54`: the clock and zone of `formatDate`, without the year. */
export function shortDate(iso: string): string {
  return shortTime(iso, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

/** `11 Dec`: day and month alone. */
export function shortDay(iso: string): string {
  return shortTime(iso, { day: "numeric", month: "short" })
}

/** The tone of a score from 1 to 5, as a share of the scale. Clamped. */
export function scoreTone(score: number): string {
  const tones = ["26%", "40%", "56%", "76%", "100%"]
  const index = Math.min(5, Math.max(1, Math.round(Number.isFinite(score) ? score : 1))) - 1
  return tones[index] as string
}
