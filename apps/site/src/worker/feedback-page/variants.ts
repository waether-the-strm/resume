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
  SCALE_NAMES,
  personaLine,
  reasonName,
  variantName,
} from "../feedback-labels.ts"
import { flagBadge, scoreTone, variantLetter } from "./codes.ts"
import { esc, flagTags, noteId } from "./shared.ts"

const OPEN_CARDS = 3

export function renderMatrix(notes: Note[], config: FeedbackConfig): string {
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
  const rail = `<div class="fr-vrail"><span class="fr-vrail-key"></span><span class="fr-vrail-fav">Favourite</span>${scales
    .map(
      (s) =>
        `<span>${esc(SCALE_NAMES[s.id] ?? s.id)}<small>${esc(s.anchors.low.en)} → ${esc(s.anchors.high.en)}</small></span>`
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
</section>`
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
  const quotes = own.filter((n) => n.friction.trim() !== "")
  const flagLines = flags
    .map(
      ([flag, n]) =>
        `<p class="fr-vflag"><span>${flagBadge(flag)}<span>${esc(FLAG_LABELS[flag])}</span></span><span class="fr-vnum">${n}</span></p>`
    )
    .join("")
  const quoteList =
    quotes.length === 0
      ? ""
      : `<details class="fr-vquotes"><summary>${quotes.length} friction ${quotes.length === 1 ? "quote" : "quotes"}</summary><ul class="fr-quotes" aria-label="Friction under ${esc(name)}">${quotes.map((n) => renderQuote(n, noteId(notes, notes.indexOf(n)), config)).join("")}</ul></details>`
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

function renderQuote(note: Note, id: string, config: FeedbackConfig): string {
  const who = note.testerName || note.signature || "Anonymous"
  return `<li class="fr-quote"><blockquote class="fr-quote-text">${esc(note.friction)}</blockquote><p class="fr-meta fr-quote-by"><a href="#${esc(id)}">${esc(who)}</a> · ${esc(personaLine(config, note.persona, note.personaNote))}${note.flags.length ? ` ${flagTags(note)}` : ""}</p></li>`
}

/** Style: the variants row, the rail and the cards. */
export const variantsStyle = `.fr-matrix{border-block-start:1px solid var(--line);margin-block-start:var(--space-block)}
.fr-matrix-head{display:flex;align-items:center;justify-content:space-between;gap:var(--space-base);padding-block-start:var(--space-base)}
.fr-vall{font:inherit;color:var(--ink);background:none;border:0;padding:var(--space-tight) 0;min-block-size:2.75rem;text-decoration:underline;text-underline-offset:.2em;cursor:pointer}
html:not(.js) .fr-vall,html:not(.js) .fr-vfold{display:none}
.fr-vall:focus-visible,.fr-vfold:focus-visible,.fr-vstrip:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.fr-vscroll{position:relative;inline-size:100vw;margin-inline-start:calc(50% - 50vw);box-sizing:border-box;overflow-x:auto;padding:var(--space-tight) var(--space-base) var(--space-snug);scroll-padding-inline-start:calc(var(--space-base) + 5.25rem + var(--space-snug))}
.fr-vrow{--fr-vcol:13.5rem;--fr-vrail:9.75rem;display:grid;grid-auto-flow:column;grid-template-rows:repeat(var(--fr-vrows,6),auto);grid-template-columns:var(--fr-vrail);grid-auto-columns:auto;gap:var(--space-snug);inline-size:max-content;margin-inline:auto}
@media (max-width:47.99rem){.fr-vrow{--fr-vcol:11rem;--fr-vrail:5.25rem}}
.fr-vrail{display:grid;grid-row:1/-1;grid-template-rows:subgrid;position:sticky;inset-inline-start:0;z-index:1;box-sizing:border-box;padding:var(--space-base) var(--space-snug) var(--space-base) 0;background:var(--paper);box-shadow:calc(var(--space-base) * -1) 0 0 var(--paper);font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink)}
.fr-vrail>span{display:grid;align-content:end}
.fr-vrail>.fr-vrail-key,.fr-vrail>.fr-vrail-fav{align-content:start}
.fr-vrail>.fr-vrail-fr{align-content:start;padding-block-start:var(--space-snug)}
.fr-vrail small{white-space:nowrap;font-size:var(--type-micro-size);line-height:var(--type-micro-leading);color:var(--ink-mute)}
@media (max-width:47.99rem){.fr-vrail small{display:none}}
.fr-vcard{display:grid;grid-row:1/-1;grid-template-rows:subgrid;grid-template-columns:minmax(0,1fr);inline-size:var(--fr-vcol);padding:var(--space-base);box-sizing:border-box;min-inline-size:0;overflow:hidden;background:var(--paper-raised);border-radius:var(--radius-panel);transition:inline-size var(--motion-micro) var(--ease-out)}
.fr-vcard>:not(.fr-vstrip){transition:opacity var(--motion-micro) var(--ease-out),display var(--motion-micro) allow-discrete}
@starting-style{.fr-vcard>:not(.fr-vstrip){opacity:0}}
.fr-vcard.is-min{inline-size:3.5rem;padding:0}
.fr-vcard.is-min>:not(.fr-vstrip){display:none;opacity:0}
.fr-vstrip{display:none;grid-row:1/-1;inline-size:100%;font:inherit;color:var(--ink);background:none;border:0;border-radius:var(--radius-panel);padding:var(--space-base) 0;cursor:pointer;justify-items:center;align-content:start;gap:var(--space-snug)}
.fr-vcard.is-min>.fr-vstrip{display:grid}
.fr-vstrip-name{font-variation-settings:"MONO" var(--voice-sans),"wght" 650;font-size:var(--type-lead-size);line-height:1.2}
.fr-vstrip-name.is-long{writing-mode:vertical-rl}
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
.fr-vquotes .fr-quotes{border:0;padding:0;grid-template-columns:minmax(0,1fr)}
.fr-vquotes .fr-quote{min-inline-size:0;grid-template-columns:minmax(0,1fr)}
.fr-vquotes .fr-quote-by{overflow-wrap:anywhere;white-space:normal}
.fr-vquotes .fr-flag{white-space:normal}
.fr-vall,.fr-vfold,.fr-vstrip{transition:color var(--motion-micro) var(--ease-out),opacity var(--motion-micro) var(--ease-out)}
.fr-tags{display:flex;flex-wrap:wrap;gap:var(--space-tight)}
.fr-h3-plain{font-size:var(--type-lead-size);line-height:1.2;font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-quotes{display:grid;gap:var(--space-snug);padding-block-start:var(--space-tight);border-block-start:1px solid var(--line)}
.fr-quote{display:grid;gap:var(--space-hair)}
.fr-quote-text{margin:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;line-clamp:4;overflow:hidden;white-space:pre-line;overflow-wrap:anywhere}
.fr-quote-by a{color:var(--ink);overflow-wrap:anywhere}
.fr-quote-by .fr-flag{margin-inline-start:var(--space-tight)}`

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
}`
