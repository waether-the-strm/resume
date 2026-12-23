#!/usr/bin/env bash
# Runs one job and exits. The host asked GitHub for a just-in-time configuration (start.sh) and
# passes only that in: the token that can register runners never enters this container.
set -euo pipefail

if [ -z "${JIT_CONFIG:-}" ]; then
  echo "JIT_CONFIG is empty: start this container through start.sh." >&2
  exit 1
fi

config="$JIT_CONFIG"
unset JIT_CONFIG
exec ./run.sh --jitconfig "$config"
