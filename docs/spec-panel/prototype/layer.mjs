// The feedback panel's visual language: the prototype of 18 Dec 2026, round 11, the last (#338, see ../README.md).
// A style layer and a script layer laid over the panel as it rendered after #349 (fixture data, the real
// stylesheet and typeface). The script rewrites the page in the browser; the build renders the same on the
// server. Kept for reading: STYLE holds every value, SCRIPT every behaviour. The pages it wrote are beside it
// (ceiling.html, samples.html). Rounds are marked in comments ("round 5 ·", "round 9 ·"); a later round wins.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"

const root = new URL(".", import.meta.url)
mkdirSync(new URL("spec-out/", root), { recursive: true })

const STYLE = String.raw`
html{overflow-x:clip}
/* proposed colours: a light warning pair (new, would become strm-ui tokens) and "this person" (existing steel primitives) */
/* round 11 · warning is a stronger yellow in the light theme; text on it is --pv-warn-on */
:root{--pv-warn-bg:light-dark(#f6cf47,#3a3020);--pv-warn-on:light-dark(#3d2c00,#e6c376);--pv-warn-text:light-dark(#7a5400,#e6c376);--pv-who:light-dark(var(--p-steel-600),var(--p-steel-300))}
/* the folded section must not clip the full-width row */
#variants .ui-expand__content{overflow-x:visible;overflow-y:clip}
#variants details[open]::details-content{overflow-x:visible;overflow-y:clip}
.pv-note{max-inline-size:none;display:grid;gap:var(--space-hair);margin-block-end:var(--space-snug)}
.pv-poles{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-base)}
.pv-poles b{font-weight:inherit;color:var(--ink)}
.pv-all{justify-self:start;font:inherit;color:var(--ink);background:none;border:0;padding:var(--space-tight) 0;min-block-size:2.75rem;text-decoration:underline;text-underline-offset:.2em;cursor:pointer}

/* the row: as wide as the screen, scrolls sideways, centred as one block when it fits */
.pv-scroller{inline-size:100vw;margin-inline-start:calc(50% - 50vw);box-sizing:border-box;overflow-x:auto;padding:var(--space-tight) var(--space-base) var(--space-snug);scroll-snap-type:x proximity;scroll-padding-inline:var(--space-base)}
.pv-row{--pv-col:min(15.5rem,78vw);display:grid;grid-auto-flow:column;grid-template-rows:repeat(6,auto);grid-auto-columns:auto;gap:var(--space-snug) var(--space-snug);inline-size:max-content;margin-inline:auto}
.pv-card{display:grid;grid-row:1/-1;grid-template-rows:subgrid;inline-size:var(--pv-col);padding:var(--space-base);box-sizing:border-box;min-inline-size:0;background:var(--paper-raised);border-radius:var(--radius-panel);scroll-snap-align:start}

/* a folded card: a narrow upright strip */
.pv-fold{display:none;grid-row:1/-1;inline-size:100%;font:inherit;color:var(--ink);background:none;border:0;border-radius:var(--radius-panel);padding:var(--space-base) 0;cursor:pointer;justify-items:center;align-content:start;gap:var(--space-snug)}
.pv-card.is-min{inline-size:3.5rem;padding:0}
.pv-card.is-min>:not(.pv-fold){display:none}
.pv-card.is-min>.pv-fold{display:grid}
.pv-fold-name{font-variation-settings:"MONO" var(--voice-sans),"wght" 650;font-size:var(--type-lead-size);line-height:1.2}
.pv-fold-name.is-long{writing-mode:vertical-rl}
.pv-fold-bar{inline-size:var(--space-tight);block-size:3.5rem;background:var(--line);border-radius:var(--radius-pill);display:flex;align-items:end;overflow:hidden}
.pv-fold-bar i{display:block;inline-size:100%;block-size:var(--h);background:var(--pv-bar);border-radius:var(--radius-pill)}
.pv-card.is-lead .pv-fold-bar i{background:var(--accent)}
.pv-fold-warn{min-inline-size:1.5rem;padding:0 var(--space-tight);box-sizing:border-box;text-align:center;border-radius:var(--radius-control);background:var(--pv-warn-bg);color:var(--pv-warn-on);font-size:var(--type-label-size);line-height:1.6}
.pv-fold-plus{color:var(--ink-mute);font-variation-settings:"MONO" var(--voice-mono)}
.pv-fold:focus-visible,.pv-min:focus-visible,.pv-all:focus-visible{outline:2px solid var(--ink);outline-offset:2px}

.pv-head{display:flex;gap:var(--space-snug);align-items:baseline}
.pv-head h3{margin:0;margin-inline-end:auto}
.pv-head p{margin:0;white-space:nowrap}
.pv-min{font:inherit;color:var(--ink-mute);background:none;border:0;padding:0;inline-size:1.5rem;block-size:1.5rem;margin-inline-end:calc(var(--space-tight) * -1);cursor:pointer;font-variation-settings:"MONO" var(--voice-mono);position:relative}
.pv-min::after{content:"";position:absolute;inset:-.625rem}
.pv-num{font-variation-settings:"MONO" var(--voice-mono),"wght" 650;color:var(--ink)}
.pv-k{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}

.pv-fav{display:grid;gap:var(--space-hair);align-content:start;padding-block-end:var(--space-snug);border-block-end:1px solid var(--line)}
.pv-fav-line{display:grid;grid-template-columns:4.75rem minmax(0,1fr) 1.75rem;gap:var(--space-snug);align-items:center;margin:0}
.pv-track{display:block;block-size:var(--space-tight);background:var(--line);border-radius:var(--radius-pill);overflow:hidden}
.pv-track i{display:block;block-size:100%;background:var(--pv-bar);border-radius:var(--radius-pill)}
.pv-card.is-lead .pv-track i{background:var(--accent)}
.pv-fav-line .pv-num,.pv-axis .pv-num{text-align:end}
.pv-words{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);margin:0;min-block-size:var(--type-label-leading)}

/* a scale: five bars, weakest tone at 1, strongest at 5 */
.pv-axis{display:grid;grid-template-columns:4.75rem minmax(0,1fr) 1.75rem;gap:var(--space-snug);align-items:end}
.pv-strip{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:var(--space-hair);block-size:1.75rem}
.pv-strip b{--tone:100%;display:flex;align-items:end;block-size:100%;border-block-end:2px solid var(--line)}
.pv-strip b:nth-child(1){--tone:26%}.pv-strip b:nth-child(2){--tone:40%}.pv-strip b:nth-child(3){--tone:56%}.pv-strip b:nth-child(4){--tone:76%}
.pv-strip i{display:block;inline-size:100%;block-size:var(--h);background:color-mix(in oklab,var(--pv-scale) var(--tone),var(--pv-scale-0));border-radius:var(--radius-mark) var(--radius-mark) 0 0}
.pv-strip b.is-hit{border-block-end-color:var(--pv-who)}
.pv-strip b.is-hit i{background:var(--pv-who)}
.pv-axis .pv-num{line-height:1;font-size:var(--type-label-size)}
.pv-none{grid-row:3/6;align-self:center;margin:0;color:var(--ink-mute);font-size:var(--type-label-size)}

.pv-friction{display:grid;gap:var(--space-tight);align-content:start;padding-block-start:var(--space-snug);border-block-start:1px solid var(--line);font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking)}
.pv-friction p{margin:0}
/* flags: one quiet warning panel for the card, or one per flag */
.pv-flags{display:grid;gap:var(--space-hair);padding:var(--space-tight) var(--space-snug);border-radius:var(--radius-control);background:var(--pv-warn-bg);color:var(--pv-warn-text)}
.pv-flagline{display:flex;justify-content:space-between;gap:var(--space-snug)}
.pv-flagline .pv-num{color:inherit}
html[data-pv-flags="split"] .pv-flags{padding:0;background:none;gap:var(--space-tight)}
html[data-pv-flags="split"] .pv-flagline{padding:var(--space-hair) var(--space-snug);border-radius:var(--radius-control);background:var(--pv-warn-bg)}

.pv-quotes>summary{cursor:pointer;color:var(--ink-mute);min-block-size:2.75rem;display:flex;align-items:center;gap:var(--space-tight)}
.pv-quotes>summary::marker{content:""}
.pv-quotes>summary::after{content:"+";font-variation-settings:"MONO" var(--voice-mono)}
.pv-quotes[open]>summary::after{content:"−"}
/* quotes as messages */
.pv-quotes .fr-quotes{border:0;padding:0;gap:var(--space-snug)}
.pv-quotes .fr-quote{gap:var(--space-hair);justify-items:start}
.pv-quotes .fr-quote-text{display:block;overflow:visible;padding:var(--space-tight) var(--space-snug);background:var(--paper);border-radius:var(--radius-panel);border-end-start-radius:var(--radius-mark);font-size:var(--type-label-size);line-height:var(--type-body-leading);letter-spacing:normal;color:var(--ink);box-shadow:inset 0 0 0 0 var(--pv-who);transition:box-shadow var(--motion-micro)}
.pv-clamp{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:5;line-clamp:5;overflow:hidden}
.pv-quotes .fr-quote.is-on .fr-quote-text{box-shadow:inset 2px 0 0 0 var(--pv-who)}
.pv-quotes .fr-quote-by{padding-inline-start:var(--space-snug)}
.pv-quotes .fr-quote-by .fr-flag{display:block;border:0;padding:0;margin-inline-start:0;color:var(--pv-warn-text);line-height:inherit;white-space:normal}


/* round 3 · badges: the short form of a flag */
.pv-badge{display:inline-block;padding:0 var(--space-tight);border-radius:var(--radius-mark);background:var(--pv-warn-bg);color:var(--pv-warn-on);font-variation-settings:"MONO" var(--voice-mono),"wght" 600;font-size:var(--type-micro-size);line-height:1.5;letter-spacing:0;text-decoration:none;white-space:nowrap;cursor:help}
.pv-flags .pv-badge{background:color-mix(in oklab,var(--pv-warn-text) 14%,transparent)}
.pv-flagline>span:first-child{display:flex;gap:var(--space-tight);align-items:baseline}
.pv-quotes .fr-quote-by{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-tight);align-items:center}
/* round 3 · many messages: flagged first, three shown, the rest in a box that scrolls */
.pv-quotes .fr-quotes:not(.is-all)>.is-more{display:none}
.pv-quotes .fr-quotes.is-all{max-block-size:22rem;overflow-y:auto;overscroll-behavior:contain;padding-inline-end:var(--space-tight);padding-block-end:var(--space-base);mask-image:linear-gradient(#000 calc(100% - 1.5rem),transparent)}
.pv-more{justify-self:start;font:inherit;color:var(--ink);background:none;border:0;padding:0;min-block-size:2.75rem;text-decoration:underline;text-underline-offset:.2em;cursor:pointer}
/* round 3 · the legend as a key */
.pv-note.pv-note{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base);align-items:center}
.pv-key{display:inline-flex;gap:var(--space-tight);align-items:end}
.pv-key .pv-strip{inline-size:3.5rem;block-size:1.25rem}
.pv-key .pv-num{font-size:var(--type-label-size)}
.pv-how{flex-basis:auto}
.pv-how>summary{cursor:pointer;min-block-size:2.75rem;display:inline-flex;align-items:center;gap:var(--space-tight);color:var(--ink)}
.pv-how>summary::marker{content:""}
.pv-how>summary::after{content:"+";font-variation-settings:"MONO" var(--voice-mono)}
.pv-how[open]>summary::after{content:"−"}
.pv-how[open]{flex-basis:100%;order:9}
.pv-how>div{display:grid;gap:var(--space-hair);padding-block-end:var(--space-snug)}
.pv-note .pv-all{margin-inline-start:auto}
/* round 3 · the status as five tiles in the cards' language */
.pv-status{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:var(--space-snug)}
@media (max-width:63.99rem){.pv-status{grid-template-columns:repeat(2,minmax(0,1fr))}.pv-status>:last-child{grid-column:1/-1}}
.pv-tile{display:grid;grid-template-rows:auto auto 1fr;gap:var(--space-tight);align-content:start;padding:var(--space-snug) var(--space-base) var(--space-base);background:var(--paper-raised);border-radius:var(--radius-panel);min-inline-size:0;color:var(--ink);text-decoration:none}
a.pv-tile .pv-k::after{content:" →"}
a.pv-tile:hover .pv-k,a.pv-tile:focus-visible .pv-k{color:var(--ink)}
.pv-fig{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 var(--space-tight);margin:0;font-size:var(--type-title-size);line-height:1.1;font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.pv-fig small,.pv-cap{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);font-variation-settings:"MONO" var(--voice-sans),"wght" 400;margin:0}
.pv-tile.is-lead .pv-fig>b{color:var(--accent);font-weight:inherit}
.pv-vis{display:grid;gap:var(--space-tight);align-content:end;font-size:var(--type-label-size);line-height:var(--type-label-leading)}
.pv-vbars{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:var(--space-tight);block-size:3.25rem}
.pv-vbars>span{display:grid;grid-template-rows:minmax(0,1fr) auto;justify-items:center;gap:var(--space-hair);font-size:var(--type-micro-size);line-height:var(--type-micro-leading);color:var(--ink-mute)}
.pv-vbars>span>b{display:flex;align-items:end;inline-size:100%;block-size:100%;border-block-end:2px solid var(--line)}
.pv-vbars i{display:block;inline-size:100%;block-size:var(--h);background:var(--pv-bar);border-radius:var(--radius-mark) var(--radius-mark) 0 0}
.pv-vbars .is-lead i{background:var(--accent)}
.pv-vbars .is-lead{color:var(--ink)}
.pv-counts{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-snug);align-items:baseline}
.pv-counts>span{display:inline-flex;gap:var(--space-tight);align-items:baseline}
.pv-envs{display:grid;gap:var(--space-hair)}
.pv-envs>span{display:flex;gap:var(--space-tight);align-items:baseline}
.pv-seg{display:flex;gap:2px;block-size:var(--space-snug);border-radius:var(--radius-pill);overflow:hidden}
.pv-seg i,.pv-sw{background:color-mix(in oklab,var(--pv-scale) var(--tone,100%),var(--pv-scale-0))}
.pv-seg i.is-void,.pv-sw.is-void{background:repeating-linear-gradient(135deg,var(--ink-soft) 0 2px,transparent 2px 5px)}
.pv-sw{flex:none;display:inline-block;inline-size:var(--space-snug);block-size:var(--space-snug);border-radius:var(--radius-mark);align-self:center}
.pv-keys{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-snug);color:var(--ink-mute)}
.pv-keys>span{display:flex;gap:var(--space-tight);align-items:baseline;white-space:nowrap}


/* round 4 · the label rail: labels once, sticky at the start; cards carry the data only */
.pv-row{--pv-col:13.5rem;--pv-rail:9.75rem;grid-template-columns:var(--pv-rail)}
@media (max-width:47.99rem){.pv-row{--pv-col:11rem;--pv-rail:5.25rem}}
.pv-scroller{scroll-padding-inline-start:calc(var(--space-base) + 5.25rem + var(--space-snug))}
.pv-rail{display:grid;grid-row:1/-1;grid-template-rows:subgrid;position:sticky;inset-inline-start:0;z-index:1;box-sizing:border-box;padding:var(--space-base) var(--space-snug) var(--space-base) 0;background:var(--paper);box-shadow:calc(var(--space-base) * -1) 0 0 var(--paper);font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink)}
.pv-rail>span{display:grid;align-content:end;gap:0}
.pv-rail>span:nth-child(2){align-content:start}
.pv-rail>span:last-child{align-content:start;padding-block-start:var(--space-snug);border-block-start:1px solid transparent}
.pv-rail small{white-space:nowrap;font-size:var(--type-micro-size);line-height:var(--type-micro-leading);color:var(--ink-mute)}
@media (max-width:47.99rem){.pv-rail small{display:none}}
.pv-card .pv-k{display:none}
.pv-fav-line,.pv-axis{grid-template-columns:minmax(0,1fr) 1.75rem}
/* round 4 · flags one by one, no panel behind them: badge, name, count */
.pv-flags{padding:0;background:none;gap:var(--space-tight);padding-block-end:var(--space-hair)}
.pv-flags .pv-badge{background:var(--pv-warn-bg)}
.pv-flagline{align-items:baseline}
.pv-flagline>span:first-child{gap:var(--space-tight)}
.pv-flagline .pv-badge,.pv-quotes .fr-quote-by .pv-badge{min-inline-size:2.25rem;box-sizing:border-box;text-align:center;flex:none}


/* round 5 · the key lives in a popover opened from the rail; the line above the row keeps one control */
.pv-note.pv-note{justify-content:flex-end;margin-block-end:0;min-block-size:0}
.pv-rail>span:first-child{align-content:start}
.pv-info{font:inherit;color:var(--ink);background:none;border:0;padding:0;min-block-size:2.75rem;display:inline-flex;align-items:center;gap:var(--space-tight);cursor:pointer;justify-self:start}
.pv-info i{display:inline-grid;place-items:center;inline-size:1.375rem;block-size:1.375rem;border-radius:50%;border:1px solid var(--ink-mute);font-style:normal;font-variation-settings:"MONO" var(--voice-mono),"wght" 600;font-size:var(--type-micro-size);line-height:1}
.pv-info:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.pv-pop{position:fixed;inset:auto;margin:0;box-sizing:border-box;inline-size:min(23rem,calc(100vw - 2rem));padding:var(--space-base);border:0;border-radius:var(--radius-panel);background:var(--paper-raised);color:var(--ink);box-shadow:var(--shadow-raised);font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking)}
.pv-pop:popover-open{display:grid;gap:var(--space-snug)}
.pv-pop-row{display:grid;grid-template-columns:3.5rem minmax(0,1fr);gap:var(--space-snug);align-items:center}
.pv-pop-row>:first-child{justify-self:start}
.pv-pop-row p{margin:0;color:var(--ink-mute)}
.pv-pop-row p b{display:block;color:var(--ink);font-weight:inherit;font-variation-settings:"MONO" var(--voice-sans),"wght" 600}
.pv-pop .pv-strip{inline-size:3.5rem;block-size:1.25rem}
.pv-pop .pv-track{inline-size:3.5rem}
.pv-pop .pv-track i{background:var(--accent)}
.pv-pop .pv-who{display:block;inline-size:.75rem;block-size:1.25rem;background:var(--pv-who);border-radius:var(--radius-mark) var(--radius-mark) 0 0}
.pv-pop hr{border:0;border-block-start:1px solid var(--line);margin:0;inline-size:100%}

/* round 5 · one code below the fold too: scores in the graded ink, flags in the warning pair, invitation states in the tile's tones */
.fr-marks .fr-mark.is-on{background:color-mix(in oklab,var(--pv-scale) var(--tone,100%),var(--pv-scale-0))}
.fr-marks .fr-mark:nth-child(1){--tone:26%}.fr-marks .fr-mark:nth-child(2){--tone:40%}.fr-marks .fr-mark:nth-child(3){--tone:56%}.fr-marks .fr-mark:nth-child(4){--tone:76%}
.fr-card .fr-flag{border:0;border-radius:var(--radius-mark);background:var(--pv-warn-bg);color:var(--pv-warn-on)}
.fr-inv-state{display:inline-flex;align-items:center;gap:var(--space-tight)}
.fr-inv-state::before{content:"";inline-size:var(--space-snug);block-size:var(--space-snug);border-radius:var(--radius-mark);background:color-mix(in oklab,var(--pv-scale) var(--tone,100%),var(--pv-scale-0))}
.fr-inv-row[data-status="opened"] .fr-inv-state{--tone:56%}.fr-inv-row[data-status="created"] .fr-inv-state{--tone:26%}
.fr-inv-row[data-status="revoked"] .fr-inv-state::before{background:repeating-linear-gradient(135deg,var(--ink-soft) 0 2px,transparent 2px 5px)}

/* round 5 · a note in the list: one line; the rest of its facts come on hover */
.fr-notes:not([data-mode="one"])>.fr-card{margin-block-end:var(--space-hair)}
.fr-card>.fr-row.pn{grid-template-columns:auto 2.25rem 6rem auto minmax(0,1fr) auto auto;grid-template-areas:"chev var name scores snip flags meta";align-items:center;gap:var(--space-hair) var(--space-snug);padding:var(--space-tight) var(--space-base);min-block-size:2.75rem}
.fr-card>.fr-row.pn::before{grid-area:chev;align-self:center}
.pn-var{grid-area:var;font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-row.pn>.fr-name,.ps>.fr-name{grid-area:name;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.fr-row.pn>.fr-mini,.ps>.fr-mini{grid-area:scores;align-items:end;gap:2px;block-size:1.25rem;border-block-end:2px solid var(--line)}
.fr-row.pn>.fr-mini b,.ps>.fr-mini b{font-size:0;padding:0;min-inline-size:0;inline-size:.5rem;block-size:calc(var(--s) * 20%);background:color-mix(in oklab,var(--pv-scale) var(--tone),var(--pv-scale-0));border-radius:var(--radius-mark) var(--radius-mark) 0 0}
.fr-row.pn>.fr-snippet,.ps>.fr-snippet{grid-area:snip;min-inline-size:0}
.pn-flags{grid-area:flags;display:inline-flex;gap:var(--space-hair);justify-content:flex-end}
.pn-meta{grid-area:meta;display:inline-flex;gap:var(--space-snug);align-items:baseline;white-space:nowrap;overflow:hidden;max-inline-size:0;opacity:0;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);transition:max-inline-size var(--motion-enter) var(--ease-out),opacity var(--motion-micro) var(--ease-out)}
.pn-meta .pv-num{font-size:inherit}
@media (hover:hover){.fr-card>.fr-row.pn:hover .pn-meta,.fr-card>.fr-row.pn:focus-visible .pn-meta{max-inline-size:26rem;opacity:1}}
@media (hover:none){.pn-meta{max-inline-size:26rem;opacity:1}}
.fr-card.is-open>.fr-row.pn .pn-meta{max-inline-size:26rem;opacity:1}
@media (max-width:47.99rem){
  .fr-card>.fr-row.pn{grid-template-columns:auto 2.25rem minmax(0,1fr) auto auto;grid-template-areas:"chev var name scores flags" "chev snip snip snip snip"}
  .pn-meta{display:none}
}


/* round 6 · devices as icons */
.pv-ico{flex:none;inline-size:1rem;block-size:1rem;color:var(--ink-mute);vertical-align:-.15em}
.fr-card>.fr-row.pn{grid-template-columns:auto 2.25rem 6rem auto minmax(0,1fr) auto 1rem auto;grid-template-areas:"chev var name scores snip flags dev meta"}
.pn-dev{grid-area:dev;display:inline-flex;inline-size:1rem}
@media (max-width:47.99rem){.fr-card>.fr-row.pn{grid-template-columns:auto 2.25rem minmax(0,1fr) auto auto 1rem;grid-template-areas:"chev var name scores flags dev" "chev snip snip snip snip snip"}}
.pv-envs>span{align-items:center}

/* round 6 · invitations: a grid of small cards */
:root{--pv-ok:light-dark(var(--p-moss-600),var(--p-moss-300))}
.pi-bar{display:flex;flex-wrap:wrap;gap:var(--space-snug) var(--space-base);align-items:center;justify-content:space-between}
.pi-bar>*{flex:none;inline-size:auto;max-inline-size:100%;margin:0}
@media (min-width:48rem){.pi-bar{flex-wrap:nowrap}.pi-bar>*{flex:0 1 auto;min-inline-size:0}}
.pi-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(13.5rem,1fr));gap:var(--space-snug);padding:0;margin:0;list-style:none}
.fr-inv-row.pi{position:relative;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:var(--space-tight);min-block-size:7.75rem;padding:var(--space-snug) var(--space-base) var(--space-base);box-sizing:border-box;background:var(--paper-raised);border-radius:var(--radius-panel);overflow:hidden}
.fr-inv-row.pi[data-status="revoked"]{background:color-mix(in oklab,var(--paper-raised) 45%,transparent)}
.fr-inv-row.pi[hidden]{display:none}
.pi-head{display:flex;gap:var(--space-snug);align-items:baseline;min-inline-size:0}
.pi-head .fr-name{font-size:var(--type-lead-size);line-height:1.2;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.pi-head .pn-var{color:var(--ink-mute)}
.fr-inv-row.pi .fr-inv-note{margin:0;font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden}
.pi-foot{grid-row:3;display:flex;justify-content:space-between;align-items:center;gap:var(--space-snug)}
.pi-foot .fr-inv-state{margin:0}
.pi-date{font-size:var(--type-micro-size);line-height:var(--type-micro-leading);color:var(--ink-mute);white-space:nowrap}
.fr-inv-row.pi .fr-inv-link{display:none}
.fr-inv-row.pi .fr-inv-tools{display:block;position:absolute;inset-inline:0;inset-block-end:0;padding:var(--space-snug) var(--space-base) var(--space-snug);background:var(--paper-raised);opacity:0;transition:opacity var(--motion-micro) var(--ease-out)}
.fr-inv-row.pi .fr-inv-tools-in{min-block-size:0;overflow:visible;opacity:1}
.fr-inv-row.pi:hover .fr-inv-tools,.fr-inv-row.pi:focus-within .fr-inv-tools{opacity:1}
.fr-inv-row.pi .fr-inv-actions{display:flex;gap:var(--space-tight);margin:0}
.fr-inv-row.pi .fr-button{min-block-size:2.25rem;padding-block:0;padding-inline:var(--space-snug);font-size:var(--type-label-size)}
@media (hover:none){.fr-inv-row.pi{grid-template-rows:auto minmax(0,1fr) auto auto}.fr-inv-row.pi .fr-inv-tools{position:static;grid-row:4;padding:0;opacity:1}}
.fr-inv-row.pi.is-fresh{animation:pv-fresh 3s var(--ease-out) both}
@keyframes pv-fresh{0%,60%{box-shadow:inset 0 0 0 2px var(--pv-ok)}100%{box-shadow:inset 0 0 0 2px transparent}}

/* round 6 · creating invitations: a dialog with a table, built for the keyboard */
.pm{inline-size:min(46rem,calc(100vw - 2rem));max-block-size:calc(100dvh - 2rem);padding:0;border:0;border-radius:var(--radius-panel);background:var(--paper-raised);color:var(--ink);box-shadow:var(--shadow-raised)}
.pm::backdrop{background:color-mix(in oklab,var(--p-coal-900) 55%,transparent)}
.pm>form{display:grid;gap:var(--space-base);padding:var(--space-loose);margin:0}
.pm-head{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base);align-items:baseline;justify-content:space-between}
.pm-head .fr-h2{margin:0}
.pm-bal{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-base);align-items:baseline}
.pm-bal>*{margin:0}
.pm-table{display:grid;gap:var(--space-tight)}
.pm-cols,.pm-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr) 11.5rem 2rem;gap:var(--space-tight);align-items:center}
.pm-cols{font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.pm-row .fr-input{inline-size:100%;min-inline-size:0;box-sizing:border-box}
.pm-x{font:inherit;inline-size:2rem;block-size:2.75rem;border:0;background:none;color:var(--ink-mute);cursor:pointer;font-variation-settings:"MONO" var(--voice-mono)}
.pm-row:only-of-type .pm-x{visibility:hidden}
.pm-row.is-fail .fr-input[name="name"]{outline:2px solid var(--pv-danger);outline-offset:-2px}
.pm-msg{margin:0;min-block-size:var(--type-label-leading)}
.pm-msg[data-kind="ok"]{color:var(--pv-ok)}
.pm-msg[data-kind="fail"]{color:var(--pv-danger)}
.pm-foot{display:flex;flex-wrap:wrap;gap:var(--space-snug) var(--space-base);align-items:center;justify-content:space-between}
.pm-keys{margin:0;display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-snug);align-items:center}
.pm-keys kbd{font:inherit;font-variation-settings:"MONO" var(--voice-mono),"wght" 500;padding:0 var(--space-tight);border-radius:var(--radius-mark);background:var(--paper);color:var(--ink)}
.pm-actions{display:flex;gap:var(--space-tight);margin-inline-start:auto}
.pm-bal>#fr-inv-next,.pm-bal>#fr-inv-counts{display:none}
.pm-balbars{display:grid;grid-auto-flow:column;grid-auto-columns:2.25rem;gap:var(--space-tight);block-size:3rem}
.pm-balbars>span{display:grid;grid-template-rows:minmax(0,1fr) auto;justify-items:center;gap:var(--space-hair);font-size:var(--type-micro-size);line-height:var(--type-micro-leading);color:var(--ink-mute)}
.pm-balbars>span>b{display:flex;flex-direction:column;justify-content:end;inline-size:100%;block-size:100%;border-block-end:2px solid var(--line)}
.pm-balbars i{display:block;inline-size:100%;block-size:var(--h)}
.pm-balbars i.is-open{background:color-mix(in oklab,var(--pv-scale) 26%,var(--pv-scale-0));border-radius:var(--radius-mark) var(--radius-mark) 0 0}
.pm-balbars i.is-rated{background:var(--pv-bar)}
.pm-balbars .is-next{color:var(--ink);font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.pm-balbars .is-next i.is-rated{background:var(--pv-scale)}
@media (max-width:40rem){.pm>form{padding:var(--space-base)}.pm-cols{display:none}.pm-row{grid-template-columns:minmax(0,1fr) 2rem;padding-block-end:var(--space-snug);border-block-end:1px solid var(--line)}.pm-row>[name="note"],.pm-row>[name="variant"]{grid-column:1/-1}.pm-row>[name="name"]{grid-row:1;grid-column:1}.pm-x{grid-row:1;grid-column:2}}


/* round 7 · a filter dims what does not match; "Hide dimmed" takes it out of the grid */
.fr-inv-row.pi{transition:opacity var(--motion-micro) var(--ease-out)}
.pi-grid:not(.is-compact)>.fr-inv-row.pi.is-off{display:grid;opacity:.1;translate:none}
.pi-grid:not(.is-compact)>.fr-inv-row.pi.is-off:hover,.pi-grid:not(.is-compact)>.fr-inv-row.pi.is-off:focus-within{opacity:.5}
.pi-grid>.fr-inv-row.pi.is-off .fr-inv-tools{display:none}
.pi-grid.is-compact>.fr-inv-row.pi.is-off{display:none}
.pi-hide{display:inline-flex;align-items:center;gap:var(--space-tight);min-block-size:2.75rem;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);cursor:pointer;margin-inline-end:auto;visibility:hidden}
.pi-bar:has(~ .pi-grid .is-off) .pi-hide{visibility:visible}
.pi-hide input{appearance:none;inline-size:2rem;block-size:1.125rem;margin:0;border-radius:var(--radius-pill);background:var(--line);position:relative;cursor:pointer;transition:background var(--motion-micro) var(--ease-out)}
.pi-hide input::after{content:"";position:absolute;inset-block:2px;inset-inline-start:2px;inline-size:calc(1.125rem - 4px);border-radius:50%;background:var(--paper-raised);transition:translate var(--motion-micro) var(--ease-out)}
.pi-hide input:checked{background:var(--ink)}
.pi-hide input:checked::after{translate:calc(2rem - 1.125rem) 0}
.pi-hide input:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.pi-hide:has(input:checked){color:var(--ink)}


/* round 8 · hovers fade at the project's micro duration */
.fr-button,.fr-seg,.pv-all,.pv-more,.pv-info,.pv-min,.pv-fold,.pm-x{transition:color var(--motion-micro) var(--ease-out),background-color var(--motion-micro) var(--ease-out),border-color var(--motion-micro) var(--ease-out),opacity var(--motion-micro) var(--ease-out)}
.fr-card>.fr-row.pn{transition:background-color var(--motion-micro) var(--ease-out)}
/* round 8 · danger buttons: calm at rest, the danger tone on hover or focus; on touch at once */
/* danger is its own colour, a crimson away from the orange accent; proposed, not in the palette yet */
:root{--pv-danger:light-dark(#c8102e,#ff4d5e);--pv-danger-fill:#d90429;--pv-on-danger:#fff}
.fr-button.pd-quiet:hover,.fr-button.pd-quiet:focus-visible{color:var(--pv-danger);border-color:color-mix(in oklab,var(--pv-danger) 55%,transparent);background:color-mix(in oklab,var(--pv-danger) 9%,transparent)}
.fr-button.pd-loud:hover,.fr-button.pd-loud:focus-visible{color:var(--pv-on-danger);border-color:var(--pv-danger-fill);background:var(--pv-danger-fill)}
/* the click that destroys, in a confirmation: loud at rest, no hover needed */
.fr-button.fr-danger{color:var(--pv-on-danger);border-color:var(--pv-danger-fill);background:var(--pv-danger-fill)}
.fr-button.fr-danger:hover,.fr-button.fr-danger:focus-visible{background:color-mix(in oklab,var(--pv-danger-fill) 88%,var(--ink));border-color:color-mix(in oklab,var(--pv-danger-fill) 88%,var(--ink))}
@media (hover:none){
  .fr-button.pd-quiet{color:var(--pv-danger);border-color:color-mix(in oklab,var(--pv-danger) 55%,transparent);background:color-mix(in oklab,var(--pv-danger) 9%,transparent)}
  .fr-button.pd-loud{color:var(--pv-on-danger);border-color:var(--pv-danger-fill);background:var(--pv-danger-fill)}
}


/* round 9 · the consistency sweep */
/* said once: the tiles carry the status sentences, the bars carry the scale */
#variants summary .fr-answer,#fr-invites summary .fr-answer,.fr-of{display:none}
/* an open note: the head keeps who and when, the body says the rest */
.fr-row.pn>.fr-mini{transition:opacity var(--motion-micro) var(--ease-out)}
.fr-card.is-open>.fr-row.pn>.fr-mini{opacity:0}
.fr-card.is-open>.fr-row.pn .pn-meta .pv-num,.fr-card.is-open>.fr-row.pn .pn-meta .pn-persona{display:none}
.fr-name-big .pn-var{color:var(--ink-mute);margin-inline-end:var(--space-snug)}
@media (max-width:47.99rem){.fr-card.is-open>.fr-row.pn .pn-meta{display:inline-flex;grid-area:snip}}
/* a flag in an open note: the badge and its name, as in a variant card; the head's badge steps back */
.fr-card .fr-flag.pf{display:inline-flex;gap:var(--space-tight);align-items:baseline;padding:0;background:none;color:var(--pv-warn-text)}
.fr-flag.pf .pv-badge{min-inline-size:2.25rem;box-sizing:border-box;text-align:center;flex:none}
.fr-row.pn>.pn-flags{transition:opacity var(--motion-micro) var(--ease-out)}
.fr-card.is-open>.fr-row.pn>.pn-flags{opacity:0}
/* sessions without a note and the first form's notes: the row of a note, with what they have */
.ps,.ps>.fr-name,.ps>.pn-var{color:var(--ink)}
.fr-silent-list:has(>.ps){gap:var(--space-hair)}
.fr-silent-row.ps,.fr-legacy-row.ps{display:grid;grid-template-columns:.45em 2.25rem 6rem calc(1.5rem + 4px) minmax(0,1fr) auto 1rem auto auto;grid-template-areas:"chev var name scores snip fav dev date act";align-items:center;gap:var(--space-hair) var(--space-snug);padding:var(--space-hair) var(--space-base);min-block-size:2.75rem;border:0;background:var(--paper-raised);border-radius:var(--radius-panel)}
.ps>.fr-name.is-quiet,.ps>.fr-snippet.is-quiet{color:var(--ink-mute)}
.ps>.fr-mini:empty{border:0}
.ps-fav,.ps-date{font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);white-space:nowrap}
.ps-fav{grid-area:fav}.ps-fav b{color:var(--ink);font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.ps-date{grid-area:date}
.fr-button.ps-del{grid-area:act;grid-row:auto;min-block-size:2.25rem;min-inline-size:0;padding-block:0;padding-inline:var(--space-snug);font-size:var(--type-label-size)}
@media (hover:hover){.ps>.ps-del{opacity:0}.ps:hover>.ps-del,.ps:focus-within>.ps-del{opacity:1}}
@media (max-width:47.99rem){
  .fr-silent-row.ps,.fr-legacy-row.ps{grid-template-columns:.45em 2.25rem minmax(0,1fr) auto 1rem auto;grid-template-areas:"chev var name scores dev date" "chev snip snip snip snip act"}
  .ps-fav{display:none}
}
/* the invitation filter speaks the cards' words and wears their swatches */
.pi-filter .fr-seg{display:inline-flex;align-items:center;gap:var(--space-tight);white-space:nowrap;padding-inline:var(--space-snug)}
.pi-bar,.pi-bar .fr-button,.pi-hide{white-space:nowrap}
.pi-bar{flex-wrap:wrap}.pi-bar>*{flex:none}
@media (max-width:47.99rem){.pi-filter{flex-wrap:wrap;white-space:normal}}
.pi-filter .fr-seg[aria-pressed="true"] .pv-sw{background:color-mix(in oklab,var(--on-accent) var(--tone,100%),transparent)}
.pi-filter .fr-seg[aria-pressed="true"] .pv-sw.is-void{background:repeating-linear-gradient(135deg,var(--on-accent) 0 2px,transparent 2px 5px)}


/* round 10 · a softer light theme: the scale runs from sand to umber and no bar is black; dark is unchanged */
:root{--pv-scale:var(--ink);--pv-scale-0:transparent;--pv-bar:var(--ink-mute)}
html[data-pv-light="soft"]{--pv-scale:light-dark(#4d443a,var(--ink));--pv-scale-0:light-dark(#d6cfc3,transparent);--pv-bar:light-dark(#8f8678,var(--ink-mute))}
/* a hovered note keeps its card */
.fr-card>.fr-row.pn:hover{background:color-mix(in oklab,var(--paper) 40%,var(--paper-raised))}
/* theme switch in the page head */
.fr-button.pv-theme{min-inline-size:2.75rem;inline-size:2.75rem;padding:0;flex:none}
.pv-theme svg{inline-size:1.125rem;block-size:1.125rem}
.pv-theme .is-moon{display:none}
@media (prefers-color-scheme:dark){html:not([data-theme]) .pv-theme .is-moon{display:block}html:not([data-theme]) .pv-theme .is-sun{display:none}}
html[data-theme="dark"] .pv-theme .is-moon{display:block}html[data-theme="dark"] .pv-theme .is-sun{display:none}

/* prototype controls: not part of the proposal */
.pv-bar{position:fixed;inset-inline:0;inset-block-end:0;z-index:50;display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;justify-content:center;padding:.5rem 1rem;background:#1b1b1b;color:#eee;font:13px/1.3 system-ui,sans-serif}
.pv-bar span{opacity:.7}
.pv-bar button,.pv-bar a{font:inherit;color:#eee;background:#333;border:1px solid #555;border-radius:999px;padding:.25rem .75rem;text-decoration:none;cursor:pointer}
.pv-bar [aria-pressed="true"]{background:#eee;color:#111}
body{padding-block-end:4rem}
`

const SCRIPT = String.raw`
(() => {
  const old = document.querySelector("#variants .fr-variants")
  if (!old) return
  const q = new URLSearchParams(location.search)
  const root = document.documentElement
  root.dataset.pvFlags = q.get("flags") === "split" ? "split" : "group"
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])

  const ICON = { phone: '<rect x="5" y="1.5" width="6" height="13" rx="1.5"/><path d="M7.25 12.25h1.5"/>', tablet: '<rect x="3" y="1.5" width="10" height="13" rx="1.5"/><path d="M7.25 12.25h1.5"/>', desktop: '<rect x="1.5" y="2.5" width="13" height="8.5" rx="1"/><path d="M5.5 14h5M8 11v3"/>' }
  const icon = (type, title) => '<svg class="pv-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" role="img" aria-label="' + esc(title) + '"><title>' + esc(title) + "</title>" + (ICON[type] || ICON.desktop) + "</svg>"
  const el = (cls, html) => { const e = document.createElement("span"); e.className = cls; e.innerHTML = html || ""; return e }
  const RULES = {}
  document.querySelectorAll(".fr-card .fr-flag[data-flag]").forEach((f) => (RULES[f.textContent.trim()] = f.title))
  const ABBR = { "Understands but not convinced": "UnC", "Feels junior": "FJ", "Quick scan": "QS" }
  const abbr = (label) => ABBR[label] || label.split(/\s+/).map((w) => w[0].toUpperCase()).join("")
  const badge = (label) => '<abbr class="pv-badge" title="' + esc(label + (RULES[label] ? ": " + RULES[label] : "")) + '">' + esc(abbr(label)) + "</abbr>"
  if (q.get("many") === "1") old.querySelectorAll(".fr-quotes").forEach((ul) => { const own = [...ul.children]; for (let k = 0; ul.children.length < 18 && own.length; k++) ul.append(own[k % own.length].cloneNode(true)) })
  const cards = [...old.querySelectorAll(".fr-variant")].map((c) => ({
    name: c.querySelector("h3").textContent.trim(),
    tested: Number(c.querySelector(".fr-testers")?.textContent || 0),
    fav: Number(c.querySelector(".fr-votes strong")?.textContent || 0),
    words: [...c.querySelectorAll(".fr-tag")].map((t) => t.textContent.trim()),
    scales: [...c.querySelectorAll(".fr-scale")].map((s) => ({
      name: s.querySelector(".fr-scale-name").textContent.trim(),
      avg: (s.querySelector(".fr-scale-head .fr-meta").textContent.match(/^average ([\d.]+)$/) || [])[1] || "",
      counts: [...s.querySelectorAll(".fr-dist-n")].map((n) => Number(n.textContent)),
      ends: s.querySelector(".fr-scale-ends").textContent.trim(),
      label: s.querySelector(".fr-dist").getAttribute("aria-label"),
    })),
    quotes: c.querySelector(".fr-quotes"),
  }))
  const maxFav = Math.max(1, ...cards.map((c) => c.fav))
  const leadFav = Math.max(...cards.map((c) => c.fav))
  const axes = (cards.find((c) => c.scales.length) || { scales: [] }).scales
  // which three stay open: most favourite votes, then most ratings, then the configured order
  const ranked = cards.map((_, i) => i).sort((a, b) => cards[b].fav - cards[a].fav || cards[b].tested - cards[a].tested || a - b)
  const top = new Set(ranked.slice(0, 3))

  const flagsOf = (c) => {
    const tally = new Map()
    c.quotes?.querySelectorAll(".fr-flag").forEach((f) => tally.set(f.textContent.trim(), (tally.get(f.textContent.trim()) || 0) + 1))
    return [...tally].sort((a, b) => b[1] - a[1])
  }
  const strip = (s, tested) =>
    '<span class="pv-strip" role="img" aria-label="' + esc(s.label) + '">' +
    s.counts.map((n, i) => '<b title="score ' + (i + 1) + ": " + n + '">' + (n ? '<i style="--h:' + Math.round((n / Math.max(1, tested)) * 100) + '%"></i>' : "") + "</b>").join("") +
    "</span>"

  const card = (c, i) => {
    const quotes = c.quotes ? c.quotes.querySelectorAll(".fr-quote").length : 0
    const flags = flagsOf(c)
    const flagged = flags.reduce((n, f) => n + f[1], 0)
    const body = c.scales.length
      ? c.scales.map((s) => '<div class="pv-axis"><span class="pv-k">' + esc(s.name) + "</span>" + strip(s, c.tested) + '<span class="pv-num">' + esc(s.avg) + "</span></div>").join("")
      : '<p class="pv-none">Nobody rated this one yet.</p>'
    return '<article class="pv-card' + (c.fav > 0 && c.fav === leadFav ? " is-lead" : "") + '" data-i="' + i + '">' +
      '<button type="button" class="pv-fold" aria-label="Show ' + esc(c.name) + ": " + c.fav + " favourite votes, " + c.tested + ' rated">' +
      '<span class="pv-fold-name' + (c.name.length > 2 ? " is-long" : "") + '">' + esc(c.name) + "</span>" +
      '<span class="pv-num">' + c.fav + '</span><span class="pv-fold-bar"><i style="--h:' + Math.round((c.fav / maxFav) * 100) + '%"></i></span>' +
      (flagged ? '<span class="pv-fold-warn">' + flagged + "</span>" : "") + '<span class="pv-fold-plus">+</span></button>' +
      '<header class="pv-head"><h3 class="fr-h3-plain">' + esc(c.name) + '</h3><p class="fr-meta"><span class="pv-num">' + c.tested + '</span> rated</p><button type="button" class="pv-min" aria-label="Fold ' + esc(c.name) + '" title="Fold">−</button></header>' +
      '<div class="pv-fav"><p class="pv-fav-line"><span class="pv-k">Favourite</span><span class="pv-track"><i style="inline-size:' + Math.round((c.fav / maxFav) * 100) + '%"></i></span><span class="pv-num">' + c.fav + "</span></p>" +
      '<p class="pv-words">' + esc(c.words.join(" · ")) + "</p></div>" +
      body +
      '<div class="pv-friction">' +
      (flags.length ? '<div class="pv-flags">' + flags.map(([f, n]) => '<p class="pv-flagline"><span>' + badge(f) + "<span>" + esc(f) + '</span></span><span class="pv-num">' + n + "</span></p>").join("") + "</div>" : "") +
      (quotes ? '<details class="pv-quotes"><summary>' + quotes + (quotes === 1 ? " friction quote" : " friction quotes") + "</summary></details>" : "") +
      "</div></article>"
  }

  const note = document.querySelector("#variants .fr-matrix-note")
  if (note) {
    const seen = (note.textContent.match(/Favourite votes[^.]*\.?[^.]*\./) || [""])[0]
    note.dataset.seen = seen
    note.classList.add("pv-note")
    note.innerHTML = cards.length > 3 ? '<button type="button" class="pv-all"></button>' : ""
  }

  const scroller = document.createElement("div")
  scroller.className = "pv-scroller"
  scroller.tabIndex = 0
  scroller.setAttribute("role", "region")
  scroller.setAttribute("aria-label", "Variants compared")
  const rail = '<div class="pv-rail"><span><button type="button" class="pv-info" popovertarget="pv-key"><i>i</i>Key</button></span><span>Favourite</span>' +
    axes.map((s) => "<span>" + esc(s.name) + "<small>" + esc(s.ends.replace(" to ", " → ")) + "</small></span>").join("") +
    "<span>" + (axes.length ? "Friction" : "") + "</span></div>"
  scroller.innerHTML = '<div class="pv-row">' + rail + cards.map(card).join("") + "</div>"
  const made = [...scroller.querySelectorAll(".pv-card")]
  cards.forEach((c, i) => { if (c.quotes) made[i].querySelector(".pv-quotes")?.append(c.quotes) })
  old.replaceWith(scroller)
  // the key: a popover in the page's colour code, opened from the rail
  const seenText = (document.querySelector("#variants .fr-matrix-note")?.dataset.seen) || ""
  const pop = document.createElement("div")
  pop.id = "pv-key"; pop.className = "pv-pop"; pop.setAttribute("popover", "")
  const prow = (mark, title, text) => '<div class="pv-pop-row">' + mark + "<p><b>" + esc(title) + "</b>" + esc(text) + "</p></div>"
  pop.innerHTML =
    prow('<span class="pv-strip" aria-hidden="true">' + [30, 45, 60, 80, 100].map((h) => '<b><i style="--h:' + h + '%"></i></b>').join("") + "</span>", "Ratings, 1 → 5", "Share of the ratings at each score. Darker is higher.") +
    prow('<span class="pv-num">3.8</span>', "Average", "Shown from 5 ratings.") +
    prow('<span class="pv-track"><i style="inline-size:100%"></i></span>', "Most favourite votes", seenText || "Counts any variant a tester named.") +
    "<hr>" + Object.keys(ABBR).map((l) => prow(badge(l), l, RULES[l] || "")).join("") +
    "<hr>" + prow('<span class="pv-who"></span>', "One person's ratings", "Hover or focus a quote.")
  document.body.append(pop)
  pop.addEventListener("toggle", (e) => {
    if (e.newState !== "open") return
    const r = scroller.querySelector(".pv-info").getBoundingClientRect(), w = pop.offsetWidth
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px"
    pop.style.top = Math.min(r.bottom + 4, innerHeight - pop.offsetHeight - 8) + "px"
  })
  scroller.querySelectorAll(".pv-quotes .fr-quotes").forEach((ul) => {
    const lis = [...ul.children].sort((x, y) => Number(!!y.querySelector(".fr-flag")) - Number(!!x.querySelector(".fr-flag")))
    lis.forEach((li, k) => { li.classList.toggle("is-more", k >= 3); ul.append(li) })
    if (lis.length > 3) {
      const more = document.createElement("button"); more.type = "button"; more.className = "pv-more"
      const label = () => (more.textContent = ul.classList.contains("is-all") ? "Show 3" : "+" + (lis.length - 3) + " more")
      more.addEventListener("click", () => { ul.classList.toggle("is-all"); label() }); label(); ul.after(more)
    }
    ul.querySelectorAll(".fr-flag").forEach((f) => { f.outerHTML = badge(f.textContent.trim()) })
  })
  scroller.querySelectorAll(".pv-axis .pv-k").forEach((k) => { const sc = axes.find((x) => x.name === k.textContent); if (sc) k.title = sc.ends })
  scroller.querySelectorAll(".fr-quote-text").forEach((b) => { const span = document.createElement("span"); span.className = "pv-clamp"; span.append(...b.childNodes); b.append(span) })

  // folding
  const all = document.querySelector(".pv-all")
  const sync = () => {
    const folded = made.filter((m) => m.classList.contains("is-min")).length
    if (all) all.textContent = folded ? "Show all " + made.length : "Show the top 3"
    bar?.querySelectorAll("[data-f]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === root.dataset.pvFlags)))
  }
  const setTop = (only) => made.forEach((m, i) => m.classList.toggle("is-min", only && !top.has(i)))
  scroller.addEventListener("click", (e) => {
    const fold = e.target.closest(".pv-fold"), min = e.target.closest(".pv-min")
    if (fold) { fold.parentElement.classList.remove("is-min"); fold.parentElement.querySelector(".pv-min").focus() }
    if (min) { min.closest(".pv-card").classList.add("is-min"); min.closest(".pv-card").querySelector(".pv-fold").focus() }
    if (fold || min) sync()
  })
  all?.addEventListener("click", () => { setTop(!made.some((m) => m.classList.contains("is-min"))); sync() })

  // a quote lights its author's ratings in the bars above it
  const trace = (li, on) => {
    const id = (li.querySelector("a[href^='#']")?.getAttribute("href") || "").slice(1)
    const scores = [...(document.getElementById(id)?.querySelectorAll(".fr-mini b") || [])].map((b) => Number(b.textContent))
    const strips = li.closest(".pv-card").querySelectorAll(".pv-strip")
    li.classList.toggle("is-on", on)
    scores.forEach((s, k) => strips[k]?.children[s - 1]?.classList.toggle("is-hit", on))
  }
  scroller.querySelectorAll(".pv-quotes .fr-quote").forEach((li) => {
    li.addEventListener("mouseenter", () => trace(li, true))
    li.addEventListener("mouseleave", () => trace(li, false))
    li.addEventListener("focusin", () => trace(li, true))
    li.addEventListener("focusout", () => trace(li, false))
  })

  // a note in the list: variant, name, three bars, friction in one line, badges; the rest on hover
  const TONE = [26, 40, 56, 76, 100]
  document.querySelectorAll(".fr-notes .fr-card > .fr-row").forEach((row) => {
    const name = row.querySelector(".fr-name"), mini = row.querySelector(".fr-mini"), snip = row.querySelector(".fr-snippet")
    if (!name || !mini) return
    const date = (row.querySelector(".fr-row-top .fr-meta")?.textContent.trim() || "").replace(/ 20\d\d,/, ",")
    const tags = [...row.querySelectorAll(".fr-row-meta .fr-tag")].map((t) => t.textContent.trim())
    const variant = (tags.find((t) => /^Variant /.test(t)) || "").replace("Variant ", "")
    const persona = tags.find((t) => !/^Variant /.test(t)) || ""
    const flags = [...row.querySelectorAll(".fr-flag")].map((f) => f.textContent.trim())
    const device = [...(row.querySelector(".fr-env")?.childNodes || [])].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).find((t) => /^(phone|tablet|desktop)/.test(t))
    const scores = [...mini.querySelectorAll("b")].map((b) => Number(b.textContent))
    mini.querySelectorAll("b").forEach((b, k) => { b.style.setProperty("--s", scores[k]); b.style.setProperty("--tone", TONE[scores[k] - 1] + "%") })
    mini.title = (mini.getAttribute("aria-label") || "").replace(/, out of 5$/, "")
    const envText = (row.querySelector(".fr-env")?.textContent || "").replace(/\s*·\s*/g, " · ").trim()
    const mk = (cls, html) => { const e = document.createElement("span"); e.className = cls; e.innerHTML = html; return e }
    row.classList.add("pn")
    row.replaceChildren(
      mk("pn-var", esc(variant.length > 2 ? variant.slice(0, 3) : variant)), name, mini, ...(snip ? [snip] : []),
      mk("pn-flags", flags.map(badge).join("")),
      mk("pn-dev", device ? icon(device.split(" · ")[0], envText) : ""),
      mk("pn-meta", '<span class="pv-num">' + scores.join(" · ") + "</span>" + (persona ? '<span class="pn-persona">' + esc(persona) + "</span>" : "") + '<span class="pn-date">' + esc(date) + "</span>")
    )
  })


  // round 9 · one date form: day, month, time; the year is in the tooltip
  const shortDate = (s) => s.replace(/ 20\d\d,/, ",")
  const short3 = (v) => (v.length > 2 ? v.slice(0, 3) : v)
  document.querySelectorAll(".fr-card-head time").forEach((t) => { t.title = t.textContent.trim(); t.textContent = shortDate(t.textContent.trim()) })
  // an open note says each thing once: the variant is the letter in the head, in both views
  document.querySelectorAll(".fr-notes .fr-card").forEach((card) => {
    const mark = card.querySelector(".fr-row.pn .pn-var"), big = card.querySelector(".fr-name-big")
    const rated = [...card.querySelectorAll(".fr-facts > span")].find((x) => /^Rated /.test(x.textContent.trim()))
    const full = rated ? "Rated variant: " + rated.textContent.trim().replace(/^Rated\s+/, "") : ""
    if (mark && full) mark.title = full
    if (mark && big) { const v = document.createElement("span"); v.className = "pn-var"; v.textContent = mark.textContent; v.title = full; big.prepend(v) }
    if (rated) rated.remove()
    card.querySelectorAll(".fr-body .fr-flag").forEach((f) => { const label = f.textContent.trim(); f.classList.add("pf"); f.innerHTML = badge(label) + "<span>" + esc(label) + "</span>" })
  })
  // sessions without a note, and the notes of the first form: the row of a note, with what they have
  const cell = (cls, html) => { const e = document.createElement("span"); e.className = cls; e.innerHTML = html || ""; return e }
  const envOf = (li) => (li.querySelector(".fr-env")?.textContent || "").replace(/\s*·\s*/g, " · ").trim()
  const asRow = (li, o) => {
    const date = cell("ps-date", esc(shortDate(o.date))); date.title = o.date
    const del = li.querySelector("[data-delete]"); if (del) del.classList.add("ps-del")
    const v = cell("pn-var", esc(short3(o.variant || ""))); if (o.variantTitle) v.title = o.variantTitle
    li.classList.add("ps")
    li.replaceChildren(cell("ps-chev"), v, cell("fr-name" + (o.name === "Unnamed" ? " is-quiet" : ""), esc(o.name)), o.mini || cell("fr-mini"),
      cell("fr-snippet" + (o.quiet ? " is-quiet" : ""), esc(o.text)), cell("ps-fav", o.fav ? "Favourite <b>" + esc(short3(o.fav)) + "</b>" : ""),
      cell("pn-dev", o.device ? icon(o.device, o.env || o.device) : ""), date, ...(del ? [del] : []))
  }
  document.querySelectorAll(".fr-silent-row").forEach((li) => {
    const what = (li.querySelector(":scope > .fr-meta")?.textContent.trim() || "").split(/,\s*/)
    const device = /^(phone|tablet|desktop)$/.test(what.at(-1)) ? what.pop() : ""
    asRow(li, { name: li.querySelector(".fr-silent-name")?.textContent.trim() || "", date: li.querySelector(".fr-silent-main .fr-meta")?.textContent.trim() || "", text: what.join(", "), quiet: true, device, env: envOf(li) })
  })
  document.querySelectorAll(".fr-legacy-row").forEach((li) => {
    const tags = [...li.querySelectorAll(".fr-tag")].map((t) => t.textContent.trim())
    const pairs = [...(tags.find((t) => /\d/.test(t)) || "").matchAll(/([A-Za-z]+) (\d)/g)].map((m) => [m[1], Number(m[2])])
    const mini = cell("fr-mini", pairs.map((p) => '<b style="--s:' + p[1] + ";--tone:" + TONE[p[1] - 1] + '%">' + p[1] + "</b>").join(""))
    const label = pairs.map((p) => p[0] + " " + p[1]).join(", ") + " (scales of the first form)"
    mini.setAttribute("role", "img"); mini.setAttribute("aria-label", label); mini.title = label
    const saw = (tags.find((t) => /^Saw /.test(t)) || "").replace("Saw ", ""), fav = (tags.find((t) => /^Favourite /.test(t)) || "").replace("Favourite ", "")
    asRow(li, { name: li.querySelector(".fr-name")?.textContent.trim() || "", date: li.querySelector(".fr-legacy-top .fr-meta")?.textContent.trim() || "", text: li.querySelector(".fr-legacy-text")?.textContent.trim() || "", mini, variant: saw, variantTitle: saw ? "Saw variant: " + saw : "", fav })
  })

  // invitations: cards in a grid, and a dialog that creates many at once
  const invSec = document.querySelector("#fr-invites")
  const invList = invSec?.querySelector(".fr-inv-row")?.parentElement
  const invCard = (li) => {
    const name = li.querySelector('[data-slot="name"]'), state = li.querySelector(".fr-inv-state"), note = li.querySelector(".fr-inv-note"), tools = li.querySelector(".fr-inv-tools")
    const variant = (li.querySelector('[data-slot="variant"]')?.textContent || "").replace("Variant ", "")
    const dates = [...li.querySelectorAll(".fr-inv-dates span")].map((d) => d.textContent.trim())
    const last = (dates.at(-1) || "").replace(/ 20\d\d, .*$/, "").replace(/^\D+/, "").replace(/^just now$/, "now")
    const WORD = { feedback: "answered", created: "not opened" }
    if (state && WORD[state.textContent.trim()]) state.textContent = WORD[state.textContent.trim()]
    const head = el("pi-head"); head.append(el("pn-var", esc(variant.length > 2 ? variant.slice(0, 3) : variant)), name)
    const foot = el("pi-foot"); foot.append(state, el("pi-date", esc(last))); foot.title = dates.join(" · ")
    li.classList.add("pi")
    li.querySelector("[data-revoke]")?.classList.add("pd-quiet")
    li.replaceChildren(head, ...(note && note.textContent.trim() ? [note] : [el("")]), foot, ...(tools ? [tools] : []))
  }
  document.querySelectorAll("[data-delete]").forEach((b) => b.classList.add("pd-quiet"))
  if (invSec && invList) {
    // a dimmed card still answers the pointer: the page marks filtered rows inert, the prototype lifts that
    const lift = () => invList.querySelectorAll(".fr-inv-row[inert]").forEach((r) => r.removeAttribute("inert"))
    new MutationObserver(lift).observe(invList, { attributes: true, subtree: true, attributeFilter: ["inert", "class"] })
    invList.classList.add("pi-grid")
    invList.querySelectorAll(".fr-inv-row").forEach(invCard)
    const oldForm = invSec.querySelector("#fr-inv-form")
    ;[oldForm, invSec.querySelector("#fr-inv-out"), invSec.querySelector("#fr-inv-status")].forEach((x) => x && (x.style.display = "none"))
    const options = oldForm?.querySelector("select")?.innerHTML || ""
    const open = document.createElement("button"); open.type = "button"; open.className = "fr-button"; open.textContent = "Create invitations"
    const tool = document.createElement("div"); tool.className = "pi-bar"
    const filter = invSec.querySelector("#fr-inv-filter")
    invList.before(tool); if (filter) filter.style.display = "none"
    // round 9 · the filter speaks the cards' words and wears their swatches
    const STATES = [["feedback", "answered", "100%"], ["opened", "opened", "56%"], ["created", "not opened", "26%"], ["revoked", "revoked", ""]]
    const pf = document.createElement("div"); pf.className = "fr-mode fr-inv-filter pi-filter"; pf.setAttribute("role", "group"); pf.setAttribute("aria-label", "Show invitations")
    pf.innerHTML = '<button type="button" class="fr-seg" data-pf="all" aria-pressed="true">All <span class="fr-count"></span></button>' +
      STATES.map((x) => '<button type="button" class="fr-seg" data-pf="' + x[0] + '" aria-pressed="false"><i class="pv-sw' + (x[2] ? "" : " is-void") + '" style="--tone:' + (x[2] || "0%") + '"></i>' + x[1] + ' <span class="fr-count"></span></button>').join("")
    let current = "all"
    const applyFilter = () => {
      const rows = [...invList.querySelectorAll(".fr-inv-row")]
      pf.querySelectorAll("[data-pf]").forEach((b) => { const k = b.dataset.pf; b.setAttribute("aria-pressed", String(k === current)); b.querySelector(".fr-count").textContent = String(rows.filter((r) => k === "all" || r.dataset.status === k).length) })
      rows.forEach((r) => r.classList.toggle("is-off", current !== "all" && r.dataset.status !== current))
    }
    pf.addEventListener("click", (e) => { const b = e.target.closest("[data-pf]"); if (!b) return; current = b.dataset.pf; applyFilter() })
    new MutationObserver(applyFilter).observe(invList, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-status", "class"] })
    tool.append(pf); applyFilter()
    const hide = document.createElement("label"); hide.className = "pi-hide"; hide.innerHTML = '<input type="checkbox">Hide dimmed'
    hide.querySelector("input").addEventListener("change", (e) => invList.classList.toggle("is-compact", e.target.checked))
    tool.append(hide, open)

    const dlg = document.createElement("dialog"); dlg.className = "pm"; dlg.setAttribute("aria-labelledby", "pm-h")
    dlg.innerHTML = '<form method="dialog" novalidate><div class="pm-head"><h2 class="fr-h2" id="pm-h">Create invitations</h2><div class="pm-bal fr-meta"></div></div>' +
      '<div class="pm-table" role="group" aria-label="New invitations"><div class="pm-cols" aria-hidden="true"><span>Name</span><span>Note, optional</span><span>Variant</span><span></span></div></div>' +
      '<p class="pm-msg fr-meta" role="status"></p>' +
      '<div class="pm-foot"><p class="pm-keys fr-meta"><kbd>Enter</kbd><span>next row</span><kbd>⌘ Enter</kbd><span>create</span><kbd>⌫</kbd><span>on an empty row removes it</span></p>' +
      '<div class="pm-actions"><button type="button" class="fr-button fr-quiet" data-cancel>Cancel</button><button type="button" class="fr-button" data-create></button></div></div></form>'
    document.body.append(dlg)
    const bal = dlg.querySelector(".pm-bal")
    ;[invSec.querySelector("#fr-inv-next"), invSec.querySelector("#fr-inv-counts")].forEach((x) => x && bal.append(x))
    const counts = [...bal.querySelectorAll("#fr-inv-counts li")].map((li) => ({ name: li.querySelector(".fr-gen-name")?.textContent.trim() || "", rated: Number(li.dataset.rated || 0), open: Number(li.dataset.open || 0) }))
    const nextName = (bal.querySelector("#fr-inv-next strong")?.textContent || "").trim()
    const most = Math.max(1, ...counts.map((c) => c.rated + c.open))
    bal.insertAdjacentHTML("beforeend", '<span class="pm-balbars">' + counts.map((c) => '<span class="' + (c.name === nextName ? "is-next" : "") + '" title="' + esc(c.name + ": " + c.rated + " rated, " + c.open + " open" + (c.name === nextName ? ". Auto gives this one next." : "")) + '"><b><i class="is-open" style="--h:' + Math.round((c.open / most) * 100) + '%"></i><i class="is-rated" style="--h:' + Math.round((c.rated / most) * 100) + '%"></i></b>' + esc(c.name.length > 2 ? c.name.slice(0, 3) : c.name) + "</span>").join("") + "</span>")
    const table = dlg.querySelector(".pm-table"), createBtn = dlg.querySelector("[data-create]"), msgEl = dlg.querySelector(".pm-msg")
    const msg = (t, kind) => { msgEl.textContent = t; msgEl.dataset.kind = kind || "" }
    const rows = () => [...table.querySelectorAll(".pm-row")]
    const val = (r, n) => r.querySelector('[name="' + n + '"]').value.trim()
    const filled = () => rows().filter((r) => val(r, "name"))
    const label = () => { const n = filled().length; createBtn.textContent = n > 1 ? "Create " + n + " invitations" : "Create invitation" }
    const addRow = () => {
      const r = document.createElement("div"); r.className = "pm-row"
      r.innerHTML = '<input class="fr-input" name="name" maxlength="80" autocomplete="off" placeholder="Name" aria-label="Name"><input class="fr-input" name="note" maxlength="200" autocomplete="off" placeholder="Who they are, where the link went" aria-label="Note, optional"><select class="fr-input" name="variant" aria-label="Variant">' + options + '</select><button type="button" class="pm-x" aria-label="Remove this row" title="Remove">×</button>'
      table.append(r); return r
    }
    const reset = () => { rows().forEach((r) => r.remove()); addRow(); msg("", ""); delete dlg.dataset.sure; label() }
    let busy = false
    const addInvite = (r) => {
      const li = document.querySelector("#fr-inv-tpl").content.firstElementChild.cloneNode(true)
      const sel = r.querySelector("select"), picked = sel.value
      const next = (bal.querySelector("#fr-inv-next strong")?.textContent || "").trim()
      const variant = picked ? sel.selectedOptions[0].textContent.trim() : next
      li.querySelector('[data-slot="name"]').textContent = val(r, "name")
      li.querySelector('[data-slot="variant"]').textContent = "Variant " + variant
      li.querySelector('[data-slot="created"]').textContent = "Created just now"
      li.querySelector(".fr-inv-state").textContent = "created"
      const note = li.querySelector('[data-slot="note"]'); if (note) note.textContent = val(r, "note")
      li.dataset.status = "created"
      invCard(li); li.classList.add("is-fresh"); invList.prepend(li)
    }
    const submit = () => {
      if (busy) return
      const todo = filled()
      rows().forEach((r) => r.classList.remove("is-fail"))
      if (!todo.length) { msg("Add at least one name.", "fail"); rows()[0].querySelector('[name="name"]').focus(); return }
      busy = true; createBtn.disabled = true; msg("Creating " + todo.length + "…", "")
      setTimeout(() => { // prototype: the real page posts each row to the endpoint that exists
        const failing = root.dataset.pvFail === "1" ? todo.at(-1) : null
        const ok = todo.filter((r) => r !== failing)
        ok.forEach(addInvite)
        busy = false; createBtn.disabled = false
        if (failing) {
          ok.forEach((r) => r.remove()); rows().filter((r) => r !== failing && !val(r, "name")).forEach((r) => r.remove())
          failing.classList.add("is-fail"); label()
          msg((ok.length ? ok.length + " created. " : "") + "Not created: " + val(failing, "name") + ". It stays here; try again.", "fail")
          failing.querySelector('[name="name"]').focus(); return
        }
        msg(ok.length === 1 ? "1 invitation created." : ok.length + " invitations created.", "ok")
        setTimeout(() => { dlg.close(); invList.querySelector(".is-fresh")?.scrollIntoView({ block: "nearest" }) }, q.get("hold") === "1" ? 600000 : 1100)
      }, 700)
    }
    dlg.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); return }
      const row = e.target.closest?.(".pm-row"); if (!row) return
      if (e.key === "Enter" && e.target.tagName !== "BUTTON") {
        e.preventDefault()
        const all = rows(), next = all[all.indexOf(row) + 1] || (val(row, "name") ? addRow() : null)
        ;(next || row).querySelector('[name="name"]').focus(); label()
      }
      if (e.key === "Backspace" && e.target.name === "name" && !e.target.value && !val(row, "note") && rows().length > 1) {
        e.preventDefault(); const all = rows(), i = all.indexOf(row); row.remove(); (all[i - 1] || all[i + 1]).querySelector('[name="name"]').focus(); label()
      }
    })
    dlg.addEventListener("input", label)
    dlg.addEventListener("click", (e) => {
      if (e.target.closest("[data-create]")) submit()
      if (e.target.closest("[data-cancel]")) dlg.close()
      const x = e.target.closest(".pm-x"); if (x) { x.closest(".pm-row").remove(); label(); rows().at(-1).querySelector('[name="name"]').focus() }
    })
    dlg.addEventListener("cancel", (e) => { const n = filled().length; if (n && !dlg.dataset.sure && !busy) { e.preventDefault(); dlg.dataset.sure = "1"; msg("Press Esc again to discard " + (n === 1 ? "1 row." : n + " rows."), "") } })
    open.addEventListener("click", () => { reset(); dlg.showModal(); rows()[0].querySelector('[name="name"]').focus() })
    if (q.get("inv") === "open") invSec.querySelector("details").open = true
  }

  // the status block as five tiles
  const list = document.querySelector(".fr-status-list")
  if (list) {
    const text = (id) => document.querySelector("#fr-status-" + id + " .fr-status-text")?.textContent.trim() || ""
    const raw = (t) => '<p class="pv-cap">' + esc(t) + "</p>"
    const tile = (label, href, cls, fig, vis) => (href ? '<a href="' + href + '"' : "<div") + ' class="pv-tile ' + cls + '"><span class="pv-k">' + label + "</span>" + fig + '<div class="pv-vis">' + vis + "</div>" + (href ? "</a>" : "</div>")
    const fig = (big, small) => '<p class="pv-fig"><b>' + esc(big) + "</b><small>" + esc(small) + "</small></p>"
    const tn = text("new")
    const mNew = tn.match(/^(\d+) new/)
    const newTile = tile("New", "", "", fig(mNew ? mNew[1] : /^First/.test(tn) ? "—" : "0", /^First/.test(tn) ? "first visit here" : tn.replace(/^.*?since/, "since")), "")
    const mv = text("variants").match(/Most favourite votes: (.+?) \((\d+) of (\d+)\) · (\d+) of (\d+)/)
    const short = (n) => (n.length > 2 ? n.slice(0, 3) : n)
    const vTile = tile("Variants", "#variants", "is-lead", mv ? fig(mv[1], mv[2] + " of " + mv[3] + " votes") : raw(text("variants")),
      '<span class="pv-vbars">' + cards.map((c) => '<span class="' + (c.fav > 0 && c.fav === leadFav ? "is-lead" : "") + '"><b><i style="--h:' + Math.round((c.fav / maxFav) * 100) + '%"></i></b>' + esc(short(c.name)) + "</span>").join("") + "</span>" +
      (mv ? '<p class="pv-cap">' + mv[4] + " of " + mv[5] + " with five ratings</p>" : ""))
    const mp = text("people").match(/^(\d+) of (\d+) notes carry a flag: (.*)$/)
    const pTile = tile("Flags", "#notes-h", "", mp ? fig(mp[1], "of " + mp[2] + " notes") : raw(text("people")),
      mp ? '<span class="pv-counts">' + mp[3].split(", ").map((x) => { const m = x.match(/^(.*) (\d+)$/); return "<span>" + badge(m[1]) + '<span class="pv-num">' + m[2] + "</span></span>" }).join("") + "</span>" : "")
    const md = text("devices").match(/^(\d+) known environments?; quick scans on (.+); (\d+) sessions? recorded none$/)
    const dTile = tile("Devices", "", "", md ? fig(md[1], "environments") : raw(text("devices")),
      md ? '<span class="pv-envs">' + md[2].split(/ and |, /).map((e) => "<span>" + badge("Quick scan") + icon(e.split(" · ")[0], e) + "<span>" + esc(e.split(" · ").slice(1).join(" · ")) + "</span></span>").join("") + '</span><p class="pv-cap">' + md[3] + " sessions: none recorded</p>" : "")
    const mi = text("invitations").match(/^(\d+) invited: (.*)$/)
    const tones = { answered: ["answered", "100%"], "opened without a note": ["opened", "56%"], "not opened": ["not opened", "26%"], revoked: ["revoked", ""] }
    const parts = mi ? mi[2].split(", ").map((x) => { const m = x.match(/^(\d+) (.*)$/); return { n: Number(m[1]), key: m[2] } }).sort((x, y) => Object.keys(tones).indexOf(x.key) - Object.keys(tones).indexOf(y.key)) : []
    const sw = (p, tag, extra) => "<" + tag + ' class="' + (tag === "span" ? "pv-sw" : "") + (tones[p.key]?.[1] ? "" : " is-void") + '" style="--tone:' + (tones[p.key]?.[1] || "0%") + ";" + extra + '"></' + tag + ">"
    const iTile = tile("Invitations", "#fr-invites", "", mi ? fig(mi[1], "invited") : raw(text("invitations")),
      mi ? '<span class="pv-seg">' + parts.map((p) => sw(p, "i", "flex:" + p.n)).join("") + '</span><span class="pv-keys">' + parts.map((p) => "<span>" + sw(p, "span", "") + '<span class="pv-num">' + p.n + "</span>" + esc(tones[p.key]?.[0] || p.key) + "</span>").join("") + "</span>" : "")
    const tiles = document.createElement("div")
    tiles.className = "pv-status"
    tiles.innerHTML = newTile + vTile + pTile + dTile + iTile
    list.replaceWith(tiles)
  }

  // prototype controls
  const samples = location.pathname.includes("samples")

  // round 10 · the softer light theme is on unless ?light=now; a switch for the theme sits in the head
  root.dataset.pvLight = q.get("light") === "now" ? "now" : "soft"
  try { const t = localStorage.getItem("pv-theme"); if (t === "light" || t === "dark") root.dataset.theme = t } catch (e) {}
  const headTool = document.querySelector(".fr-head .fr-button")
  if (headTool) {
    const tb = document.createElement("button"); tb.type = "button"; tb.className = "fr-button fr-quiet pv-theme"
    tb.innerHTML = '<svg class="is-sun" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"/></svg>' +
      '<svg class="is-moon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 9.6A5.8 5.8 0 0 1 6.4 2.5a5.8 5.8 0 1 0 7.1 7.1z"/></svg>'
    const dark = () => (root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches)
    const name = () => { const t = "Switch to the " + (dark() ? "light" : "dark") + " theme"; tb.setAttribute("aria-label", t); tb.title = t }
    tb.addEventListener("click", () => { root.dataset.theme = dark() ? "light" : "dark"; try { localStorage.setItem("pv-theme", root.dataset.theme) } catch (e) {} name() })
    name(); headTool.before(tb)
  }

  const bar = document.createElement("div")
  bar.className = "pv-bar"
  bar.innerHTML = '<span>Prototype, round 11, the last</span><button data-light aria-pressed="' + (root.dataset.pvLight === "soft") + '">Light theme: warmer</button><button data-fail aria-pressed="false">Simulate a failed creation</button>' +
    '<button data-q>Quotes: open or fold all</button><a href="' + (samples ? "ceiling.html" : "samples.html") + '">' + (samples ? "Data: ceiling (20 notes)" : "Data: samples (4 notes)") + "</a>" +
    '<a href="?' + (q.get("many") === "1" ? "" : "many=1&quotes=open") + '">' + (q.get("many") === "1" ? "Many quotes: off" : "Many quotes (simulated)") + "</a>" +
    ""
  document.body.append(bar)
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button")
    if (!b) return
    if ("light" in b.dataset) { root.dataset.pvLight = root.dataset.pvLight === "soft" ? "now" : "soft"; b.setAttribute("aria-pressed", String(root.dataset.pvLight === "soft")); return }
    if ("fail" in b.dataset) { root.dataset.pvFail = root.dataset.pvFail === "1" ? "0" : "1"; b.setAttribute("aria-pressed", String(root.dataset.pvFail === "1")); return }
    if (b.dataset.f) root.dataset.pvFlags = b.dataset.f
    else { const d = [...scroller.querySelectorAll(".pv-quotes")]; const open = !d.every((x) => x.open); d.forEach((x) => (x.open = open)) }
    sync()
  })

  setTop(q.get("all") !== "1")
  if (q.get("quotes") === "open") scroller.querySelectorAll(".pv-quotes").forEach((d) => (d.open = true))
  sync()
  if (!q.has("top")) document.querySelector("#variants").scrollIntoView()
})()
`

for (const name of ["ceiling", "samples"]) {
  let html = readFileSync(new URL(`after/html/${name}.html`, root), "utf8")
  html = html.replace('<details class="ui-expand" data-fold="variants">', '<details class="ui-expand" data-fold="variants-proto" open>')
  if (!html.includes('href="strm.css"') || !html.includes('data-fold="variants-proto" open')) throw new Error(`${name}: the page's markup changed; adapt the replacements`)
  html = html.replace("</body>", `<style>${STYLE}</style>\n<script>${SCRIPT}</script>\n</body>`)
  writeFileSync(new URL(`spec-out/${name}.html`, root), html)
  console.log(`variants/${name}.html`)
}
