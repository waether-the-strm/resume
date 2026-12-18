// The variants matrix: a card for each variant, its scales and the friction quoted under it.

import { summariseVariants, type FeedbackConfig, type VariantSummary } from "@strm/feedback"
import type { Note } from "../feedback-data.ts"
import { SCALE_NAMES, personaLine, reasonName, variantName } from "../feedback-labels.ts"
import { variantsLine } from "../feedback-status.ts"
import { esc, flagTags, noteId } from "./shared.ts"

export function renderMatrix(notes: Note[], config: FeedbackConfig): string {
  const summaries = summariseVariants(notes, config)
  const onlyOne = notes.filter((n) => n.favorite === "one").length
  const cards = summaries.map((summary) => renderVariant(summary, notes, config)).join("\n")
  return `<section class="fr-fold fr-matrix" id="variants" aria-labelledby="matrix-h">
<details class="ui-expand" data-fold="variants">
  <summary class="ui-expand__trigger"><h2 id="matrix-h" class="fr-h2">Variants <span class="fr-count">${notes.length}</span></h2><span class="fr-answer">${esc(variantsLine(notes, config))}</span></summary>
  <div class="ui-expand__panel"><div class="ui-expand__content"><div class="fr-fold-body">
  <p class="fr-meta fr-matrix-note">Each tester rated one variant. Counts per score; an average appears from 5 notes. Favourite votes count any variant a tester named, rated or not${onlyOne > 0 ? `; ${onlyOne} ${onlyOne === 1 ? "tester" : "testers"} saw only one` : ""}.</p>
  <div class="fr-variants">
${cards}
  </div>
  </div></div></div>
</details>
</section>`
}

function renderVariant(summary: VariantSummary, notes: Note[], config: FeedbackConfig): string {
  const name = variantName(summary.variant)
  const own = notes.filter((n) => n.variantRated === summary.variant)
  const reasons = summary.reasons.length
    ? summary.reasons
        .map((r) => `<span class="fr-tag">${esc(reasonName(config, r.id))} ${r.count}</span>`)
        .join("")
    : `<span class="fr-meta">no reasons given</span>`
  const scales =
    summary.testers === 0
      ? ""
      : summary.scales.map((s) => renderScale(s, summary.testers, config)).join("")
  const quotes = own.filter((n) => n.friction.trim() !== "")
  return `<article class="fr-variant" data-variant="${esc(summary.variant)}" aria-labelledby="v-${esc(summary.variant || "default")}-h">
  <header class="fr-variant-head">
    <h3 class="fr-h3-plain" id="v-${esc(summary.variant || "default")}-h">${esc(name)}</h3>
    <p class="fr-meta"><strong class="fr-testers">${summary.testers}</strong> ${summary.testers === 1 ? "tester" : "testers"} rated it</p>
  </header>
  <p class="fr-votes"><span>Favourite <strong>${summary.favoriteVotes}</strong></span><span class="fr-tags">${reasons}</span></p>
  ${summary.testers === 0 ? `<p class="fr-empty">Nobody rated this one yet.</p>` : `<div class="fr-scales">${scales}</div>`}
  ${quotes.length === 0 ? "" : `<ul class="fr-quotes" aria-label="Friction under ${esc(name)}">${quotes.map((n) => renderQuote(n, noteId(notes, notes.indexOf(n)), config)).join("")}</ul>`}
</article>`
}

function renderScale(
  scale: VariantSummary["scales"][number],
  testers: number,
  config: FeedbackConfig
): string {
  const known = config.scales.find((s) => s.id === scale.scale)
  const label = SCALE_NAMES[scale.scale] ?? scale.scale
  const bars = scale.counts
    .map((count, i) => {
      const height = testers === 0 ? 0 : Math.round((count / testers) * 100)
      return `<div><span class="fr-dist-n">${count}</span><span class="fr-dist-track" aria-hidden="true"><span class="fr-dist-fill" style="height:${height}%"></span></span><span class="fr-dist-v">${scale.min + i}</span></div>`
    })
    .join("")
  const spoken = scale.counts.map((count, i) => `${scale.min + i}: ${count}`).join(", ")
  const average =
    scale.average === null
      ? `<span class="fr-meta">average from 5 notes</span>`
      : `<span class="fr-meta">average <strong>${scale.average}</strong></span>`
  const ends = known ? `${esc(known.anchors.low.en)} to ${esc(known.anchors.high.en)}` : ""
  return `<div class="fr-scale" data-scale="${esc(scale.scale)}">
    <p class="fr-scale-head"><span class="fr-scale-name">${esc(label)}</span>${average}</p>
    <div class="fr-dist" role="img" aria-label="${esc(label)}, notes per score. ${esc(spoken)}">${bars}</div>
    ${ends ? `<p class="fr-meta fr-scale-ends">${ends}</p>` : ""}
  </div>`
}

function renderQuote(note: Note, id: string, config: FeedbackConfig): string {
  const who = note.testerName || note.signature || "Anonymous"
  return `<li class="fr-quote"><blockquote class="fr-quote-text">${esc(note.friction)}</blockquote><p class="fr-meta fr-quote-by"><a href="#${esc(id)}">${esc(who)}</a> · ${esc(personaLine(config, note.persona, note.personaNote))}${note.flags.length ? ` ${flagTags(note)}` : ""}</p></li>`
}

/** Style: the variants matrix. */
export const variantsStyle = `.fr-matrix-note{margin-block-end:var(--space-base);max-inline-size:62ch}
.fr-variants{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17.5rem),1fr));gap:var(--space-base)}
.fr-variant{display:grid;gap:var(--space-snug);align-content:start;padding:var(--space-base) var(--space-loose);background:var(--paper-raised);border-radius:var(--radius-panel)}
.fr-variant-head{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-base);align-items:baseline;justify-content:space-between}
.fr-h3-plain{font-size:var(--type-lead-size);line-height:1.2;font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-testers,.fr-votes strong{font-variation-settings:"MONO" var(--voice-mono),"wght" 650;color:var(--ink)}
.fr-votes{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-snug);align-items:baseline}
.fr-tags{display:flex;flex-wrap:wrap;gap:var(--space-tight)}
.fr-scales{display:grid;gap:var(--space-snug)}
.fr-scale{display:grid;gap:var(--space-hair)}
.fr-scale-head{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-snug);justify-content:space-between;align-items:baseline}
.fr-scale-name{font-variation-settings:"MONO" var(--voice-sans),"wght" 600}
.fr-scale-ends{font-size:var(--type-label-size)}
.fr-dist{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:var(--space-tight);align-items:end}
.fr-dist>div{display:grid;justify-items:center;gap:var(--space-hair);font-size:var(--type-label-size);line-height:var(--type-label-leading)}
.fr-dist-track{display:flex;align-items:end;inline-size:100%;block-size:2.25rem;background:var(--line);border-radius:var(--radius-mark);overflow:hidden}
.fr-dist-fill{display:block;inline-size:100%;background:var(--accent);min-block-size:2px}
.fr-dist-n{font-variation-settings:"MONO" var(--voice-mono),"wght" 650}
.fr-dist-v{color:var(--ink-mute)}
.fr-quotes{display:grid;gap:var(--space-snug);padding-block-start:var(--space-tight);border-block-start:1px solid var(--line)}
.fr-quote{display:grid;gap:var(--space-hair)}
.fr-quote-text{margin:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;line-clamp:4;overflow:hidden;white-space:pre-line;overflow-wrap:anywhere}
.fr-quote-by a{color:var(--ink);overflow-wrap:anywhere}
.fr-quote-by .fr-flag{margin-inline-start:var(--space-tight)}`
