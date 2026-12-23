---
name: session
description:
  How a working session on strm.dev starts and ends, so the repository keeps documenting and
  planning itself. Use at the start of every session (read NOW, pick the goal) and before ending one
  (update NOW, write the log, park what is unfinished).
---

# Session

The repository is its own memory. What is not written down in `docs/NOW.md`, the log or an issue is
lost when the session ends. Everything here is public: no private notes, no employer material.

## Start

1. `git switch rebuild && git pull`, then `nvm use` (Node 24; Astro does not support odd majors).
2. Read `docs/NOW.md`. Read the latest file in `docs/log/` if NOW leaves a question open.
3. Read the board and check it against NOW: `scripts/board.sh list days:14` (what is current), or
   `scripts/board.sh list` (every open item). Then `scripts/board.sh show <n>...` for the issues the
   work needs ("The board" below).
4. Brief Jan before the first change, and again whenever a new batch of work starts within the
   session: what it is about, why now, what to expect once it is merged, how it fits the
   architecture. Three to five sentences, as `AGENTS.md` ("The briefing") describes. If the batch
   does not serve the goal in NOW, say so and ask him.
5. Read `docs/estimates.md` before giving Jan a time, or a plan with times.

## During

- One branch and one small pull request per unit of work, into `rebuild`. Link the issue
  (`Closes #n` or `Refs #n`). Add evidence: a render, a measurement, a test.
- Every pull request gets a preview at `https://pr-<number>-strm-dev.mirecki-janek.workers.dev`.
  `rebuild` itself is at `https://rebuild-strm-dev.mirecki-janek.workers.dev`.
- Merge only when CI and Preview are green. Check that a green job did what it claims: read the log
  of anything that deploys or measures.
- A decision that is not obvious goes to Jan, one question at a time, with a recommendation; a
  visual one on a render. His answer becomes `docs/adr/NNNN-title.md`, including the options
  rejected and why.
- A time given to Jan (in a briefing, a plan, a timebox) is written into the table in
  `docs/estimates.md` when it is given, in minutes, with who gave it.
- A release only on Jan's word, as one run (ADR 0023, #487): start the Release workflow
  (`release.yml`) on `rebuild` with the version. Try `dry_run` first: checks and CI, nothing
  written, no approval. A real run tests the commit, then waits for Jan to approve in GitHub
  (environment `production`; approve in the browser, the iOS app only offers Cancel), then moves
  `main`, tags, deploys, makes the GitHub Release and checks strm.dev/version.txt. Never tag from
  `rebuild`. Fallback by hand: push `main`, wait for its CI, push the tag.
- **Stacked pull requests:** retarget the upper one to `rebuild` _before_ merging the one under it
  with `--delete-branch`. Deleting a base closes the pull requests on it, and one whose branch has
  been rebased since cannot be reopened (#309, 16 Dec).
- Read the whole output of `pnpm check`: it runs four packages, and a filter for one line hides the
  others' errors.

## End

1. **Park what is unfinished.** Open an issue only for something that will not be finished in this
   session. Each one records: done when, where it stopped, the first step on return. Give it a
   milestone and a label, add it to the board with a horizon.
2. **Close what is finished**, with a sentence of evidence in the closing comment. `rebuild` is the
   default branch, so `Closes #n` in a pull request closes the issue on merge and links the two.
3. **`docs/NOW.md`**: rewrite, do not append. The goal of the phase, the state, what is in progress,
   the next step. **About 100 lines, at most 150** (Jan, 21 Dec 2026; `wc -l docs/NOW.md`): it is
   read first by every session, and several sessions edit it. A line added is a line removed. One
   line per thing, with its issue or ADR; how it was built, what was checked and what went wrong go
   in the log. Something that is done and released leaves "In progress". It grew to 384 lines in a
   month by being used as a second log (cut on 20 Dec 2026).
4. **`docs/log/YYYY-MM-DD.md`**: add to today's file or create it. Sections: Planned, What happened,
   Decided (who decided, link to the ADR), Open, Next. Write for a reader who was not there. Include
   what went wrong and what it taught; that is the useful part.
5. `pnpm format`, commit, push. Confirm CI is green on `rebuild`.
6. **`docs/estimates.md`**: fill the actuals of the rows this session opened, from the pull
   requests' and runs' timestamps, and rewrite "What the numbers say so far" if the rows change it.
7. Name the next step to Jan in one sentence, with a rough size in minutes.

## Delegated work

Jan's standing preference (21 Nov 2026): the lead session keeps what needs judgement and gives the
rest away. It worked on the first two batches, so it is the default.

| Kind of work                                                                                                        | Goes to                                     |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Architecture, choreography, anything Jan judges in motion, the adapter between modules                              | the lead session                            |
| A well-specified, independent task with a test or a measurement as evidence                                         | Cursor (or Copilot), as a `delegable` issue |
| A simple, mechanical step inside the lead session's own task: a search, a sweep, a rename, a first draft of a table | a cheaper subagent of the lead session      |
| A decision, copy, a check by eye, ear or hand                                                                       | Jan, as an issue in his queue               |

Before starting a task, ask which row it is. If the lead session is about to do something from the
second or third row itself, that is the mistake to catch.

The lead session coordinates; cheaper agents (Copilot, Cursor, a smaller model) take the issues
labelled `delegable`. Their contract is `AGENTS.md`.

- **Before delegating an issue:** its blockers are closed, and it says Do, Do not, Done when and
  Evidence. An issue that needs a judgement call is `lead`, not `delegable`.
- **Reviewing a delegated pull request:** read the diff against the issue, not against the
  description. Check each point of "What review checks" in `AGENTS.md`. Open the preview. Read the
  CI log of anything that measures or deploys. Run the new tests locally when they are the evidence.
- **Out of scope or a touched forbidden file:** ask for the change on the pull request; do not fix
  it silently, the next delegated task would repeat it. A recurring mistake means `AGENTS.md` or the
  issue template is unclear: fix that.
- **Merging:** squash into `rebuild` when CI and Preview are green and the review holds. The issue
  closes itself through `Closes #n`; check that it did. Unblock what it blocked: move the next
  issues to "now".
- A pull request from a bot may need its workflows approved before CI runs.
- **Hand-over is on GitHub** (`AGENTS.md`, "Handing work over"), the same for an agent in a local
  worktree and one in a remote environment. On starting a session, and while working, look for pull
  requests labelled `ready for review` and issues labelled `blocked`:
  `gh pr list --label "ready for review"`. Run it as a background loop to be told of new ones.
- **A batch** is issue #96, pinned. Replace its text with each batch
  (`gh issue edit 96 --body-file <file>`): the issues, their branches, and what is new on `rebuild`
  since the last batch. A note about one task goes on that issue as a comment, not in the batch.
  Before replacing it, check that every issue of the old batch is merged or carried over.
- **A review is a comment on the pull request.** Then merge, or
  `gh pr edit <n> --remove-label "ready for review" --add-label "changes requested"`.
- The reading of a delegated pull request can go to a subagent on a cheaper model, briefed with the
  issue, `AGENTS.md` and what changed on `rebuild` since the branch was cut. The decision to merge
  stays with the lead session.
- **Several agents at once on one machine** (23 Dec 2026): each brief gives the agent its own
  worktree cut from `origin/rebuild`, its own `E2E_PORT` (Playwright serves on 4333 and reuses a
  server it finds there, so two worktrees on one port test each other's build), and its own scratch
  folder (two wrote a pull request's description to the same file name, and one pull request showed
  the other's text). One Playwright command at a time in a `tests/` folder: a second wipes the
  first's `test-results`. Times measured while five suites run are not times; say so in the report.
- **A review that measures finds what a reading does not:** ask the reviewer to run the new test on
  its own machine and to compare the built output with the base's, not only to read the diff. A test
  that passes only on CI's machine is found this way (#342).
- **Start a release before merging what should not be in it.** A Release run works on the commit it
  was started from; later merges wait for the next one.

## Several agents on one integration branch

For a feature too large for one pull request that Jan wants to see whole before it reaches `rebuild`
(the private dashboard, #496, 21 Dec: eight pull requests in 40 minutes).

- **The branch.** One unprotected integration branch with a draft pull request into `rebuild`. The
  agents' pull requests go into the branch; CI and the preview run on the draft after each merge, so
  a merge into the branch takes seconds and the whole suite still runs on every state. Jan looks at
  one preview. The draft goes into `rebuild` on his word.
- **Render and measure before planning.** A cheap subagent draws every affected view at 1280 and 390
  and measures its edges. The plan is written from those numbers.
- **The contract first, as the lead's own pull request**, merged before any agent starts: the shared
  interface (an option on a function, a custom property, a file split) and nothing else. Then each
  agent owns whole files, named in a table on the issue. Two agents never edit one file; what an
  agent needs from another's file it reports, and the lead does it in a last tidy pull request.
- **The brief** names the contract, the agent's files, the files it must not touch, the evidence,
  and: cut your own worktree from the integration branch; when the base moves, rebase, never
  `git reset` onto it (a soft reset onto a moved base puts the reverse of what merged in between
  into the commit).
- **Reviewing.** Check the merge base and the list of changed files against the agent's table before
  reading the diff. Merge in the order that keeps the suite green, and expect one named interim
  failure when one agent renames what another's spec reads.
- **`gh pr merge --delete-branch` removes the local worktree of the branch it deletes**, with its
  installed modules. Merge without the flag when the worktree is to be used again.
- **Before the release**, build once for production and read the output
  (`STRM_STAGE=production pnpm build`): the specs run on a build without production's paths (the
  `private-dashboard` skill, "The two renderers").
- **What the lead decided without Jan** is listed for him in one place (the draft's description and
  the issue), each as one look with the possible answers, and becomes an ADR only on his word.

## Jan's queue

Jan's own work is short and specific: a decision, a brief for the agents, a piece of copy, a check
of what was built. The board has to show him, at a glance, what is his, in what order, and for how
long.

- Everything that needs him is an issue with **Who = Jan**, assigned to him, with:
  - **Jan**: the kind of work. `Decide` (unblocks others), `Brief` (he describes what he wants so
    tasks can be written), `Write` (copy only he can write), `Verify` (he checks what was built: in
    motion, on a device, by ear).
  - **Timebox**: minutes. An honest upper bound, so he can stop. Above 90, split the issue.
  - **Target**: the day it is due. Order follows from it: what blocks the most comes first.
- **When built work needs his eyes, open a `Verify` issue**; do not bury the request in a pull
  request or a chat message. Say exactly what to open (the preview URL), what to look at, and what
  the possible answers are. One screen, one question.
- **A decision issue states the options and a recommendation**, so deciding is choosing, not
  researching.
- When he answers, the lead session does the rest: writes the ADR, splits tasks, closes the issue.
- Keep his queue for any one day under about two hours. If it is more, say so and move something.

## The board

Project 3 of `waether-the-strm`, private for now. It holds the whole plan: every issue has a
milestone, a Status, a Horizon (now / next / later), a Who (Delegate / Lead / Jan), and Start and
Target dates; Jan's issues also a kind (field `Jan`: Decide / Brief / Write / Verify) and a Timebox.

A cloud session's GitHub token reaches only this repository's routes; a user's project is refused
over REST and GraphQL alike. `scripts/board.sh` goes around it: `list` and `set` start the Board
workflow (`board.yml`, about 20 s) on `rebuild`, whose environment `board` holds Jan's token
(`PROJECTS_TOKEN`), and print its result. **What a run prints is public** (the repository is): this
repository's issues with their fields; drafts and other repositories' items are only counted. One
`list` at the start of a session, not one per question: once the repository is private (#420) each
run is a billed minute. Read narrow first, then only what you need:

```
scripts/board.sh list days:14              # milestones; items overdue or current in 14 days
scripts/board.sh list horizon:now who:Jan  # any field by name; milestone:4; closed; jan:-
scripts/board.sh show 441 453              # those issues in full, with their board row
scripts/board.sh show 441 --comments       # and their comments
scripts/board.sh set 441 Horizon=now Target=2027-01-08 Timebox=20   # adds it if missing
scripts/board.sh fields                    # the fields and their options
```

`list` has no bodies; `show` reads them over REST, without a run. A local `gh` with the `project`
scope can use `gh project` instead.

"Now" holds the goal of the week and stays short. Moving something to "later" is a decision, not a
failure; say it in the log.

## Labels

`decision` a question for Jan · `parked` stopped on purpose · `site`, `strm-ui`, `narrative` the
package · `process` CI, docs, the agent layer.
