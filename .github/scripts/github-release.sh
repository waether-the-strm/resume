#!/usr/bin/env bash
# Makes the GitHub Release for a version tag, with notes from the previous v* tag (ADR 0023).
# Usage: GH_TOKEN=... GH_REPO=owner/repo .github/scripts/github-release.sh vX.Y.Z
# Safe to run again: a Release that exists is left alone. Called by deploy.yml after a deploy,
# and by hand for a backfill. It never sets --latest: gh picks it by date and semver.
set -euo pipefail

TAG="${1:?usage: github-release.sh vX.Y.Z}"
: "${GH_TOKEN:?GH_TOKEN is not set}"
: "${GH_REPO:?GH_REPO is not set}"
[[ "$TAG" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Not a version: $TAG" >&2; exit 1; }

# The previous version tag by semver: the one just below TAG, or nothing for the first.
previous_tag() {
  local tags
  tags=$(gh api "repos/$GH_REPO/git/matching-refs/tags/v" --jq '.[].ref')
  { echo "${tags//refs\/tags\//}"; echo "$TAG"; } |
    grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V -u |
    grep -B1 -x "$TAG" | head -n1 | grep -vx "$TAG" || true
}

# A script sourced with PREVIOUS_ONLY=1 only prints the previous tag (for a read-only check).
if [[ "${PREVIOUS_ONLY:-}" == "1" ]]; then
  previous_tag
  exit 0
fi

# Told apart as release.yml does for the tag: 404 means "make it", anything else is an error.
if out=$(gh api "repos/$GH_REPO/releases/tags/$TAG" 2>&1); then
  echo "The Release for $TAG exists already; nothing to do."
  exit 0
elif ! grep -q "HTTP 404" <<<"$out"; then
  echo "Could not check the Release for $TAG: $out" >&2
  exit 1
fi

prev=$(previous_tag)
args=(--verify-tag --generate-notes --title "$TAG")
[[ -n "$prev" ]] && args+=(--notes-start-tag "$prev")
echo "Creating the Release for $TAG (notes from ${prev:-the start})."
gh release create "$TAG" "${args[@]}"
