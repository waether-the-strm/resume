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
Chromium, a limit on processes, no capabilities and its own bridge network, which `firewall.sh`
keeps off the host, the tailnet and every private address: a job reaches the internet only.

## The two locks that matter

- **Forks.** For a pull request from a fork, GitHub runs the fork's own copy of the workflow, so a
  fork can name `runs-on: [self-hosted, strm-e2e]` itself; the guard in `ci.yml` only keeps our own
  file from sending forks there. While the repository is public, the real lock is the setting
  "Require approval for all external contributors", and only as long as nobody approves a fork's run
  without reading what it changes in `.github/`. A registered runner on a public repository is
  exposed whatever `E2E_RUNNER` says, so: measure, make the repository private, then leave the
  runner on.
- **The token on the host.** Registering a runner on a repository of a user account takes
  **Administration: read and write**, and nothing narrower: in GitHub's words the repository's
  creation, deletion, settings and collaborators, its visibility and its rules too. A stolen host is
  a stolen repository setting, not only a stolen runner. Give the token an expiry (90 days), keep it
  readable by `runner` only, and revoke it the moment the server is in doubt.

## The machine

Written for an x86_64 server with 8 dedicated cores and 16 GB, Ubuntu 24.04 (a Netcup RS 2000
G12.5). With 4 cores and 8 GB, run one runner (`runner-1.env` only, `RUNNER_CPUSET=0-2`).

## Setup, once

As root, on a fresh Ubuntu 24.04:

1. **GitHub first**, before any runner exists: Settings, Actions, General, "Require approval for all
   external contributors".
2. **Access.** SSH by key only (`PasswordAuthentication no`, `PermitRootLogin prohibit-password`),
   then Tailscale (`tailscale up --ssh`), then `ufw default deny incoming`, `ufw allow 80,443/tcp`,
   `ufw allow in on tailscale0`, `ufw enable`. The runner needs no inbound port: it only calls out
   to GitHub.
3. **Docker.** Docker Engine from Docker's apt repository, with the compose plugin.
4. **A user for the units.** `useradd --system --create-home --groups docker runner`. Membership of
   `docker` is root on the host, so nothing else runs as this user.
5. **The files.** Copy this folder to `/opt/strm-runner` and build the image:
   `cd /opt/strm-runner && docker compose build`.
6. **The token.** A fine-grained personal access token limited to `waether-the-strm/resume`, with
   the repository permission **Administration: read and write**, the only one it needs to register
   runners (see "The two locks"), with an expiry. `install -d -o runner -m 700 /etc/strm-runner`,
   then `install -o runner -m 600 /dev/stdin /etc/strm-runner/token`, paste it and press Ctrl-D.
7. **The firewall.** `cp strm-runner-firewall.service /etc/systemd/system/`,
   `systemctl daemon-reload`, `systemctl enable --now strm-runner-firewall`. Check it with a
   throwaway container on a bridge named like a runner's:
   `docker network create -o com.docker.network.bridge.name=strm-run9 probe`, then
   `docker run --rm --network probe curlimages/curl -m 3 http://<the server's address>:22` must time
   out and `.../curl -sI https://github.com` must answer; `docker network rm probe`.
8. **Each runner.** `cp runner.env.example /etc/strm-runner/runner-1.env`, then the same for
   `runner-2.env` with `RUNNER_CPUSET=3-5`.
9. **Start.** `cp strm-runner@.service /etc/systemd/system/`, `systemctl daemon-reload`,
   `systemctl enable --now strm-runner@1 strm-runner@2`. Under Settings, Actions, Runners the
   repository now lists two idle runners with the label `strm-e2e`.

## Switching the e2e job over

1. A first run by hand: set the variable, then Actions, CI, "Run workflow" on a branch.
   `gh variable set E2E_RUNNER --body '["self-hosted","strm-e2e"]'`
2. Compare its time and its performance summary with the last runs on `ubuntu-latest` (ADR 0023,
   "The performance budget").
3. Make the repository private (#420), then leave the variable on.
4. Back to GitHub's machines at any time: `gh variable delete E2E_RUNNER`. Jobs already waiting for
   the runner stay queued until it is back (GitHub drops them after 24 hours); re-run them.

## Upkeep

- **Monthly**, or when GitHub warns that the runner is outdated: raise `RUNNER_VERSION` and
  `RUNNER_SHA256` (from the release page) in the `Dockerfile`, `docker compose build`,
  `systemctl restart 'strm-runner@*'`.
- **The token**, before it expires: a new one into `/etc/strm-runner/token`.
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
