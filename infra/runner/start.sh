#!/usr/bin/env bash
# Starts one ephemeral runner, instance $1, and returns when its job is done.
# systemd (strm-runner@.service) calls it again for the next job.
#
# Reads, on the host only:
#   /etc/strm-runner/token        a fine-grained token for this repository, with
#                                 "Administration: read and write" (to register runners)
#   /etc/strm-runner/runner-N.env cores and memory for instance N
set -euo pipefail

instance="${1:?usage: start.sh <instance>}"
repo="${STRM_RUNNER_REPO:-waether-the-strm/resume}"
labels='["self-hosted","linux","x64","strm-e2e"]'
here="$(cd "$(dirname "$0")" && pwd)"

set -a
# shellcheck source=/dev/null
. "/etc/strm-runner/runner-${instance}.env"
set +a

token="$(cat /etc/strm-runner/token)"
name="strm-$(hostname -s)-${instance}-$(date +%s)"

JIT_CONFIG="$(
  curl -fsS -X POST \
    -H "Authorization: Bearer ${token}" \
    -H "Accept: application/vnd.github+json" \
    -H "X-GitHub-Api-Version: 2022-11-28" \
    "https://api.github.com/repos/${repo}/actions/runners/generate-jitconfig" \
    -d "$(jq -n --arg name "$name" --argjson labels "$labels" \
      '{name: $name, runner_group_id: 1, labels: $labels, work_folder: "_work"}')" |
    jq -r .encoded_jit_config
)"
unset token
export JIT_CONFIG
export RUNNER_INSTANCE="$instance"

exec docker compose -f "${here}/docker-compose.yml" -p "strm-runner-${instance}" \
  run --rm -T --name "strm-runner-${instance}" runner
