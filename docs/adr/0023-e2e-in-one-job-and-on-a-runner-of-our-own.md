# 0023. e2e in one job, once per change, and ready for a runner of our own

Status: accepted, 19 Dec 2026, by Jan. He agreed to the order: trim CI now, prepare a self-hosted
runner in the repository, buy a server, move e2e to it, and only then make the repository private.
The repository stays public until the runner works. The points under "Decided by the lead session"
are the lead's and are his to overrule.

## Context

With 15 to 20 pull requests a day, CI uses about 950 GitHub Actions minutes a day, nearly all of it
Playwright. A public repository pays nothing for them. A private one on GitHub Pro gets 3,000
minutes a month: three or four days at this pace. A spending limit of zero then stops CI, and
`rebuild` takes changes only through green checks.

Each pull request ran six e2e jobs (three shards, a performance job, a merge job, the gate), each
billed its own setup and rounded up to a minute. Each merge into `rebuild` ran the same suite again
on the same code.

## Decision

1. **One e2e job.** The two functional projects in one Playwright run, then the performance project
   in a second run in the same job, after their browsers are closed: the timed cold load still has
   the machine to itself, as it had in its own job, and is measured even when a functional test
   failed. HTML reports are written directly; no blob reports, no merge job. The required check
   keeps its name, `playwright`.
2. **No e2e after a merge into `rebuild`.** `verify` still runs. The pull request ran e2e on its own
   merge with `rebuild` as it was then. The ruleset does not ask a branch to be up to date, so two
   pull requests merged one after the other were first tested together by the push run this removes;
   turning that on would re-run e2e on every update and give the minutes back. Instead, the full
   suite runs at 03:17 UTC when `rebuild` moved in the last day, and on a push to `main` (a release)
   and by hand. A red nightly run, or a red `verify` after a merge, opens the `ci-broken` issue, as
   a red push did before. What it costs:
   - **a release waits for CI**, because the tag deploys at once. Since 21 Dec the Release workflow
     does the waiting before it moves `main` (see "Amended, 21 Dec 2026: one release run"). By hand,
     the steps stay: (1) `git push origin origin/rebuild:main`, which runs the full suite on `main`;
     (2) wait for CI on `main` to be green; (3) only then `git tag -a vX.Y.Z` on `origin/main` and
     push it. A release is still made whenever Jan wants; the night's run is the net, not the
     moment;
   - two pull requests that break only together are found by the night's run or by the wait before
     the tag;
   - a red night names a day's merges, not one pull request;
   - one flaky test re-runs the whole suite, not one shard.
3. **Where e2e runs is a switch.** The repository variable `E2E_RUNNER`, a JSON array of labels,
   sends the job to a self-hosted runner. Unset, it runs on `ubuntu-latest`. `ci.yml` keeps a pull
   request from a fork off the runner, but a fork's run uses the fork's copy of the workflow, so the
   real lock is the setting "Require approval for all external contributors". The runner is left on
   only once the repository is private.
4. **The runner** (`infra/runner`): an ephemeral container per job, from the Playwright image, on
   its own cores, without the Docker socket, without sudo, registered just in time by the host, on a
   bridge that reaches the internet and not the host, the tailnet or a private address. The host
   keeps a token with the repository's administration rights; there is nothing narrower. Preview and
   Deploy stay on GitHub's machines with the Cloudflare secrets.

## The performance budget

The finished-paint budget is a time: the first measurement (21 Nov, on `ubuntu-latest`) times 1.3,
with Chromium slowing the CPU four times relative to the host. A faster host paints sooner, so a
dedicated EPYC core should pass more easily; a host shared with another job paints later. That is
why each runner has its own cores. Before `E2E_RUNNER` stays on, compare the paint of a few runs on
the runner with the last runs on GitHub; rebaseline `firstMeasurement` only if they differ by more
than the margin, and say so in the log. The byte and layout shift budgets do not depend on the host.

## Options rejected

- **Keep the shards, cut only the push run.** Halves the runs but keeps about six billed minutes of
  setup and rounding per run.
- **A pre-push hook running e2e locally.** Skipped with `--no-verify`, not run by agents in the
  cloud, and the timed budget would measure whichever laptop pushed.
- **A runner on Jan's computer.** Free, but CI stops whenever the laptop sleeps.
- **Coolify to manage the server.** A control panel that itself holds the Docker socket, for one
  runner and a few services; Docker Compose and systemd are enough.
- **A persistent runner with a shared cache.** Faster, but one job can leave files for the next.

## Decided by the lead session

- The nightly time, 03:17 UTC, off the hour.
- The gate's name and the `ci-broken` issue kept as they were, so branch protection needs no change.
- Two runners on the 8-core machine, three cores each, two left for the system and services.
- `E2E_WORKERS` sets Playwright's workers on the runner; unset on GitHub, it keeps Playwright's
  default.

## Amended, 19 Dec 2026: CI is too slow (#440)

The day this was merged, a pull request waited 16 to 18 minutes for e2e, and `v2.0.2` waited 35 for
its tag: the first run on `main` failed on one flaky test of 870 (#341) and the whole suite ran
again. Jan made the speed of CI the top priority. Measured on that run: 888 tests, 2 workers (half
of a GitHub machine's 4 cores), 32.5 minutes of test time. The time is in how little runs side by
side, not in the setup.

**A failed test is run once more, in CI only** (Jan, 19 Dec). The cost named above, "one flaky test
re-runs the whole suite", is paid in the test's own seconds instead. A test that passed only on its
retry is named in the job summary (`tests/flaky-reporter.ts`), so it stays in sight; the timed cold
load is not retried, because a second try measures a warm machine. Rejected: no retries, with every
flaky test fixed on the spot. Right as a rule, but until the fix lands each failure holds a pull
request or a release for a whole run.

**The number of workers is a setting on GitHub's machines too**: a manual run takes it as an input,
and the repository variable `E2E_WORKERS` sets it for every run; unset, Playwright's default stays.

**The suite splits over jobs by a setting; one job stays the default.** The repository variable
`E2E_SHARDS` (or a manual run's input) says over how many jobs the functional suite runs
(`tests/e2e-matrix.mjs`). One is the single job decided above, and it stays the setting for a runner
of our own and for a private repository, where each job's setup is billed. More than one is the
setting while the repository is public and minutes cost nothing: the live-scroll walks get jobs of
their own in proportion to their time (a quarter of the suite in 35 tests, which a split by the
number of tests would leave in one job), every job writes a blob report, a `merge` job joins them
into one HTML report, and the first job times the cold load after its own run. The required check
keeps its name.

Measured on GitHub's 4-core machines, 19 Dec 2026, one run a setting unless said (the slowest job; a
job's setup is about 45 s of it):

| Jobs | Workers | e2e       | Retried or failed                                    |
| ---- | ------- | --------- | ---------------------------------------------------- |
| 1    | 2       | 15 to 18  | 1 retried in 5 runs                                  |
| 1    | 3       | 12.2      | 1 retried                                            |
| 1    | 4       | 10.1      | none                                                 |
| 4    | 2       | 6.5       | none                                                 |
| 6    | 2       | 3.9       | none                                                 |
| 6    | 3       | 3.9       | none                                                 |
| 6    | 4       | 3.2       | 1 retried, 1 failed twice (#341, fixed the same day) |
| 8    | 2       | 4.2 (6.2) | none                                                 |
| 8    | 4       | 3.2 (6.2) | 1 retried                                            |

In minutes. In brackets: from the first job's start to the last one's end, where it differs, because
eight jobs wait for machines. **Set: 6 jobs, Playwright's own 2 workers.** Four workers on four
cores buy 40 seconds and bring retries in the tests that watch motion; eight jobs queue. From 16
minutes to about 4.

**A release does not run e2e a second time on the same files** (Jan, 19 Dec, with the plan for
#440). Point 2 above stands: the tag waits for CI on `main` to be green. What changes is what that
run does. A run that passed the whole suite leaves an artifact named after the tree it tested
(`e2e-passed-<tree>`; for a pull request, the tree of the merge), kept 14 days. On a push to `main`,
and in the nightly run, the `changes` job looks for the artifact of the commit's tree; found, from a
run of this repository and not of a fork, e2e is skipped and the summary links the run that tested
these files; not found, or the lookup fails, the suite runs as before. So when `main` is moved to a
`rebuild` whose last pull request was up to date with it, the wait before the tag is `verify`'s
minute. When the last pull request was behind `rebuild`, the merged tree is one nobody tested, and
the suite runs. `v2.0.2` would have gone out 35 minutes sooner: the tree of `main` was the tree #435
had passed twenty minutes before, and the run on `main` failed on a flaky test and ran again.
Rejected: trusting the pull request's green check by its commit. The check says the pull request's
head passed, not the tree that results from the merge; only the tree is the thing tested.

**A pull request runs the whole suite** (Jan, 20 Dec, on the numbers of the first five pull request
runs in six jobs; they are on #440). The option was the walks (`scenarios-g`) at one screen size on
pull requests instead of three, the other two nightly and on `main`: about 320 s of test time less.
In six jobs the walks have two jobs of their own, and both end about a minute before the slowest
functional job (3.2 to 3.7 minutes against 4.2 to 4.5). Cutting them would shorten no pull request's
wait; it would save machine minutes, which cost nothing while the repository is public, and it would
let a change that breaks a walk at 390 or 1440 wide reach `rebuild` and be found a night later. The
question comes back with the runner (#420): one job runs everything in a row, and there the walks
are a quarter of the time.

**Step 3 can run in Actions** (20 Dec; replaced on 21 Dec by one run, below; after #480; Jan's
decision is the merge of #482). Agents may tag a v2 release on Jan's word, but a cloud session's tag
write is refused (403 on git, 403 at the proxy for the REST call). The Release workflow
(`release.yml`) is started by hand or by a session through `workflow_dispatch`, with the version. It
checks that the version is new and that the CI run on the head of `main` is green, tags that commit
and calls `deploy.yml` with the tag. A tag pushed with `GITHUB_TOKEN` starts no workflow, so the
deploy runs once. Steps 1 and 2 stay as they are. Rejected: a personal access token stored for the
session, which would give it more than this one write.

## Amended, 21 Dec 2026: the GitHub Release, and a dry run (#485)

The tag alone left the Releases page empty. The Release object is made by `deploy.yml`, in a job
`github-release` that runs after `deploy` succeeds, through `.github/scripts/github-release.sh`. It
sits in `deploy.yml`, not in `release.yml`, so a tag pushed by hand gets a Release too. The notes
are generated from the previous version tag by semver; a Release that exists is skipped, so a rerun
is safe. `release.yml` grants `contents: write` to the call, because a called workflow cannot hold
more than its caller gives.

`release.yml` has a `dry_run` input: every check runs, nothing is written, and `deploy` does not
run.

## Amended, 21 Dec 2026: one release run, Jan's approval, and main protected (#487)

Jan decided on 21 Dec, on the lead's recommendations. The three steps (push `main`, wait for its CI,
tag) were three moments, each a place to forget one. A red commit could also reach `main` and wait
there. Now a release is one run of the Release workflow (`release.yml`), started on `rebuild` with
the version, and the order is: test, then move.

1. **Checks.** The branch is `rebuild`, the version has the form `vX.Y.Z`, the tag does not exist,
   and `main` is behind or equal to the commit.
2. **CI on that commit**, called as a workflow (`workflow_call`, `release: true`). If the tree has
   passed e2e already, e2e is skipped, as above.
3. **Approval.** The job `promote` waits for Jan in the environment `production`. He is the only
   required reviewer, and "prevent self-review" is off, so a session may start the run and only Jan
   approves it. This is his word, enforced by GitHub.
4. **Promote.** `promote` pushes `main` to the commit (fast-forward only), tags it and calls
   `deploy.yml`.
5. **Deploy.** `deploy.yml` writes the tag to `/version.txt` in the build, deploys, makes the GitHub
   Release (#485), and a job `live` checks that strm.dev/version.txt says the tag.

`dry_run` runs steps 1 and 2 only and asks for no approval. The hand path stays as the fallback:
push `main`, wait for its CI, push the tag.

**A ruleset on `main`** (active, no bypass): no force push, no deletion. Moving `main` forward and
tagging stay open to `GITHUB_TOKEN`.

Options rejected:

- **Lock `main` fully, so that only the workflow can write to it.** It needs a bypass actor for the
  workflow. On a repository owned by a user, `GITHUB_TOKEN` cannot be one: GitHub answered 422
  "Actor GitHub Actions integration must be part of the ruleset source or owner organization". A
  GitHub App or a deploy key would do, but a push made with an App token starts workflows, so the
  tag would deploy twice, and the key is one more secret to keep.
- **No protection on `main` at all.** The only thing between a mistake and the live line would be
  care.

Open: whether required reviewers keep working on a private repository on GitHub Pro. The documents
say some environment features are limited for private repositories. To check at #420, before the
repository goes private.

Not yet verified: a real run. The first is a dry run, then `v2.0.6`.
