// The variants: one row of cards beside a rail of labels (#360). The server renders every card
// open; the script folds all but three into strips. Quotes sit in a native details under each card.

import {
  summariseVariants,
  type FeedbackConfig,
  type FlagId,
  type VariantSummary,
} from "@strm/feedback"
import type { Note } from "../feedback-data.ts"
import {
  FLAG_LABELS,
  FLAG_RULES_TEXT,
  SCALE_NAMES,
  STATUS_WORDS,
  personaLine,
  reasonName,
  variantName,
} from "../feedback-labels.ts"
import { flagBadge, scoreTone, variantLetter } from "./codes.ts"
import { esc, noteId } from "./shared.ts"

const OPEN_CARDS = 3
/** Bubbles shown before "+N more". */
const SHOWN_QUOTES = 3
const FLAG_ORDER: FlagId[] = ["not-convinced", "feels-junior", "quick-scan"]

export function renderMatrix(notes: Note[], config: FeedbackConfig): string {
  // No note at all: one calm line instead of empty cards, a row, a key and a control.
  if (notes.length === 0) {
    return `<section class="fr-matrix" id="variants" aria-labelledby="matrix-h">
  <div class="fr-matrix-head">
    <h2 id="matrix-h" class="fr-h2">Variants <span class="fr-count">0</span></h2>
  </div>
  <p class="fr-empty">${esc(STATUS_WORDS.variants.noNotes)}.</p>
</section>`
  }
  const summaries = summariseVariants(notes, config)
  const onlyOne = notes.filter((n) => n.favorite === "one").length
  const maxFav = Math.max(1, ...summaries.map((s) => s.favoriteVotes))
  const leadFav = Math.max(0, ...summaries.map((s) => s.favoriteVotes))
  // Which stay open: most favourite votes, then most ratings, then the configured order.
  const ranked = summaries
    .map((_, i) => i)
    .sort(
      (a, b) =>
        (summaries[b]?.favoriteVotes ?? 0) - (summaries[a]?.favoriteVotes ?? 0) ||
        (summaries[b]?.testers ?? 0) - (summaries[a]?.testers ?? 0) ||
        a - b
    )
  const open = new Set(ranked.slice(0, OPEN_CARDS))
  const scales = config.scales
  const rail = `<div class="fr-vrail"><span class="fr-vrail-key"><button type="button" class="fr-info" popovertarget="fr-key"><i aria-hidden="true">i</i>Key</button></span><span class="fr-vrail-fav">Favourite</span>${scales
    .map(
      (s) =>
        `<span>${esc(SCALE_NAMES[s.id] ?? s.id)}<small><span>${esc(s.anchors.low.en)} →</span> <span>${esc(s.anchors.high.en)}</span></small></span>`
    )
    .join("")}<span class="fr-vrail-fr">Friction</span></div>`
  const cards = summaries
    .map((summary, i) =>
      renderVariant(summary, notes, config, {
        maxFav,
        lead: summary.favoriteVotes > 0 && summary.favoriteVotes === leadFav,
        folded: !open.has(i),
      })
    )
    .join("\n")
  const spoken = `Each tester rated one variant. Counts per score; an average appears from 5 notes. Favourite votes count any variant a tester named, rated or not${onlyOne > 0 ? `; ${onlyOne} ${onlyOne === 1 ? "tester" : "testers"} saw only one` : ""}.`
  return `<section class="fr-matrix" id="variants" aria-labelledby="matrix-h">
  <div class="fr-matrix-head">
    <h2 id="matrix-h" class="fr-h2">Variants <span class="fr-count">${notes.length}</span></h2>
    ${summaries.length > OPEN_CARDS ? `<button type="button" class="fr-vall" id="fr-vall" data-total="${summaries.length}" data-top="${OPEN_CARDS}">Show all ${summaries.length}</button>` : ""}
  </div>
  <p class="fr-sr fr-matrix-note">${esc(spoken)}</p>
  <div class="fr-vscroll" tabindex="0" role="region" aria-label="Variants compared">
    <div class="fr-vrow" style="--fr-vrows:${scales.length + 3}">
${rail}
${cards}
    </div>
  </div>
  ${renderKey(spoken)}
</section>`
}

/** The key: a popover drawn in the codes it explains. Opens without script. */
function renderKey(spoken: string): string {
  const row = (mark: string, title: string, text: string) =>
    `<div class="fr-pop-row">${mark}<p><b>${esc(title)}</b>${esc(text)}</p></div>`
  const strip = `<span class="fr-dist" aria-hidden="true">${[30, 45, 60, 80, 100]
    .map((h, i) => `<b><i class="fr-tone" style="--tone:${scoreTone(i + 1)};--h:${h}%"></i></b>`)
    .join("")}</span>`
  const flags = FLAG_ORDER.map((flag) =>
    row(flagBadge(flag), FLAG_LABELS[flag], FLAG_RULES_TEXT[flag])
  ).join("")
  return `<div id="fr-key" class="fr-pop" popover aria-label="Key to the variants">
    ${row(strip, "Ratings, 1 \u2192 5", "Share of the ratings at each score. Darker is higher.")}
    ${row('<span class="fr-vnum">3.8</span>', "Average", "Shown from 5 ratings.")}
    ${row('<span class="fr-vtrack fr-pop-lead" aria-hidden="true"><i style="inline-size:100%"></i></span>', "Most favourite votes", "The leader's bar is in the accent colour.")}
    ${row('<span class="fr-pop-fold" aria-hidden="true"><b>A</b><span>3</span></span>', "A folded card", "Its letter, its favourite votes, a bar of them, and how many notes were flagged.")}
    <hr>
    ${flags}
    <hr>
    ${row('<span class="fr-pop-who" aria-hidden="true"></span>', "One person's ratings", "Hover or focus a quote, or tap it, to light that person's score in each bar.")}
    <p class="fr-pop-note">${esc(spoken)}</p>
  </div>`
}

interface CardOptions {
  maxFav: number
  lead: boolean
  folded: boolean
}

function flagCounts(own: Note[]): [FlagId, number][] {
  const tally = new Map<FlagId, number>()
  for (const note of own) for (const flag of note.flags) tally.set(flag, (tally.get(flag) ?? 0) + 1)
  return [...tally].sort((a, b) => b[1] - a[1])
}

function renderVariant(
  summary: VariantSummary,
  notes: Note[],
  config: FeedbackConfig,
  options: CardOptions
): string {
  const name = variantName(summary.variant)
  const id = esc(summary.variant || "default")
  const letter = variantLetter(name)
  const own = notes.filter((n) => n.variantRated === summary.variant)
  const flags = flagCounts(own)
  const flagged = flags.reduce((sum, [, n]) => sum + n, 0)
  const share = Math.round((summary.favoriteVotes / options.maxFav) * 100)
  const words = summary.reasons.map((r) => `${reasonName(config, r.id)} ${r.count}`).join(" · ")
  const body =
    summary.testers === 0
      ? `<p class="fr-vnone" style="grid-row:3 / span ${config.scales.length}">Nobody rated this one yet.</p>`
      : summary.scales.map((s) => renderScale(s, summary.testers)).join("")
  // Flagged quotes first, then the others in their order.
  const quotes = own.filter((n) => n.friction.trim() !== "")
  quotes.sort((a, b) => Number(b.flags.length > 0) - Number(a.flags.length > 0))
  const extra = quotes.length - SHOWN_QUOTES
  const flagLines = flags
    .map(
      ([flag, n]) =>
        `<p class="fr-vflag"><span>${flagBadge(flag)}<span>${esc(FLAG_LABELS[flag])}</span></span><span class="fr-vnum">${n}</span></p>`
    )
    .join("")
  const quoteList =
    quotes.length === 0
      ? ""
      : `<details class="fr-vquotes"><summary>${quotes.length} friction ${quotes.length === 1 ? "quote" : "quotes"}</summary><ul class="fr-quotes" id="q-${id}" aria-label="Friction under ${esc(name)}">${quotes.map((n, k) => renderQuote(n, noteId(notes, notes.indexOf(n)), config, summary, k >= SHOWN_QUOTES)).join("")}</ul>${extra > 0 ? `<button type="button" class="fr-more" aria-controls="q-${id}" aria-expanded="false" data-n="${extra}">+${extra} more</button>` : ""}</details>`
  return `<article class="fr-variant fr-vcard${options.lead ? " is-lead" : ""}" data-variant="${id}" data-default="${options.folded ? "min" : "open"}" aria-labelledby="v-${id}-h">
  <button type="button" class="fr-vstrip" aria-expanded="false" hidden><span class="fr-sr">Show </span><span class="fr-vstrip-name${[...letter].length > 1 ? " is-long" : ""}">${esc(letter)}</span><span class="fr-sr">, favourite votes </span><span class="fr-vnum">${summary.favoriteVotes}</span><span class="fr-vstrip-bar" aria-hidden="true"><i style="--h:${share}%"></i></span>${flagged ? `<span class="fr-vstrip-warn" title="${flagged} flagged">${flagged}<span class="fr-sr"> flagged</span></span>` : ""}<span class="fr-sr">, ${summary.testers} rated</span><span class="fr-vstrip-plus" aria-hidden="true">+</span></button>
  <header class="fr-vhead">
    <h3 class="fr-h3-plain" id="v-${id}-h">${esc(name)}</h3>
    <p class="fr-meta"><strong class="fr-testers">${summary.testers}</strong> rated</p>
    <button type="button" class="fr-vfold" aria-expanded="true" aria-label="Fold ${esc(name)}" title="Fold">\u2212</button>
  </header>
  <div class="fr-vfav">
    <p class="fr-vfav-line"><span class="fr-vtrack" aria-hidden="true"><i style="inline-size:${share}%"></i></span><span class="fr-vnum"><span class="fr-sr">Favourite </span>${summary.favoriteVotes}</span></p>
    <p class="fr-vwords">${words ? esc(words) : "No reasons given"}</p>
  </div>
  ${body}
  <div class="fr-vfriction">${flags.length ? `<div class="fr-vflags">${flagLines}</div>` : ""}${quoteList}</div>
</article>`
}

function renderScale(scale: VariantSummary["scales"][number], testers: number): string {
  const label = SCALE_NAMES[scale.scale] ?? scale.scale
  const bars = scale.counts
    .map((count, i) => {
      const height = testers === 0 ? 0 : Math.round((count / testers) * 100)
      return `<b title="score ${scale.min + i}: ${count}"><i class="fr-tone" style="--tone:${scoreTone(scale.min + i)};--h:${height}%"></i></b>`
    })
    .join("")
  const spoken = scale.counts.map((count, i) => `${scale.min + i}: ${count}`).join(", ")
  const average =
    scale.average === null
      ? `<span class="fr-vnum" aria-hidden="true"></span>`
      : `<span class="fr-vnum"><span class="fr-sr">average </span>${scale.average}</span>`
  return `<div class="fr-vaxis" data-scale="${esc(scale.scale)}"><span class="fr-dist" role="img" aria-label="${esc(label)}, notes per score. ${esc(spoken)}">${bars}</span>${average}</div>`
}

function renderQuote(
  note: Note,
  id: string,
  config: FeedbackConfig,
  summary: VariantSummary,
  more: boolean
): string {
  const who = note.testerName || note.signature || "Anonymous"
  // The author's three scores, as the index of the bar each one falls in, in the order of the
  // histograms. The note holds the figures; the page only points at the bars.
  const scores = summary.scales
    .map((scale) => {
      const raw = (note.scores as unknown as Record<string, number>)[scale.scale]
      const index = Math.round(Number(raw)) - scale.min
      return Number.isFinite(index) && index >= 0 && index < scale.counts.length ? index : -1
    })
    .join(" ")
  const badges = note.flags.map((flag) => flagBadge(flag)).join("")
  return `<li class="fr-quote${more ? " is-more" : ""}" data-bars="${scores}"><blockquote class="fr-quote-text"><span class="fr-clamp">${esc(note.friction)}</span></blockquote><p class="fr-meta fr-quote-by"><a href="#${esc(id)}">${esc(who)}</a><span>${esc(personaLine(config, note.persona, note.personaNote))}</span>${badges}</p></li>`
}

/** Style: the variants row, the rail and the cards. */
export const variantsStyle = `.fr-matrix{border-block-start:1px solid var(--line);margin-block-start:var(--space-block)}
.fr-matrix-head{display:flex;align-items:center;justify-content:space-between;gap:var(--space-base);padding-block-start:var(--space-base)}
.fr-vall{font:inherit;color:var(--ink);background:none;border:0;padding:var(--space-tight) 0;min-block-size:2.75rem;text-decoration:underline;text-underline-offset:.2em;cursor:pointer}
html:not(.js) .fr-vall,html:not(.js) .fr-vfold{display:none}
.fr-vall:focus-visible,.fr-vfold:focus-visible,.fr-vstrip:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
/* The row spans the main column edge to edge, into its padding (--pf-gutter, the frame's); its first column starts at the column's left edge. */
.fr-vscroll{position:relative;inline-size:calc(100cqw + 2 * var(--pf-gutter,var(--space-base)));margin-inline-start:calc(-1 * var(--pf-gutter,var(--space-base)));box-sizing:border-box;overflow-x:auto;padding:var(--space-tight) var(--pf-gutter,var(--space-base)) var(--space-snug);scroll-padding-inline-start:calc(var(--pf-gutter,var(--space-base)) + 5.25rem + var(--space-snug))}
.fr-vrow{--fr-vcol:13.5rem;--fr-vrail:12.5rem;display:grid;grid-auto-flow:column;grid-template-rows:repeat(var(--fr-vrows,6),auto);grid-template-columns:var(--fr-vrail);grid-auto-columns:auto;gap:var(--space-snug);inline-size:max-content;margin-inline:0}
@container (max-width:47.99rem){.fr-vrow{--fr-vcol:11rem;--fr-vrail:5.25rem}}
.fr-vrail{display:grid;grid-row:1/-1;grid-template-rows:subgrid;position:sticky;inset-inline-start:0;z-index:1;box-sizing:border-box;padding:var(--space-base) var(--space-snug) var(--space-base) 0;background:var(--paper);box-shadow:calc(var(--pf-gutter,var(--space-base)) * -1) 0 0 var(--paper);font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink)}
.fr-vrail>span{display:grid;align-content:end}
.fr-vrail>.fr-vrail-key,.fr-vrail>.fr-vrail-fav{align-content:start}
.fr-vrail>.fr-vrail-fr{align-content:start;padding-block-start:var(--space-snug)}
.fr-vrail>span{min-inline-size:0}
.fr-vrail small{display:block;overflow-wrap:anywhere;font-size:var(--type-micro-size);line-height:var(--type-micro-leading);color:var(--ink-mute)}
.fr-vrail small>span{display:block}
@container (max-width:47.99rem){.fr-vrail small{display:none}}
.fr-vcard{display:grid;grid-row:1/-1;grid-template-rows:subgrid;grid-template-columns:minmax(0,1fr);inline-size:var(--fr-vcol);padding:var(--space-base);box-sizing:border-box;min-inline-size:0;overflow:hidden;background:var(--paper-raised);border-radius:var(--radius-panel);transition:inline-size var(--motion-micro) var(--ease-out)}
.fr-vcard>:not(.fr-vstrip){transition:opacity var(--motion-micro) var(--ease-out),display var(--motion-micro) allow-discrete}
@starting-style{.fr-vcard>:not(.fr-vstrip){opacity:0}}
.fr-vcard.is-min{inline-size:3.5rem;padding:0}
.fr-vcard.is-min>:not(.fr-vstrip){display:none;opacity:0}
.fr-vstrip{display:none;grid-row:1/-1;inline-size:100%;font:inherit;color:var(--ink);background:none;border:0;border-radius:var(--radius-panel);padding:var(--space-base) 0;cursor:pointer;justify-items:center;align-content:start;gap:var(--space-snug)}
.fr-vcard.is-min>.fr-vstrip{display:grid}
.fr-vstrip-name{font-variation-settings:"MONO" var(--voice-sans),"wght" 650;font-size:var(--type-lead-size);line-height:1.2}
/* A longer letter ("Def") stays upright, smaller, on the same line as the others. */
.fr-vstrip-name.is-long{font-size:var(--type-body-size);line-height:calc(var(--type-lead-size) * 1.2)}
.fr-vstrip-bar{inline-size:var(--space-tight);block-size:3.5rem;background:var(--line);border-radius:var(--radius-pill);display:flex;align-items:end;overflow:hidden}
.fr-vstrip-bar i{display:block;inline-size:100%;block-size:var(--h);background:var(--fr-bar);border-radius:var(--radius-pill)}
.fr-vcard.is-lead .fr-vstrip-bar i{background:var(--accent)}
.fr-vstrip-warn{min-inline-size:1.5rem;padding:0 var(--space-tight);box-sizing:border-box;text-align:center;border-radius:var(--radius-control);background:var(--fr-warn-fill);color:var(--fr-warn-on);font-size:var(--type-label-size);line-height:1.6}
.fr-vstrip-plus{color:var(--ink-mute);font-variation-settings:"MONO" var(--voice-mono)}
.fr-vhead{display:flex;gap:var(--space-snug);align-items:baseline}
.fr-vhead h3{margin:0;margin-inline-end:auto}
.fr-vhead p{margin:0;white-space:nowrap}
.fr-vfold{font:inherit;color:var(--ink-mute);background:none;border:0;padding:0;inline-size:1.5rem;block-size:1.5rem;margin-inline-end:calc(var(--space-tight) * -1);cursor:pointer;font-variation-settings:"MONO" var(--voice-mono);position:relative}
.fr-vfold::after{content:"";position:absolute;inset:-.625rem}
.fr-testers,.fr-vnum{font-variation-settings:"MONO" var(--voice-mono),"wght" 650;color:var(--ink)}
.fr-vfav{display:grid;gap:var(--space-hair);align-content:start;padding-block-end:var(--space-snug);border-block-end:1px solid var(--line)}
.fr-vfav-line,.fr-vaxis{display:grid;grid-template-columns:minmax(0,1fr) 1.75rem;gap:var(--space-snug);align-items:center;margin:0}
.fr-vaxis{align-items:end}
.fr-vfav-line .fr-vnum,.fr-vaxis .fr-vnum{text-align:end}
.fr-vaxis .fr-vnum{line-height:1;font-size:var(--type-label-size)}
.fr-vtrack{display:block;block-size:var(--space-tight);background:var(--line);border-radius:var(--radius-pill);overflow:hidden}
.fr-vtrack i{display:block;block-size:100%;background:var(--fr-bar);border-radius:var(--radius-pill)}
.fr-vcard.is-lead .fr-vtrack i{background:var(--accent)}
.fr-vwords{margin:0;font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);min-block-size:var(--type-label-leading)}
.fr-dist{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:var(--space-hair);block-size:1.75rem}
.fr-dist>b{display:flex;align-items:end;block-size:100%;border-block-end:2px solid var(--line)}
.fr-dist i{display:block;inline-size:100%;block-size:var(--h);border-radius:var(--radius-mark) var(--radius-mark) 0 0}
.fr-vnone{grid-row:3/6;align-self:center;margin:0;color:var(--ink-mute);font-size:var(--type-label-size)}
.fr-vfriction{display:grid;gap:var(--space-tight);align-content:start;padding-block-start:var(--space-snug);border-block-start:1px solid var(--line);font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking)}
.fr-vfriction p{margin:0}
.fr-vflags{display:grid;gap:var(--space-tight);padding-block-end:var(--space-hair);color:var(--fr-warn-text)}
.fr-vflag{display:flex;justify-content:space-between;align-items:baseline;gap:var(--space-snug)}
.fr-vflag>span:first-child{display:flex;gap:var(--space-tight);align-items:baseline}
.fr-vflag .fr-badge{flex:none}
.fr-vflag .fr-vnum{color:inherit}
.fr-vquotes>summary{cursor:pointer;color:var(--ink-mute);min-block-size:2.75rem;display:flex;align-items:center;gap:var(--space-tight)}
.fr-vquotes>summary::marker{content:""}
.fr-vquotes>summary::after{content:"+";font-variation-settings:"MONO" var(--voice-mono)}
.fr-vquotes[open]>summary::after{content:"\\2212"}
.fr-vall,.fr-vfold,.fr-vstrip{transition:color var(--motion-micro) var(--ease-out),opacity var(--motion-micro) var(--ease-out)}
.fr-tags{display:flex;flex-wrap:wrap;gap:var(--space-tight)}
.fr-h3-plain{font-size:var(--type-lead-size);line-height:1.2;font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-quotes{display:grid;gap:var(--space-snug);margin:0;padding:0;list-style:none}
.fr-quote{display:grid;gap:var(--space-hair);justify-items:start;min-inline-size:0}
.fr-quote-text{margin:0;display:block;padding:var(--space-tight) var(--space-snug);background:var(--paper);border-radius:var(--radius-panel);border-end-start-radius:var(--radius-mark);font-size:var(--type-label-size);line-height:var(--type-body-leading);letter-spacing:normal;color:var(--ink);white-space:pre-line;overflow-wrap:anywhere;box-shadow:inset 0 0 0 0 var(--fr-who);transition:box-shadow var(--motion-micro) var(--ease-out)}
.fr-clamp{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:5;line-clamp:5;overflow:hidden}
.fr-quote.is-on .fr-quote-text{box-shadow:inset 2px 0 0 0 var(--fr-who)}
.fr-quote-by{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-tight);align-items:center;padding-inline-start:var(--space-snug);overflow-wrap:anywhere;white-space:normal}
.fr-quote-by a{color:var(--ink)}
html.js .fr-quotes:not(.is-all)>.is-more{display:none}
html:not(.js) .fr-more{display:none}
.fr-quotes.is-all{max-block-size:22rem;overflow-y:auto;overscroll-behavior:contain;padding-inline-end:var(--space-tight);padding-block-end:var(--space-base);mask-image:linear-gradient(black calc(100% - 1.5rem),transparent)}
.fr-more{justify-self:start;font:inherit;color:var(--ink);background:none;border:0;padding:0;min-block-size:2.75rem;text-decoration:underline;text-underline-offset:.2em;cursor:pointer;transition:color var(--motion-micro) var(--ease-out)}
.fr-more:focus-visible,.fr-info:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.fr-dist>b,.fr-dist i{transition:border-color var(--motion-micro) var(--ease-out),background-color var(--motion-micro) var(--ease-out)}
.fr-dist>b.is-hit{border-block-end-color:var(--fr-who)}
.fr-dist>b.is-hit i{background:var(--fr-who)}
.fr-info{font:inherit;color:var(--ink);background:none;border:0;padding:0;min-block-size:2.75rem;display:inline-flex;align-items:center;gap:var(--space-tight);cursor:pointer;justify-self:start;anchor-name:--fr-key}
.fr-info i{display:inline-grid;place-items:center;inline-size:1.375rem;block-size:1.375rem;border-radius:50%;border:1px solid var(--ink-mute);font-style:normal;font-variation-settings:"MONO" var(--voice-mono),"wght" 600;font-size:var(--type-micro-size);line-height:1}
.fr-pop{box-sizing:border-box;inset:0;inline-size:min(23rem,calc(100vw - 2rem));max-block-size:calc(100dvh - 2rem);overflow-y:auto;margin:auto;padding:var(--space-base);border:0;border-radius:var(--radius-panel);background:var(--paper-raised);color:var(--ink);box-shadow:var(--shadow-raised);font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking)}
.fr-pop:popover-open{display:grid;gap:var(--space-snug)}
@media (min-width:48rem){@supports (position-anchor:--fr-key){.fr-pop{position-anchor:--fr-key;inset:auto;inset-block-start:calc(anchor(bottom) + var(--space-tight));inset-inline-start:max(var(--space-snug),min(anchor(left),calc(100vw - 23rem - var(--space-snug))));margin:0;position-try-fallbacks:flip-block}}}
.fr-pop-row{display:grid;grid-template-columns:3.5rem minmax(0,1fr);gap:var(--space-snug);align-items:center}
.fr-pop-row>:first-child{justify-self:start}
.fr-pop-row p{margin:0;color:var(--ink-mute)}
.fr-pop-row p b{display:block;color:var(--ink);font-weight:inherit;font-variation-settings:"MONO" var(--voice-sans),"wght" 600}
.fr-pop .fr-dist{inline-size:3.5rem;block-size:1.25rem}
.fr-pop .fr-vnum{font-size:var(--type-label-size)}
.fr-pop-lead{inline-size:3.5rem}
.fr-pop-lead i{background:var(--accent)}
.fr-pop-fold{display:inline-flex;gap:var(--space-tight);align-items:baseline}
.fr-pop-fold b{font-variation-settings:"MONO" var(--voice-sans),"wght" 650;color:var(--ink)}
.fr-pop-fold span{font-variation-settings:"MONO" var(--voice-mono),"wght" 650;color:var(--ink)}
.fr-pop-who{display:block;inline-size:.75rem;block-size:1.25rem;background:var(--fr-who);border-radius:var(--radius-mark) var(--radius-mark) 0 0}
.fr-pop hr{border:0;border-block-start:1px solid var(--line);margin:0;inline-size:100%}
.fr-pop-note{margin:0;color:var(--ink-mute)}`

/** Script: folds the cards. Server-rendered cards are all open; this folds all but the top three. */
export const variantsScript = `// The variants row: three cards open, the rest upright strips. Kept in this browser.
{
  const all = document.getElementById("fr-vall")
  const cards = [...document.querySelectorAll(".fr-vcard")]
  const KEY = "fr-variants"
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {} } catch { return {} } }
  const write = () => {
    const state = {}
    for (const card of cards) state[card.dataset.variant] = !card.classList.contains("is-min")
    try { localStorage.setItem(KEY, JSON.stringify(state)) } catch {}
  }
  const set = (card, open, focus) => {
    const strip = card.querySelector(".fr-vstrip")
    const fold = card.querySelector(".fr-vfold")
    card.classList.toggle("is-min", !open)
    strip.hidden = open
    strip.setAttribute("aria-expanded", String(open))
    fold.setAttribute("aria-expanded", String(open))
    for (const part of card.children) if (part !== strip) part.inert = !open
    if (focus) (open ? fold : strip).focus()
  }
  const sync = () => {
    if (!all) return
    const folded = cards.some((card) => card.classList.contains("is-min"))
    all.textContent = folded ? "Show all " + all.dataset.total : "Show " + all.dataset.top
  }
  const saved = read()
  for (const card of cards) {
    const kept = saved[card.dataset.variant]
    set(card, typeof kept === "boolean" ? kept : card.dataset.default !== "min", false)
  }
  sync()
  document.querySelector(".fr-vrow")?.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest(".fr-vstrip, .fr-vfold") : null
    if (!button) return
    set(button.closest(".fr-vcard"), button.classList.contains("fr-vstrip"), true)
    write()
    sync()
  })
  if (all) all.addEventListener("click", () => {
    const folded = cards.some((card) => card.classList.contains("is-min"))
    for (const card of cards) set(card, folded || card.dataset.default !== "min", false)
    write()
    sync()
  })

  // "+N more": the rest of the quotes in a box that scrolls inside the card.
  document.querySelector(".fr-vrow")?.addEventListener("click", (event) => {
    const more = event.target instanceof Element ? event.target.closest(".fr-more") : null
    if (!more) return
    const list = document.getElementById(more.getAttribute("aria-controls"))
    const all = list.classList.toggle("is-all")
    more.setAttribute("aria-expanded", String(all))
    more.textContent = all ? "Show 3" : "+" + more.dataset.n + " more"
    if (!all) list.scrollTop = 0
  })
  // A quote lights its author's score in each of the card's bars. Hover or focus; a tap pins it.
  const light = (card) => {
    const bars = [...card.querySelectorAll(".fr-vaxis .fr-dist")]
    for (const b of card.querySelectorAll(".fr-dist > b.is-hit")) b.classList.remove("is-hit")
    for (const li of card.querySelectorAll(".fr-quote.is-on")) {
      li.dataset.bars.split(" ").forEach((n, k) => bars[k]?.children[Number(n)]?.classList.add("is-hit"))
    }
  }
  const setOn = (li, on) => {
    li.classList.toggle("is-on", on)
    light(li.closest(".fr-vcard"))
  }
  const quote = (event) => event.target instanceof Element ? event.target.closest(".fr-quote") : null
  const row = document.querySelector(".fr-vrow")
  row?.addEventListener("mouseover", (event) => { const li = quote(event); if (li) setOn(li, true) })
  row?.addEventListener("mouseout", (event) => { const li = quote(event); if (li && !li.dataset.pin && !li.contains(event.relatedTarget) && !li.matches(":focus-within")) setOn(li, false) })
  row?.addEventListener("focusin", (event) => { const li = quote(event); if (li) setOn(li, true) })
  row?.addEventListener("focusout", (event) => { const li = quote(event); if (li && !li.dataset.pin && !li.contains(event.relatedTarget)) setOn(li, false) })
  row?.addEventListener("click", (event) => {
    const li = quote(event)
    if (!li || event.target.closest("a")) return
    if (li.dataset.pin) { delete li.dataset.pin; setOn(li, false); return }
    for (const other of li.closest(".fr-vcard").querySelectorAll(".fr-quote[data-pin]")) { delete other.dataset.pin; setOn(other, false) }
    li.dataset.pin = "1"
    setOn(li, true)
  })
}`
