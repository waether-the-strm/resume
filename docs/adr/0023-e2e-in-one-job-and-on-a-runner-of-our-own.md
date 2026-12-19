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

1. **One e2e job.** The whole suite in one Playwright run. The performance project depends on the
   other two, so it starts after their browsers are closed: the timed cold load still has the
   machine to itself, as it had in its own job. The HTML report is written directly; no blob
   reports, no merge job. The required check keeps its name, `playwright`.
2. **No e2e after a merge into `rebuild`.** `verify` still runs. The pull request ran e2e on the
   same code. Instead, the full suite runs at 03:17 UTC when `rebuild` moved in the last day, and on
   a push to `main` (a release) and by hand. A red nightly run, or a red `verify` after a merge,
   opens the `ci-broken` issue, as a red push did before.
3. **Where e2e runs is a switch.** The repository variable `E2E_RUNNER`, a JSON array of labels,
   sends the job to a self-hosted runner. Unset, it runs on `ubuntu-latest`. A pull request from a
   fork never goes to the self-hosted runner.
4. **The runner** (`infra/runner`): an ephemeral container per job, from the Playwright image, on
   its own cores, without the Docker socket, without sudo, registered just in time by the host.
   Preview and Deploy stay on GitHub's machines with the Cloudflare secrets.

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
