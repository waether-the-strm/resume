# NOW

Updated 20 Dec 2026.

## Goal

**The premiere, `v2.1.0`, on Monday 11 January 2027** (Jan, 16 Dec, #234; `lib/premiere.ts`). That
day the cover's flag is deleted, the full page is public on strm.dev, `v2.1.0` is tagged from `main`
after a green CI, and the campaign with the CV mailing starts. Everything that blocks it is due by
Fri 8 Jan; anything else waits until after it.

**Blocks the premiere** (the board's `horizon:now` and `horizon:next` with a Target up to 11 Jan):

- Jan's decisions: #234 the campaign (platforms, posts), #157 the role line, #441 production's data
  apart, #249 three of the five copy variants and the welcome line.
- Jan's checks: #46 the device check (iOS Safari, a wheel, sound, 360×640), #345 VoiceOver, #453 the
  name on the board (two sentences and the built card), #324 the merge and the vertical split (with
  #314, #315), #366 the feedback panel, then #260 the test data wiped.
- The lead and agents: #440 a faster CI (Jan: top priority), #47 the runbook to its last section,
  #242 a flick and the title card (pull request #342), #151 the still page says what it is, #152
  step 2 (what is measured, and the switch), #415 the reading.
- Open for Jan to place before or after the premiere: Polish (#12, #227, #233; production is English
  only), #184 the CV variants.

**Since 17 Dec strm.dev serves the cover** (milestone 2, the quiet launch; the runbook on #47, steps
1 to 9). `v2.0.x` releases run until the premiere: `v2.0.1` (19 Dec: the pill that splits, its game,
the site measuring its own use), `v2.0.2` (19 Dec: a finger strains the pill, the new share image)
and `v2.0.3` (19 Dec: the cracked-stone favicon, #437; the share image's address carries its
version, #439). `v2.0.4` waits for Jan's word.

Milestone 3 (First impression and testing, due 31 Dec) holds what is left of the testing window; the
guide, the new start of the page and the testing layer it was opened for are done. Milestone 1 was
closed on 22 Nov.

## The roadmap

| #     | Milestone                    | What                                                                  | Due                       |
| ----- | ---------------------------- | --------------------------------------------------------------------- | ------------------------- |
| 1     | Prototype recreated          | done: the narrative works; a template for project pages               | 22 Nov, done              |
| 2     | Quiet launch v2.0.0          | strm.dev serves the cover; left: the device check (#46), the runbook  | live since 17 Dec         |
| 3     | First impression and testing | testers, the data apart, the reading of the usage, the feedback panel | 31 Dec                    |
| 4     | Premiere v2.1.0              | the campaign with the CV mailing; the role, CV variants, PL           | **Mon 11 Jan 2027**, goal |
| 5     | Warmth                       | interactions; case studies (#42); the share cards rotate (#434)       | 12 Feb                    |
| 6     | AI and tokens                | the browser's built-in AI restyles the page through design tokens     | 5 Mar                     |
| 7     | Later                        | Norwegian, experiments, the insight loop                              | 31 Mar                    |
| Infra | Own runner, private repo     | GitHub Pro, the server, e2e on it, the repository private, `/_/`      | after the premiere        |

**Infra** (agreed with Jan on 19 Dec; not a release): CI trimmed (#421, done) and e2e on a server of
our own (#420) once Jan buys GitHub Pro (#422) and the Netcup server (#423); then the repository
goes private (#420, step 6). The private panel `/_/` behind Cloudflare Access (#409, pull request
#410; Jan sets Access up, #424). Later: the shareable packages in public repositories (#425), the
server hosts more (#426), the Preview workflow's timeout and non-blocking check (#215, #216). Before
the premiere only #440 counts: CI made faster on GitHub's runners.

Selected Work stays hidden in production. Testers and `v2.0.x` fixes run between the quiet launch
and the premiere.

Two things came in ahead of the plan, by Jan's choice as the launch got close (16 and 17 Dec). The
cover (ADR 0015, #291) is what the quiet launch now ships: strm.dev shows it until the premiere, and
testers get the full page at `/t/`. The pill that splits (ADR 0016, #305) and its game (#317) belong
to milestone 5 and were pulled forward: they are built, their flag is gone since 19 Dec, and they
are in production since `v2.0.1`. Neither moves a date.

The board: [strm.dev v2](https://github.com/users/waether-the-strm/projects/3). Every open issue is
on it (except #96, the agents' batch) with a milestone, a Status, a Horizon, a Who (Delegate / Lead
/ Jan) and Start and Target dates; checked and filled in on 20 Dec. Jan's own queue is the board
filter `who:Jan`, each with a kind (Decide, Brief, Write, Verify) and a timebox where it is known.
The board has no priority field: the Horizon and the Target say what comes first. A session that
opens or closes an issue sets its fields there in the same step.

## State

- `rebuild` is v2 and the default branch, and it is protected: it changes only through a pull
  request with green checks. **`main` is the released line**: it was moved to `rebuild` at the
  cutover and carries the tag `v2.0.3` (19 Dec, `325a80d`), which is what strm.dev serves. A release
  is, only on Jan's word (ADR 0023; the runbook on #47): (1) `git push origin origin/rebuild:main`;
  (2) wait for CI on `main` to be green: it runs the full suite unless these very files have passed
  it already, and then it says so in its summary; (3) only then `git tag -a vX.Y.Z` on `origin/main`
  and push it, because the tag deploys at once; then watch the Deploy run.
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
- CI (ADR 0023 and its amendment of 19 Dec): format, types, unit tests, build, 888 Playwright tests
  and a performance budget. e2e runs on pull requests, nightly on `rebuild` when it moved, and on a
  push to `main`; a merge into `rebuild` runs only `verify`. **About 4 minutes** since 20 Dec, in 6
  jobs (the variable `E2E_SHARDS`; unset it is one job of about 16 minutes, the setting for a runner
  of our own). A failed test is retried once and named in the job summary. A push to `main` skips
  e2e when the same files have passed it (a run leaves an artifact named after the tree it tested).
  Run Playwright locally with a port of your own (`E2E_PORT`).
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
  the pill that splits, and 0022, the site measures its own use, accepted by Jan on 19 Dec (0022
  amended on 20 Dec: a name is never joined to a visit); 0023, e2e in one job and on a runner of our
  own, and 0024, a board for narrow screens and one for wide, accepted on 19 Dec.

## How the work is split

The lead session keeps judgement; the rest is given away (the `session` skill, "Delegated work").
Everything is handed over on GitHub: the current batch is issue #96, a finished pull request gets
the label `ready for review`, the review is a comment on it (`AGENTS.md`, "Handing work over").
`rebuild` is protected: it changes only through a pull request with green checks.

- **Cursor**: batch 12 on #96 (the measuring) is done; carried over is #242 (pull request #342). The
  next batch is picked from the board's `who:Delegate` with a Target before the premiere.
- **Claude agents** (project threads and subagents) build what the lead hands them; their pull
  requests open today are #455 (#453), #456 (the game on a resized window), #410 (#409) and #427.
- **The lead session** reviews on the render and merges.
- **Jan's queue** is the board filter `who:Jan`.

**On starting a session:** `gh pr list --label "ready for review"` before anything else, and start a
watcher for new ones. Brief Jan before each batch.

## In progress

- **Two boards, narrow and wide** (ADR 0024, for `v2.0.4`): built, in review. Before the tag, Jan
  applies migration 0006 to the remote database
  (`pnpm --filter @strm/site exec wrangler d1 migrations apply strm-telemetry --remote`); it only
  adds columns and puts the times saved so far on the narrow board.
- **The share image** (#156, closed 19 Dec): "The break" (strm.dev in gems, the dot shattered into
  the ball, "something is cracking") replaces the screenshot as `en.png`, and without the caption as
  `pl.png`, until Jan writes a Polish line. Live with `v2.0.2`; since `v2.0.3` its address carries
  its version (`/share/en.png?v=…`, #439), so a platform fetches the new card for a new address; one
  already cached keeps the old card until it is asked to scrape again (Facebook's Sharing Debugger,
  LinkedIn's Post Inspector). Sources in `tests/share-art/`; "The seed" and "The crack at night"
  wait for the rotation (#434).
- **A faster CI** (#440, Jan's top priority; the plan and the measurements are on the issue). Done:
  the retry (#444), six jobs (#457), no second e2e on tested files (#459), four bot games on the
  page's clock (#449), the flaky sheet test (#447, #341 closed). Left this week: `usage.spec.ts`,
  which needed its retry at three different lines in one evening, and A13's sparks
  (`scenarios-a-e.spec.ts:440`); the fixed waits in `split-pill` and `guide-grows`; then Jan's one
  decision, on numbers, whether pull requests may run less than the whole suite (the lead's reading
  at 4 minutes: no).
- **CI for a private repository** (ADR 0023, #420): the runner is prepared (#421); it waits for
  GitHub Pro (#422) and the server (#423). Six jobs use about 17 machine minutes a run, so a private
  repository goes back to one job on the runner.
- **#291, the soft start, is built and checked.** Jan saw the cover (#299, closed) and ran an
  invitation end to end on the preview (#300, closed). His one change to the cover, the blob, is in
  (#302).
- **The cutover is done as far as step 9** (#47): `v2.0.0` is live. The runbook's later steps
  (testers, after) are on #47, each started by Jan's message naming the step.
- **`v2.0.2` is live** (19 Dec, on Jan's word, in the order of ADR 0023: `main` moved to `4dcecaf`,
  CI on `main` green, then the tag). It carries #433 (a finger strains the pill, "hold me!" on a
  phone) and #435 (the share image). The first run on `main` failed on the flaky test of #341 (1 of
  870, the testing layer's sheet), the second passed; the tag waited for it. Checked on strm.dev
  with a trusted touch in Chromium's phone emulation: held, the pill strains; let go on it, it
  splits; a tap splits; the hint reaches "hold me!"; `/share/en.png` is the committed file. Not
  checked: a real phone.
- **`v2.0.1` is live** (19 Dec, on Jan's word; `main` and `rebuild` were the same commit at the
  tag). Checked on strm.dev by a scripted visit: the pill splits, the game starts, a ball is lost,
  Escape gives the cover back, 14 rows arrive with the stage `production`, the board answers with no
  entries. Not checked: a time saved on the production board. The tag was pushed before CI on `main`
  had finished, against the order above; the suite then passed on the released commit (the log of 19
  Dec). What went out: the pill that splits, its strain, its hint, the game, its shared board and
  its menu, on every stage. The flag `splitsPill` and `removedWhenPillIsWhole` are deleted (#392, 19
  Dec); `/play/` ships, unindexed, as the place the filled pill's link goes with no JavaScript and
  under reduced motion. A production build was driven by hand before the hint went in: the cover
  splits, strains, starts the game and gives the cover back; before any press it loaded 31.8 KB gzip
  of scripts and styles (19.7 KB before), the game and the board only after the press; the hint adds
  about 2.4 KB gzip to that. CI builds production only in `seo.spec.ts`, which reads markup. Not
  checked before the release, by Jan's choice: iOS Safari, Android, Firefox, a pen, the real
  Worker's board on strm.dev.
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
  letting go elsewhere eases it back. **A finger strains it too** (#433, Jan's decision of 19 Dec
  after `v2.0.1`: the system's menu on the link is blocked for a touch, and the hint says "hold me!"
  on a phone as well; live since `v2.0.2`, not yet tried on a real phone). Jan accepted its look and
  its creak as set (19 Dec, #385 closed). **The lab's panel** (#387, built in #390 on 19 Dec) is
  tidy enough to show to people: three motions, `Split | Strain | Hint`, each with its own line and
  settings; folded, the first two are 782 px and 563 px (from 4189); a show mode without the panel
  (`?show`); a switch for each animation in the stage (`?off=split,strain,hint`). **The hint** (ADR
  0016, "The hint"; built twice on 19 Dec, #397 then #401 after Jan sent the first back, then
  changed twice more by his word: #404, #406): while the pill is whole it plays a round by itself,
  **whatever the visitor is doing** (#406: no waiting for idleness; only a press on the pill ends a
  round): two twitches, then "pssst…", then "pssst… hold me!" in place of its words, then its words
  back, round and round; the first twitch 3.6 s after the page is rendered, "pssst…" at about 7.6 s
  (#404: the waits 40% shorter). **The pill is rubber** (`rubber.ts`): a twitch is a wobble both
  ways (about +12.5, -6.8, +3.2 px), and the pill shrinks and grows to the length of its words with
  a spring, drawn by the gum while the layout stays as it is. The spring's numbers are constants,
  not settings, by Jan's word. It lives beside the state (`data-hint`), a press at any moment is a
  press at rest, the link keeps its name, and with no fine pointer that hovers it stops at "pssst…".
  The twitch creaks only after the visitor's first press. Jan has seen it on the previews and
  steered it from there.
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
  parked in #389. #317 is closed (19 Dec); boards for narrow and wide screens followed as #445. **A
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
  no banner. **The collecting is on `rebuild`, all of it** (19 Dec): the contract
  `apps/site/src/lib/usage.ts`, the tracker `scripts/usage.ts`, `POST /api/usage`, table
  `usage_events` (#411; migration 0005 applied by Jan on 19 Dec); the pill, the blob and the cover's
  dead clicks report (#428, by an Opus subagent); the game reports (#419, by an Opus subagent); an
  export behind the panel's password, sample visits and "Jan's browser is not counted" (#418, by
  Cursor, reviewed by the other lead session). The pill and the game know only a `report` function
  they are handed. **Checked end to end on the `rebuild` preview:** a scripted visit (a dead click,
  the hint, a press, the pair, the game, a ball lost, the keys, Escape) wrote its 15 rows to the
  real database with the stage `preview`. The cover's scripts before any press grew by about 3 KB
  gzip in all (the tracker 2.1, the pill's and the cover's reports 1.1). Known: the pair under a
  started game still merges by itself and says so (`pill_merge` after `pill_choice`), so "merged
  with no choice" is a merge with no choice since the split; the export's sample visits predate
  `broken`, `pen` and `failed`. **Jan's own visit (19 Dec, #416, closed):** a laptop in Safari and
  an iPhone in Chrome, 26 rows; he read them and they agree with what he did (the stones were drawn
  on the phone's GPU, at 30 to 50 frames a second). The rows showed three faults of the measuring,
  fixed in #430: a tap read as a mouse where the pointer came from a `click` (WebKit), a false
  `webgl-lost` on leaving a game that drew the stones, `pill_strain.heldMs` not being the whole
  hold. Not checked: the tap's fix in a real WebKit (it was imitated in Chromium; the next visit
  from an iPhone shows it), Firefox, a pen, a row with the stage `production`. The reading is #415
  (lead, a wireframe first; Jan, 19 Dec: it comes after `v2.0.1`; its place is a page of the private
  part, #409, so its build waits for #410).
- **Open pull requests** (20 Dec): #342 (Cursor, #242: a flick settles on a title card it has not
  seen; `ready for review` since 17 Dec, not reviewed; it changes the tour's settle, which the
  public sees from the premiere, so it needs the lead's review and Jan's thumb on a phone before 8
  Jan); #447 (#341, the flaky sheet test, `ready for review`); #455 (#453, `ready for review`); #456
  (the game pauses on a resized window); #410 (#409, `changes requested`; its ADR must be renumbered
  to 0025, since 0024 is the boards' ADR of #445); #427 (the infra plan in NOW, conflicting, its
  content is in the roadmap above).

## Waiting for Jan

- **#464, ten questions before the premiere** (20 Dec, 20 min, due 22 Dec): all of the list below in
  one issue, each with a recommendation. **For the premiere** (board review, 20 Dec; each has a
  Target on the board): #234 the platforms and the posts; #157 the role line and where it is
  written; whether Polish (#12, #227, #233) and the CV variants (#184) are part of `v2.1.0` or come
  after it; #152 step 2 (what is measured, one line in the blob's menu and the switch) as the lead's
  draft for his words; where the pill lives once the cover is gone.
- **#441, production's data apart from the other stages'** (Jan, 19 Dec: before any new feature of
  the panel). His choice between a database of their own for the previews (recommended), a `stage`
  column on the three tables that lack one, or both; the answer becomes an ADR.
- **`v2.0.4`, when he says** (Jan, 20 Dec: it goes out with a few more changes he is waiting for; he
  gives the word). On `rebuild` and green so far: the pair stays 3.5 s on a phone before it merges
  by itself (#446), and the measuring's corrections with the country code (#450). Checked on the
  `rebuild` preview: the Worker writes the country itself and drops one the page sends. Not checked:
  a real iPhone, a real in-app browser.
- **The name on the board** (#453, in progress; ADR 0022, amended 20 Dec): he picked the line and
  "show only my first letter". Owed by him before the release: the two sentences, which are the
  lead's drafts ("Your name and time will be visible to everyone here." and "Show only my first
  letter"), and a look at the built card.
- **The pair stays pressable while the game loads** (found in #450): a second press there is
  swallowed with no sign the first was taken. A friction candidate; his call whether the pair shows
  it was pressed.
- **#415, the reading**: blocked by #441. The direction the lead proposed (a funnel in plain counts
  split by phone and desktop, then the visits as timelines, then a short list of friction) is now
  drawn on real rows in that local report; his reaction to it is the answer.
- Before the first invitation (step 12): the welcome line "Both English and Polish versions are
  live", which is wrong for an English-only production, and #249, three of the five copy variants.
- #46: iOS Safari, a real wheel, the sound by ear, 360×640. Desktop Firefox, Chrome and Safari are
  done.
- **#324, the merge and the vertical split**, by ear and on a phone (25 min): his JSON from the lab,
  and three default decisions of the column (the middle or the top, now a toggle in the lab, with
  the balance; the 760 px breakpoint; equal widths).
- **#366, the feedback panel on the preview** (25 min): the visual language is built; his check is
  the look and the feel against the prototype he chose, on a phone and in Safari too, which nobody
  has checked. The issue lists what to look at and three things the build decided for him.
- **The pill on his phone** (2 min, strm.dev): a finger held on the pill strains it and opens no
  system menu or link preview; letting go on it tears it; sliding off eases it back; a tap splits as
  before; the hint adds "hold me!". iOS Safari's block is a CSS property no test here runs.
- **The pill that splits:** the words of `/lab/` and of `/play/` (drafts; the cover's and the game's
  words stand for now, Jan, 19 Dec); #316, a package of effects or the site's scripts; where the
  pill lives after the premiere; a look at the lab's new panel and at the hint in motion (the
  wobble, the pill following its words, the times) on the `rebuild` preview, after which the panel's
  standard goes into the `motion-lab` skill.
- **After the release**: the cover, the pill and the game in iOS Safari, on Android, in Firefox, and
  with VoiceOver or TalkBack (every press splits now; ADR 0018, amended).

## Next step

1. `v2.0.4` on Jan's word (the release steps are under "Branches": move `main`, WAIT for CI on
   `main`, then tag; migration 0006 first). Then #441: the three options to Jan on one screen; his
   answer is the ADR; then one delegable issue builds it, before #260 wipes the test data.
2. #440, what is left: a delegable issue for `usage.spec.ts` and A13's sparks, one for the fixed
   waits; the runner (#420) waits until after the premiere.
3. Reviews: #342 (#242), #455 (#453). Then a Cursor batch on #96 from the board's `who:Delegate`
   with a Target before 11 Jan (#151 first).
4. #415 after #441, starting from Jan's reaction to the local report. **Weekly usage analysis**
   (Jan, 19 Dec: collect to the end of the year, one larger analysis a week): due Sat 26 Dec and Thu
   31 Dec. The thread is a private draft on the project board ("Usage analyses: the weekly thread");
   reports and rows stay local, outside this repository.
5. The welcome line and #249, as a `v2.0.x`. Then the tester invitations, from the panel on
   strm.dev.
6. By Fri 8 Jan: everything on the board with a Target up to then is done or moved after the
   premiere by Jan. **On Mon 11 Jan 2027** the cover's flag is deleted and `v2.1.0` is tagged (the
   last section of the runbook, #47), and the campaign starts (#234).
