# The self-hosted e2e runner

The e2e job of `ci.yml` can run on a machine of Jan's instead of `ubuntu-latest` (ADR 0023). This
folder is everything that machine needs. Nothing here is used until the repository variable
`E2E_RUNNER` is set; delete the variable and the job is back on GitHub's machines.

What it is:

- an image: the Playwright image for the pinned version (Chromium and its libraries) plus the GitHub
  Actions runner; no Docker inside, no sudo, the job runs as `pwuser`;
- one systemd unit per runner (`strm-runner@1`, `strm-runner@2`); each start asks GitHub for a
  just-in-time runner, runs exactly one job in a new container and removes the container;
- the token that registers runners stays on the host, in `/etc/strm-runner/token`. The container
  gets only the one-job configuration.

Each runner has its own cores (`cpuset`), a memory limit with no swap, 2 GB of shared memory for
Chromium, a limit on processes, no capabilities and its own bridge network.

## The machine

Written for an x86_64 server with 8 dedicated cores and 16 GB, Ubuntu 24.04 (a Netcup RS 2000
G12.5). With 4 cores and 8 GB, run one runner (`runner-1.env` only, `RUNNER_CPUSET=0-2`).

## Setup, once

As root, on a fresh Ubuntu 24.04:

1. **Access.** SSH by key only (`PasswordAuthentication no`, `PermitRootLogin prohibit-password`),
   then Tailscale (`tailscale up --ssh`), then `ufw default deny incoming`, `ufw allow 80,443/tcp`,
   `ufw allow in on tailscale0`, `ufw enable`. The runner needs no inbound port: it only calls out
   to GitHub.
2. **Docker.** Docker Engine from Docker's apt repository, with the compose plugin.
3. **A user for the units.** `useradd --system --create-home --groups docker runner`. Membership of
   `docker` is root on the host, so nothing else runs as this user.
4. **The files.** Copy this folder to `/opt/strm-runner` and build the image:
   `cd /opt/strm-runner && docker compose build`.
5. **The token.** A fine-grained personal access token (or a GitHub App's installation token)
   limited to `waether-the-strm/resume`, with the repository permission **Administration: read and
   write**, the only one it needs to register runners.
   `install -d -o runner -m 700 /etc/strm-runner`, then
   `install -o runner -m 600 /dev/stdin /etc/strm-runner/token`, paste it and press Ctrl-D.
6. **Each runner.** `cp runner.env.example /etc/strm-runner/runner-1.env`, then the same for
   `runner-2.env` with `RUNNER_CPUSET=3-5`.
7. **Start.** `cp strm-runner@.service /etc/systemd/system/`, `systemctl daemon-reload`,
   `systemctl enable --now strm-runner@1 strm-runner@2`. Under Settings, Actions, Runners the
   repository now lists two idle runners with the label `strm-e2e`.
8. **GitHub.** Settings, Actions, General: "Require approval for all external contributors". The
   workflow already keeps pull requests from forks on `ubuntu-latest`; this is the second lock.

## Switching the e2e job over

1. A first run by hand: set the variable, then Actions, CI, "Run workflow" on a branch.
   `gh variable set E2E_RUNNER --body '["self-hosted","strm-e2e"]'`
2. Compare its time and its performance summary with the last runs on `ubuntu-latest` (ADR 0023,
   "The performance budget").
3. Back to GitHub's machines at any time: `gh variable delete E2E_RUNNER`. Jobs already waiting for
   the runner stay queued until it is back (GitHub drops them after 24 hours); re-run them.

## Upkeep

- **Monthly**, or when GitHub warns that the runner is outdated: raise `RUNNER_VERSION` in the
  `Dockerfile`, `docker compose build`, `systemctl restart 'strm-runner@*'`.
- **When `@playwright/test` changes** in `tests/package.json`: the same with `PLAYWRIGHT_VERSION`.
  Until then each job downloads the matching Chromium itself, which works but costs time.
- **Disk.** Containers are removed after each job; old images are not: `docker image prune` after a
  rebuild.
- **Logs.** `journalctl -u strm-runner@1 -f`.

## What it does not do

- It does not run Preview or Deploy. Those keep the Cloudflare secrets and stay on GitHub's
  machines.
- It does not share a cache between jobs. Each job starts from the image; pnpm's store comes from
  the Actions cache as it does on GitHub's machines. A shared volume would be faster and would let
  one job leave files for the next.
