# NOW

Updated 19 Dec 2026.

## Goal

**Milestone 3, First impression and testing**, until 31 Dec:

- the guide (#207, #212);
- the new start of the page: #235 keys, rail and tldr; #236 the intro; #237 title 0 and the equation
  as sentences;
- the testing layer (#201 to #204, #218);
- analytics (#49, #152).

**Milestone 2, Quiet launch v2.0.0, is live since 17 Dec**: strm.dev serves the cover, without an
announcement (the runbook on #47, steps 1 to 9). What is left of it: the device check (#46), the
testers, the rest of the runbook. `v2.0.x` releases run until the premiere; **`v2.0.1` is ready on
`rebuild` and waits for Jan's signal** (below).

**Milestone 4, Premiere v2.1.0** follows in January (the date is Jan's, #234): the campaign with the
CV mailing, with #156 the share image, #157 the role, #184 CV variants, #12 Polish copy.

Milestone 1, the prototype recreated, was closed on 22 Nov.

## The roadmap

| #   | Milestone                    | What                                                                 | Due                  |
| --- | ---------------------------- | -------------------------------------------------------------------- | -------------------- |
| 1   | Prototype recreated          | done: the narrative works; a template for project pages              | 22 Nov, done         |
| 2   | Quiet launch v2.0.0          | strm.dev serves the cover (soft start); tag, device check, runbook   | live since 17 Dec    |
| 3   | First impression and testing | the guide, the new start of the page, the testing layer, analytics   | 31 Dec; the goal now |
| 4   | Premiere v2.1.0              | the campaign with the CV mailing; share image, role, CV variants, PL | January, Jan's date  |
| 5   | Warmth                       | interactions: the pill that splits and its game; case studies (#42)  | Feb                  |
| 6   | AI and tokens                | the browser's built-in AI restyles the page through design tokens    | Mar                  |
| 7   | Later                        | Norwegian, experiments, the insight loop                             | Mar                  |

Selected Work stays hidden in production. Testers and `v2.0.x` fixes run between the quiet launch
and the premiere.

Two things came in ahead of the plan, by Jan's choice as the launch got close (16 and 17 Dec). The
cover (ADR 0015, #291) is what the quiet launch now ships: strm.dev shows it until the premiere, and
testers get the full page at `/t/`. The pill that splits (ADR 0016, #305) and its game (#317) belong
to milestone 5 and were pulled forward: they are built, their flag is gone since 19 Dec, and they go
to production with `v2.0.1`. Neither moves a date.

**Infra, alongside the milestones** (milestone "Infra · Own runner and a private repository", agreed
with Jan on 19 Dec; not a release, no date of its own):

1. **CI trimmed, e2e on a server of our own** (#421, #420): one e2e job per change, a nightly run on
   `rebuild`; the runner in `infra/runner` takes the job once the variable `E2E_RUNNER` is set. Jan
   buys GitHub Pro (#422) and the server, Netcup RS 2000 G12.5 for 12 months, after support answers
   (#423).
2. **The repository goes private**, with branch protection on Pro, once the runner works (#420, step
   6).
3. **The private panel `/_/`** behind Cloudflare Access with GitHub (#409, #410, merged after the
   `v2.0.1` tag; Jan sets Access up, #424). Later, private documents in R2 behind the same gate
   (#409, step 4).
4. **Later:** the shareable packages extracted into public repositories during a clean-up of Jan's
   GitHub (#425); the server hosts more with Compose and Caddy, no Coolify: analytics, n8n, staging,
   backups to R2, optional Cloudflare cost alerts (#426).

The board: [strm.dev v2](https://github.com/users/waether-the-strm/projects/3). Every issue has a
milestone, a Status, a Horizon, a Who (Delegate / Lead / Jan) and Start and Target dates. Jan's own
queue is the board filter `who:Jan`, each with a kind (Decide, Brief, Write, Verify) and a timebox.

## State

- `rebuild` is v2 and the default branch, and it is protected: it changes only through a pull
  request with green checks. **`main` is the released line**: it was moved to `rebuild` at the
  cutover and carries the tag `v2.0.0` (17 Dec), which is what strm.dev serves. A release is: `main`
  fast-forwarded to a green `rebuild`, a `v*.*.*` tag on it, the Deploy run watched (the runbook on
  #47). Only on Jan's word.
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
  (`production`, `preview`, `local`) decides what a build serves. On previews the testing layer
  opens through `?tester=`, `?test` or `?fl=`; a production build also asks for an invitation key.
- **The soft start is live** (ADR 0015, #291), in production since `v2.0.0`:
  - **The cover.** `showsCover(stage)`: production's `/` is the cover (indexed), previews show it at
    `/cover/`. One viewport: the intro's sky rendered at build time (`lib/sky.ts`), the title, one
    line, the days to the premiere beside the date (`lib/premiere.ts`), the CV button, a blob with
    the CV and the theme. First version of the look; the copy is a working draft.
  - **The tester path.** `/t/` is the full home page, `noindex`. The Worker runs first there
    (`src/worker/tester-path.ts`) and serves it only for a known key; anything else goes to
    `/#closed`. A link is `/t/?tester=Ada&k=7KQ2MX`. The cover sends a browser that holds an
    invitation back to `/t/` (`lib/way-back.ts`).
  - **Invitations.** Table `invites` in D1 (migration 0003, applied on 16 Dec), the API behind the
    panel's auth (`/api/invites`), and the Invitations view in `/_feedback-review` in the place of
    the link generator: create, copy, status (created, opened, feedback, revoked), filter, revoke.
    Notes and session starts carry `inviteKey`.
- **Done since 22 Nov:** the domain zone on Cloudflare (records DNS-only until the switch); the
  feedback database (D1 `strm-telemetry`) and the reading panel `/_feedback-review` behind Basic
  auth (#189); the CV page from Jan's PDF (#186); the stage flag (#185); motion patterns and the
  feedback panel's motion (#193, #194); the screenshots-in-PR rule (#211); CI timeouts and
  diagnostics (#217).
- Decisions: ADR 0001 to 0015 and 0017 to 0021 accepted (0018, the pill is a link for readers,
  amended on 19 Dec: every pointer press splits; 0021, the game's shared board, on 18 Dec); 0016,
  the pill that splits, and 0022, the site measures its own use, accepted by Jan on 19 Dec.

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

- **#291, the soft start, is built and checked.** Jan saw the cover (#299, closed) and ran an
  invitation end to end on the preview (#300, closed). His one change to the cover, the blob, is in
  (#302).
- **The cutover is done as far as step 9** (#47): `v2.0.0` is live. The runbook's later steps
  (testers, after) are on #47, each started by Jan's message naming the step.
- **`v2.0.1` is ready on `rebuild`**: the pill that splits, its strain, its hint, the game, its
  shared board and its menu, on every stage. The flag `splitsPill` and `removedWhenPillIsWhole` are
  deleted (#392, 19 Dec); `/play/` ships, unindexed, as the place the filled pill's link goes with
  no JavaScript and under reduced motion. A production build was driven by hand before the hint went
  in: the cover splits, strains, starts the game and gives the cover back; before any press it
  loaded 31.8 KB gzip of scripts and styles (19.7 KB before), the game and the board only after the
  press; the hint adds about 2.4 KB gzip to that. CI builds production only in `seo.spec.ts`, which
  reads markup. Not checked before the release, by Jan's choice: iOS Safari, Android, Firefox, a
  pen, the real Worker's board on strm.dev.
- **The pill that splits** (ADR 0016 proposed, 0017, 0018; #305). The cover's "Read the CV"
  stretches, tears with a ploop and lands as two buttons, "Boring, gimme some fun!" and "noo, I
  really want to see your CV!". **Every pointer press splits, however short** (#393, 19 Dec): a tap
  on a touchpad was as short as a reader's synthesized press and followed the link, so the 10 ms
  rule is gone (ADR 0018, amended; Enter and a click with no pointer event still follow the link).
  `/lab/` holds Jan's experiments (`showsLab`, not in production, never indexed). The pair takes
  presses from 842 ms. **The merge** (#314, built in #322): the split backwards at 3.6×, the ploop
  turned round as its sound, and the merge by itself after 3.5 s without input (not while the pair
  has keyboard focus). **The vertical split** (#315, built in #323): below 760 px the pair is a
  column and the pill tears up and down, a sheet of strands between the long edges; from the middle
  by default, or hanging from the top (`columnHang`), with the upper half's pull shifted by
  `columnBalance`. The lab's two-state settings are toggles that show their state (#326); its
  scrubber shows the stages of the motion, a tap on one filters the panel to its settings, and the
  panel shows only the settings that apply (#328, the standard of every lab). Both wait for Jan's
  ear and phone (#324). **The strain** (#382, built in #384 on 18 Dec): a mouse or a pen held on the
  pill for more than 150 ms strains it, a playhead on the split's own frames that stops short of the
  first strand letting go, with a synthesised creak; letting go on the pill tears it from there,
  letting go elsewhere eases it back. Touch does not strain. Jan accepted its look and its creak as
  set (19 Dec, #385 closed). **The lab's panel** (#387, built in #390 on 19 Dec) is tidy enough to
  show to people: three motions, `Split | Strain | Hint`, each with its own line and settings;
  folded, the first two are 782 px and 563 px (from 4189); a show mode without the panel (`?show`);
  a switch for each animation in the stage (`?off=split,strain,hint`). **The hint** (ADR 0016, "The
  hint"; built twice on 19 Dec, #397 then #401 after Jan sent the first back, then changed twice
  more by his word: #404, #406): while the pill is whole it plays a round by itself, **whatever the
  visitor is doing** (#406: no waiting for idleness; only a press on the pill ends a round): two
  twitches, then "pssst…", then "pssst… hold me!" in place of its words, then its words back, round
  and round; the first twitch 3.6 s after the page is rendered, "pssst…" at about 7.6 s (#404: the
  waits 40% shorter). **The pill is rubber** (`rubber.ts`): a twitch is a wobble both ways (about
  +12.5, -6.8, +3.2 px), and the pill shrinks and grows to the length of its words with a spring,
  drawn by the gum while the layout stays as it is. The spring's numbers are constants, not
  settings, by Jan's word. It lives beside the state (`data-hint`), a press at any moment is a press
  at rest, the link keeps its name, and with no fine pointer that hovers it stops at "pssst…". The
  twitch creaks only after the visitor's first press. Jan has seen it on the previews and steered it
  from there.
- **The feedback panel has one code for each kind of information** (ADR 0020 on the structure of ADR
  0019; #338, built in #356 to #365 on 18 Dec): five status tiles, the variants as one row of cards
  beside a rail of labels (three open, the rest strips), quotes as bubbles with "this person", the
  key as a popover, notes as one-line rows, invitations as cards with a filter that dims, a dialog
  that creates several invitations from the keyboard, a theme switch. The spec is
  `docs/spec-panel/`; the page's code is one file per section in
  `apps/site/src/worker/feedback-page/`. The colours are local to the panel until #351. With the
  fixture the page is 2.71 screens on a desktop (was 4.35) and 4.32 on a phone (was 6.16); the first
  note starts lower, at 1.25 and 1.74 screens (was 0.76 and 1.55), because the variants row is open
  above it. The two larger structures, views and people, are parked in #346.
- **The game behind "Boring, gimme some fun!" has an MVP** (#317), pulled forward by Jan on 18 Dec
  as the cover's first warmth: the words become bricks under a flood of the accent, the pill falls
  and is the paddle, the score is the time, a board in the browser. On previews and local builds
  only until #392; `?play` and `?play=bot` start it at once. **Round 2, the warmth**, is on the same
  PR (#378): the flood is a splat of paint, the paddle is rubber, the bricks stand apart, lift, pop
  and crack, light shakes and a hit-stop, synthesised sounds that follow the sound preference, a
  ball trail and a combo. The looks with a choice are settings in `params.ts` (`JUICE`). Jan played
  it on his phone and laptop and liked it. **The shared board** (ADR 0021) is its own PR on top of
  #378: the ten fastest per stage in D1, cheap checks against fakes, Hide in the panel. Migration
  0004 is applied (18 Dec). Fable's review of #381 (4 fixes, 2 nits) is fixed and answered on the PR
  (18 Dec). On 19 Dec the end card's buttons were brought to strm-ui on #378 (one filled pill, again
  as the quiet one, back as a word). **The game's menu** is a third PR on top of #381: the site's
  blob in a compact draft (`is-compact`, `is-down` in strm-ui, at `/ui`), a round button with a
  hamburger in the top corner; open, it pauses the play and shows the board and the settings (sound,
  shakes, theme). **All three are on `rebuild`** since 19 Dec, as one squash commit (#378, with #381
  and #383 merged into their bases first), each after two rounds of review. The cursor stays while
  the mouse steers and goes only while the keys do (Jan, 19 Dec); a designed, interactive cursor is
  parked in #389. #317 stays open until `v2.0.1` is out and a game on strm.dev has saved a time. **A
  failed read no longer decides** (#388, 19 Dec): only a failed save hands the visit to the
  browser's board; a slow or failed read falls back for that read alone.
- **The game's stones are in** (#396, by Opus in the cloud, steered by Jan in six rounds; merged on
  19 Dec on Jan's word after the lead's review and one round of fixes): the bricks as faceted stones
  in WebGL2, the words inside them, a board that leans, a marble ball, a stone paddle, new sounds.
  On wherever WebGL2 runs on a real GPU; a software GPU, no WebGL2, `?gems=0` and a lost context
  play on the CSS blocks. Known and open: words are cut at a stone's edge with no other copy on
  screen; no fallback by frame time; nobody has run the stones on a phone, in Safari or in Firefox.
  **With the stones the paddle is a slim slab and the ball a marble that follow the theme** (#402,
  by Opus: graphite on the light page, cream on the dark one, mixes of the roles `--ink` and
  `--paper`; the pill sheds its words as it falls), and after a lost context the paddle is the pill
  again (#405). The stones' own colours in `gems.ts` and the shadows still stand beside the tokens.
- **The site measures its own use** (ADR 0022, #49; Jan, 19 Dec: what a stranger does on the cover
  and in its game, before `v2.0.1`). Anonymous by construction: a visit is one load of a page with a
  random id kept nowhere; a field is a word from a fixed set, a bounded number or yes/no; Global
  Privacy Control and Do Not Track are honoured in the page and in the Worker; no outside provider,
  no banner. **The foundation is on `rebuild`** (#411): the contract `apps/site/src/lib/usage.ts`
  (every event of the page, the pill and the game), the tracker `scripts/usage.ts` (about 2 KB gzip;
  reports the visit, the first sign of a person, leaving, scripts that fail), `POST /api/usage` in
  the Worker, table `usage_events` (migration 0005, **not applied to the remote database yet**:
  until then the endpoint answers 204 and stores nothing). The pill and the game take a `report`
  function, wired from the cover; nothing calls it yet. **Batch 12 (#96)** is open for agents Jan
  starts himself: #412 the pill and the cover report, #413 the game reports, #414 an export behind
  the panel's password, sample visits and Jan's browser not counted. The reading, a tab in the
  panel, is #415 (lead, a wireframe first). Checked on the pull request's preview: the endpoint
  answers as written. Not checked: a row in the real database, the beacon on leaving in Safari and
  on a phone.
- Nothing is half-done in the lead session. One pull request is open: #342 (Cursor, #242: a flick
  settles on a title card it has not seen), `ready for review` since 17 Dec and not reviewed. It
  changes the tour's settle in `packages/narrative`, which production does not show before the
  premiere, so it is not part of `v2.0.1`; it needs the lead's review and Jan's thumb on a phone.

## Waiting for Jan

- **Infra** (#422 to #424): buy GitHub Pro now (5 min); buy the Netcup server once support answers
  on MVA, renewal and CPU fair use (#423), then #420 from step 2; set up Cloudflare Access (#424).
  Review #421 and #410 (#410 after the `v2.0.1` tag). Both claim ADR 0023: the second to merge
  renumbers to 0024.
- **The signal for `v2.0.1`**, which Jan holds until the game's analytics are in (Jan, 19 Dec: the
  two go out together). The foundation is merged (#411); what the release still needs is #412 and
  #413 merged and migration 0005 applied. `rebuild` is otherwise ready and green. Then a session
  moves `main` to `rebuild`, tags, watches the deploy and plays once on strm.dev to see that the
  board saves.
- **#416, the measuring** (10 min): apply migration 0005
  (`pnpm --filter @strm/site exec wrangler d1 migrations apply strm-telemetry --remote`); start the
  three agents of batch 12 (the prompts are in the session's hand-over and the issues carry the
  detail); once #412 and #413 are merged, visit the preview as a stranger and read the rows with the
  lead session. One decision: whether `v2.0.1` waits for the note of #152. ADR 0022 lists seven
  points the lead session decided for him.
- Before the first invitation (step 12): the welcome line "Both English and Polish versions are
  live", which is wrong for an English-only production, and #249, three of the five copy variants.
- #46: iOS Safari, a real wheel, the sound by ear, 360×640. Desktop Firefox, Chrome and Safari are
  done.
- Writing: #227, #233.
- **#324, the merge and the vertical split**, by ear and on a phone (25 min): his JSON from the lab,
  and three default decisions of the column (the middle or the top, now a toggle in the lab, with
  the balance; the 760 px breakpoint; equal widths).
- **#366, the feedback panel on the preview** (25 min): the visual language is built; his check is
  the look and the feel against the prototype he chose, on a phone and in Safari too, which nobody
  has checked. The issue lists what to look at and three things the build decided for him.
- **The pill that splits:** whether a touch press should strain (ADR 0016, open); the words of
  `/lab/` and of `/play/` (drafts; the cover's and the game's words stand for now, Jan, 19 Dec);
  #316, a package of effects or the site's scripts; where the pill lives after the premiere; a look
  at the lab's new panel and at the hint in motion (the wobble, the pill following its words, the
  times) on the `rebuild` preview, after which the panel's standard goes into the `motion-lab`
  skill.
- **After the release**: the cover, the pill and the game in iOS Safari, on Android, in Firefox, and
  with VoiceOver or TalkBack (every press splits now; ADR 0018, amended).

## Next step

1. The measuring (batch 12): review and merge #412, #413 and #414 as they come in `ready for review`
   (read the diff against the issue and against `lib/usage.ts`: no free text, no identifier, no
   change of behaviour); after migration 0005 is applied, read the rows of one visit of Jan's on the
   preview through the export. Then #415: a wireframe of the tab on the sample visits.
2. `v2.0.1`, on Jan's signal: `git push origin origin/rebuild:main` (a fast-forward, `rebuild` green
   first), `git tag -a v2.0.1 -m "v2.0.1" origin/main && git push origin v2.0.1`, watch the Deploy
   run, check strm.dev (the cover splits, the game starts, a time is saved on the board), close
   #317.
3. The welcome line and #249, as a `v2.0.x`. Then the tester invitations, from the panel on
   strm.dev.
4. After that: #242, the note of #152, the premiere campaign (#234). On 11 Jan 2027 the cover's flag
   is deleted and `v2.1.0` is tagged (the last section of the runbook).
