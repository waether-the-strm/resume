# NOW

Updated 16 Dec 2026.

## Goal

**Milestone 3, First impression and testing**, until 31 Dec:

- the guide (#207, #212);
- the new start of the page: #235 keys, rail and tldr; #236 the intro; #237 title 0 and the equation
  as sentences;
- the testing layer (#201 to #204, #218);
- analytics (#49, #152).

Then **milestone 2, Quiet launch v2.0.0**, target 28 Dec: strm.dev serves v2 without an
announcement, tag `v2.0.0`, the device check (#46), the domain switch runbook on #6, the release
issue (#47). Testers and `v2.0.x` fixes run until 31 Dec.

**Milestone 4, Premiere v2.1.0** follows in January (the date is Jan's, #234): the campaign with the
CV mailing, with #156 the share image, #157 the role, #184 CV variants, #12 Polish copy.

Milestone 1, the prototype recreated, was closed on 22 Nov.

## The roadmap

| #   | Milestone                    | What                                                                 | Due                  |
| --- | ---------------------------- | -------------------------------------------------------------------- | -------------------- |
| 1   | Prototype recreated          | done: the narrative works; a template for project pages              | 22 Nov, done         |
| 2   | Quiet launch v2.0.0          | strm.dev serves v2 without announcement; tag, device check, runbook  | 28 Dec (target)      |
| 3   | First impression and testing | the guide, the new start of the page, the testing layer, analytics   | 31 Dec; the goal now |
| 4   | Premiere v2.1.0              | the campaign with the CV mailing; share image, role, CV variants, PL | January, Jan's date  |
| 5   | Warmth                       | interactions and decorations; case studies (#42) moved here          | Feb                  |
| 6   | AI and tokens                | the browser's built-in AI restyles the page through design tokens    | Mar                  |
| 7   | Later                        | Norwegian, experiments, the insight loop                             | Mar                  |

Selected Work stays hidden in production. Testers and `v2.0.x` fixes run between the quiet launch
and the premiere.

The board: [strm.dev v2](https://github.com/users/waether-the-strm/projects/3). Every issue has a
milestone, a Status, a Horizon, a Who (Delegate / Lead / Jan) and Start and Target dates. Jan's own
queue is the board filter `who:Jan`, each with a kind (Decide, Brief, Write, Verify) and a timebox.

## State

- `rebuild` is v2 and the default branch, and it is protected: it changes only through a pull
  request with green checks. `main` and the live site are untouched (v1, `v1.2.0`).
- **The tour runs**, with motion allowed: the first frame holds a seed of the line that glints once;
  scrolling draws the equation in phases, then takes the one message through words, structure and
  the look, with a band and a haze under the guide. The rail and the blob show where the reader is;
  keys step between stops; stops click. Reduced motion and no JavaScript keep the finished page.
- **The blob holds the settings** (ADR 0012, built in #129, confirmed by Jan on the preview): its
  grid is navigation only (the start, the work); a `settings` row across both columns, marked with
  three dots, unfolds a quiet strip with sound, theme and language, in a well of the page's colour.
  The landmark holds the blob and the `tldr` link. The blob works without the tour (reduced motion);
  without JavaScript the other language is a `noscript` link. The footer's language and theme
  controls are gone (#149, ADR 0012 amended).
- **Notation** (ADR 0011): the four questions, `how` and the first stop's title (`w+w+w`) are
  English in every language and live in `content/notation`. Each stop has a mark (`0`, `+`, `=`,
  `1`, `2.1`…) from `lib/stop-mark.ts`, drawn as a faint `ui-badge` left of its title.
- **The effects are built.** The exit bends the message through the prototype's displacement map
  (`#exit-warp`) and blurs it, one exit on every pointer (#133). Sparks mark where `how` leaves the
  equation and where it lands, in the accent (#135). `how?` stands in the middle for a one-second
  beat (`HOW_BEAT_MS`) and fades there on the way back (#136).
- **The visual baseline exists**: 27 stills of the prototype in `docs/spec/baseline/`, with
  `regenerate.sh` (#134).
- How it is built: the adapter `apps/site/src/scripts/tour.ts` writes attributes, the looks are
  `apps/site/src/styles/tour.css` (ADR 0009). Everything else is a part in `scripts/parts`: rail,
  blob, keys, sound, sparks and exit. The engine, `packages/narrative`, has no DOM. A preference
  store also hears changes of the theme and motion attributes made elsewhere. The settle tells the
  store what the page kept of its write (#155).
- The page: home in English and Polish (v2 is released in English only), `/cv` with a real italic
  face, project pages for projects that have a body (none published), 404 pages, prefetch on intent,
  a production-only indexing flag (the stage of the build, `STRM_STAGE`, ADR 0013). Stylesheets
  under 16 KB are inlined on purpose (`astro.config.mjs`): the home page loads one stylesheet file.
- **Search and sharing** (#154): JSON-LD `Person`, `WebSite` and `ProfilePage` from content, a share
  image per language (a start), the slash form everywhere, a sitemap of the four indexable pages.
  The desktop scroll hint hides once the page is more than 8 px down, the prototype's rule (#153).
- CI: format, types, unit tests, build, about 350 Playwright tests (scenarios A to E and G by id, G
  in its own project; the tour, rail, blob, accessibility) and a performance budget for the finished
  page and the tour. Run Playwright locally with a port of your own (`E2E_PORT`).
- **Stages and the testing layer** (ADR 0013): production builds English only; `STRM_STAGE`
  (`production`, `preview`, `local`) decides what a build serves. The testing layer appears only
  through `?tester=`, `?test` or `?fl=`.
- **Done since 22 Nov:** the domain zone on Cloudflare (records DNS-only until the switch); the
  feedback database (D1 `strm-telemetry`) and the reading panel `/_feedback-review` behind Basic
  auth (#189); the CV page from Jan's PDF (#186); the stage flag (#185); motion patterns and the
  feedback panel's motion (#193, #194); the screenshots-in-PR rule (#211); CI timeouts and
  diagnostics (#217).
- Decisions: ADR 0001 to 0008 and 0010 to 0012 accepted, 0009 accepted on 22 Nov.

## How the work is split

The lead session keeps judgement; the rest is given away (the `session` skill, "Delegated work").
Everything is handed over on GitHub: the current batch is issue #96, a finished pull request gets
the label `ready for review`, the review is a comment on it (`AGENTS.md`, "Handing work over").
`rebuild` is protected: it changes only through a pull request with green checks.

- **Cursor** does the testing-layer PRs: #205, #209, #213, #214, #218.
- **Claude agents** do #212 (the guide) and #235 to #237 (the new start of the page). The reference
  for the intro is the branch `lab/intro` (not for merge).
- **The lead session** reviews on the render and merges.
- **Jan's queue** is the board filter `who:Jan`.

**On starting a session:** `gh pr list --label "ready for review"` before anything else, and start a
watcher for new ones. Brief Jan before each batch.

## In progress

- **First: #291, the soft start.** Until the premiere, **Monday 11 January 2027** (#234), strm.dev
  shows a cover: the intro's stars, "How to build a page", the days left, a CV button and a slim
  blob. Testers get the full site on an unlisted path (`/t/`), with an invitation key checked
  against D1. The panel tracks the invitations. A Fable session leads it. The technical part comes
  first, and the look is iterated later. Batch: #96.
- **The cutover (#47) waits for the cover.** strm.dev stays on v1 until then. The runbook is on #47,
  and the first tester links go out only on strm.dev, with keys.
- Merged on 15 and 16 Dec:
  - #272 welcome and form;
  - #284 and #288 the blob on a phone (translate only);
  - #289 the feedback mail in HTML, with a link to the note itself;
  - #290 ADR 0014: current browsers only.
- Nothing is half-done in the lead session.

## Waiting for Jan

- #291's open questions: the cover's copy (EN), the countdown's form, the slim blob, indexing, the
  link format. The Fable session asks them.
- #249: pick three of the five copy variants. Also the welcome line "Both English and Polish
  versions are live", which is wrong for an English-only production.
- #46: iOS Safari, a real wheel, the sound by ear, 360×640. Desktop Firefox, Chrome and Safari are
  done.
- Writing: #227, #233.

## Next step

1. #291: slices 2 → 4 → 3 (invitations, the `/t/` gate, the panel), and 5 (the cover) in parallel.
2. Then the cutover, following the runbook on #47, with the cover in the release, and the tester
   invitations.
3. After that: #242, analytics (#49), the premiere campaign (#234).
