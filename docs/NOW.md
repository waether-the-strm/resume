# NOW

Updated 23 Dec 2026. **This file is the state, not the history: about 100 lines, at most 150.**
Rewrite it; a line added is a line removed. One line per thing, with its issue or ADR. How a thing
was built and checked goes in `docs/log/`, a decision in `docs/adr/`.

## Goal

**The premiere, `v2.1.0`, on Monday 11 January 2027** (#234; `lib/premiere.ts`): the cover's flag is
deleted, the full page is public on strm.dev, the tag is cut from `main` after a green CI, and the
campaign with the CV mailing starts. What blocks it is due by Fri 8 Jan; the rest waits until after.

- **Jan decides** (#464: ten questions, each with a recommendation, 20 min, due 22 Dec): #234 the
  campaign, #157 the role line, #441 production's data apart, #249 the copy variants and the welcome
  line, whether Polish (#12, #227, #233) and the CV variants (#184) are part of `v2.1.0`.
- **Jan checks:** #46 devices (iOS Safari, a wheel, sound, 360×640), #345 VoiceOver, #324 the merge
  and the vertical split, #366 the feedback panel; then #260 wipes the test data.
- **The lead and agents:** #47 the runbook to its last section, #242 (pull request #342, which waits
  for Jan's thumb: #577), #151, #152 step 2, #415 the reading.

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

**Infra** is not a release and comes after the premiere: e2e on a server of our own, then the
repository private (#420, after #422 and #423), and `/_/` behind Cloudflare Access (#409, #424).

The board: [strm.dev v2](https://github.com/users/waether-the-strm/projects/3) holds every open
issue (except #96); Jan's queue is `who:Jan`. Opening or closing an issue, set its fields in the
same step. A session reads and sets it with `scripts/board.sh` (#484; runs since 21 Dec).

## State

- **Branches.** `rebuild` is v2, the default branch, protected. `main` is the released line at
  `fe5ebe1`, tagged `v2.0.9`. **A release, only on Jan's word** (ADR 0023; #47): one run of
  `release.yml` with the version, `dry_run` first: tests the commit, waits for Jan's approval in
  GitHub, moves `main`, tags, deploys, makes the Release (#485), checks /version.txt (#487). Approve
  in the browser: the iOS app only offers Cancel. By hand is the fallback.
- **Live on strm.dev:** the cover (ADR 0015) with the pill that splits, strains under a mouse, a pen
  or a finger, and hints (ADR 0016, 0018); the game behind it, with its stones and its shared board
  (ADR 0021); the site measuring its own use, anonymously (ADR 0022); the share image (#156).
- **`v2.0.10` waits for Jan's approval** (Release run 51211056034 of 23 Dec, from `582256c`; nothing
  is live until he approves it in the browser): the design system as six tabbed pages drawn from a
  catalogue (#557, ADR 0031) with code samples (`ui-code`) and the segments' set (ADR 0030); the
  pair waits 12 s (#555); the password gate fits a room with filters (#559); the Usage room's
  filters as segments, with device marks and a small form on a narrow column (#564, #566).
- **On `rebuild` for the release after it** (the first deploy with wrangler 4.177: watch its deploy
  job): Astro 7.5.3, Playwright 1.66, prettier 3.10 (#547); the rail's counts (#568, #508).
- **In `v2.0.9`** (22 Dec, live): the private frame's menu (#496), invitations (#532, ADR 0029), the
  Usage room in tabs (#535), Umami through the Worker (#528), tagged links (#530). Earlier: reduced
  motion's two buttons (#520), the private dashboard behind Cloudflare Access (ADR 0026).
- **The full page**, public from the premiere, at `/t/` for testers with an invitation until then
  (ADR 0013, 0015): the tour (ADR 0009), the blob (ADR 0012), the notation (ADR 0011), `/cv`.
  English only in production. The private part `/_/` and the labs (ADR 0017) are not for the public.
- **CI** (ADR 0023, amended): e2e on pull requests, nightly, and on a push to `main` unless these
  files have passed it; a merge into `rebuild` runs only `verify`. About 4 minutes in 6 jobs.
- **Nobody has checked yet:** the pill, the game and its stones on a real phone, in iOS Safari and
  in Firefox; a pen; the tap's fix in a real WebKit (#430); a time saved on production's board.
- **The work is split** by the `session` skill ("Delegated work"; a batch is #96). More than one
  lead session works here: tell the others before changing a shared file.

## In progress

- **#520, reduced motion:** live in `v2.0.8`. Left, before the premiere: the motion setting in the
  home page's menu, since the cover and its menu go away.
- **#462, two tests the retry named:** both causes are proven and both are the page's: a browser's
  own `pointermove` taken for a person, and the sparks lost when one scroll sample jumps the
  equation's end (#571). What the page should do is with Jan (#572).
- **Parked:** #467, until Jan has used the end card. **Usage analysis:** due 26 and 31 Dec; local.
- **The Usage room** (#415; ADR 0027, 0028): three findings on a sketch of the screen, the path,
  "Copy for AI", filters by period and device; "Every count" in four tabs with a code for good and
  bad. Live in `v2.0.9`; the filters as segments in `v2.0.10`. Left: Jan's look (#542); #539; the
  tabs, the button and the fields wait for strm-ui (#351, #565). **#538:** the cover's description
  is drafted on one page, local, for Jan's look before anything is generated.
- **Traffic** (#516; ADR 0022, amended 22 Dec): page views to Umami through the Worker (#528),
  tagged links and their builder (#530); live in `v2.0.9`. Left: #551; then #538, #517.
- **Open pull requests:** #342 (#242; reviewed, its test fixed; Jan's thumb on an iPhone, #577,
  before 8 Jan); #578 (dependabot for security updates only; Jan's OK and two settings). #409 stays
  open for #424 (Access on `/_/`, Jan; the Worker's secrets are not known from outside) and #486.
- **The public CSS is 40 B under its budget** (#250, #579): its next rule needs #572's point 5.

## Waiting for Jan

- **The Release run of `v2.0.10`:** approve it in a browser. Then **#464**, which holds the
  decisions listed under the goal.
- **#572, five small ones** (12 min): a resting pointer counted as a person, a press beside the pill
  counted as nothing, sound on the cover with no switch, the sparks a fast scroll loses, CSS room.
- **#441:** a database of their own for the previews (recommended), a `stage` column, or both.
- **The end card's words** (#471), which are drafts: "Your name", "Save", "Saved to the board.",
  "Remove", and the two lines of #455.
- **The pair stays pressable while the game loads** (#450): whether it shows it was pressed.
- **Before the first invitation:** the welcome line (wrong for an English-only production), #249.
- **His checks:** #577 the flick on an iPhone; the one page of #538; #540 before the mailing; #542
  and #551 after the release; the dashboard on strm.dev (what to look at: #496); the pill under a
  finger on his phone (2 min); #324 and #366 (25 min each); #46; #345; the lab's panel and the hint
  on the `rebuild` preview.
- **Open choices:** `/lab/`, `/play/`, the share card's alt text and a Polish line for `pl.png`;
  #316 where effects live; where the pill lives once the cover is gone.

## Next step

1. #441: the options to Jan. The first usage rows with a country. #424: Access on `/_/`.
2. What #572 answers: the tracker with ADR 0022 amended, the switch, the sparks; then #462's three
   clean runs. The runner (#420) after the premiere.
3. Merge #342 after #577. A Cursor batch on #96 (#151 first). #551, #542; #508's last point.
4. The welcome line and #249 as a `v2.0.x`; then the tester invitations.
5. **On Mon 11 Jan 2027** the cover's flag is deleted and `v2.1.0` is tagged (the last section of
   #47); by Fri 8 Jan the board's items with a Target up to then are done, or moved by Jan.
