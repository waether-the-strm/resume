#!/usr/bin/env bash
# The project board "strm.dev v2" for a session whose GitHub token reaches
# only this repository's routes: a user's project is refused, over REST and GraphQL alike.
# Needs only `gh` with REST access to this repository and the right to start workflows.
#
#   scripts/board.sh list [filters...]             milestones, then one line per open item, no bodies
#   scripts/board.sh show <issue>... [--comments]  the chosen issues in full: board fields, body
#   scripts/board.sh set <issue> Field=value...    set board fields; adds the issue to the board
#   scripts/board.sh fields                        the board's fields and their options
#
# Start with `list` (narrowed by filters), then `show` only the issues the work needs, so bodies
# you do not need never reach the context.
#
# list filters: days:N (open items whose Start..Target touches the next N days, or overdue),
# horizon:now, who:Jan, status:Todo, jan:Decide (any field by name; field:- means empty),
# milestone:4, closed (include closed items). Example: scripts/board.sh list days:14 horizon:now
#
# set: scripts/board.sh set 441 Horizon=now Target=2027-01-08 Timebox=20   (Field= clears it)
#
# list, set and fields start the Board workflow (.github/workflows/board.yml) on `rebuild`, about
# 15-30 s each. What they print is in a public log. Once the repository is private each run is a
# billed minute: one `list` at the start of a session, not one per question.
# show uses the REST API only and is instant; its board fields come from the last `list` run
# by this machine, if there was one.
set -euo pipefail

REPO=${BOARD_REPO:-waether-the-strm/resume}
# The environment holding the token admits only rebuild.
REF=rebuild
CACHE=${BOARD_CACHE:-${TMPDIR:-/tmp}/strm-board-list.txt}

usage() { awk 'NR > 1 && !/^#/ { exit } NR > 1 { sub(/^# ?/, ""); print }' "$0"; exit "${1:-0}"; }

run_workflow() {
  local command=$1 args=$2 request id status conclusion job
  request="$(date +%s)-$RANDOM"
  gh api -X POST "repos/$REPO/actions/workflows/board.yml/dispatches" \
    -f "ref=$REF" -f "inputs[command]=$command" -f "inputs[args]=$args" \
    -f "inputs[request]=$request" >/dev/null
  id=""
  for _ in $(seq 1 30); do
    sleep 2
    id=$(gh api "repos/$REPO/actions/workflows/board.yml/runs?event=workflow_dispatch&per_page=20" \
      --jq ".workflow_runs[] | select(.display_title | endswith(\"[$request]\")) | .id" | head -1)
    [[ -n $id ]] && break
  done
  [[ -n $id ]] || { echo "board: the run did not start within a minute" >&2; return 1; }
  for _ in $(seq 1 90); do
    read -r status conclusion < <(gh api "repos/$REPO/actions/runs/$id" --jq '"\(.status) \(.conclusion)"')
    [[ $status == completed ]] && break
    sleep 2
  done
  [[ $status == completed ]] || { echo "board: run $id still $status after 3 minutes" >&2; return 1; }
  job=$(gh api "repos/$REPO/actions/runs/$id/jobs" --jq '.jobs[0].id')
  # Each log line starts with a timestamp; print what is between the markers. A log carries the
  # runner's colour codes, and gh 2.10x refuses to print a response with terminal escape sequences
  # unless told to; an older gh does not know the flag, so it is passed only where gh has it.
  local esc=()
  grep -q -- --allow-escape-sequences <<<"$(gh api --help 2>/dev/null)" && esc=(--allow-escape-sequences)
  # ${esc[@]+...}: an empty array under `set -u` is an error in macOS's bash 3.2.
  gh api ${esc[@]+"${esc[@]}"} "repos/$REPO/actions/jobs/$job/logs" |
    sed -E 's/^\xEF\xBB\xBF//; s/^[0-9T:.-]+Z //' |
    awk '/^----- end -----$/ { on = 0 } on { print } /^----- board -----$/ { on = 1 }'
  if [[ $conclusion != success ]]; then
    echo "board: run $id $conclusion: https://github.com/$REPO/actions/runs/$id" >&2
    return 1
  fi
}

show() {
  local comments=0 n
  local numbers=()
  for a in "$@"; do
    case $a in
      --comments) comments=1 ;;
      *) numbers+=("${a#\#}") ;;
    esac
  done
  [[ ${#numbers[@]} -gt 0 ]] || usage 1
  for n in "${numbers[@]}"; do
    gh api "repos/$REPO/issues/$n" --jq '
      "## #\(.number) \(.title)",
      "\(.state)\(if .pull_request then " pull request" else "" end) · milestone: \(.milestone.title // "-") · labels: \([.labels[].name] | join(", ") | if . == "" then "-" else . end) · assignees: \([.assignees[].login] | join(", ") | if . == "" then "-" else . end) · comments: \(.comments)"'
    if [[ -f $CACHE ]]; then
      local header row
      header=$(awk '/^# +M +/ { print; exit }' "$CACHE")
      row=$(grep -E "^#$n( |$)" "$CACHE" || true)
      if [[ -n $row ]]; then
        echo "board (as of $(date -r "$CACHE" +%H:%M)):"
        echo "$header"
        echo "$row"
      else
        echo "board: not in the last list (its filter, or not on the board)"
      fi
    fi
    echo
    gh api "repos/$REPO/issues/$n" --jq '.body // "(no description)"'
    if [[ $comments == 1 ]]; then
      gh api "repos/$REPO/issues/$n/comments?per_page=100" \
        --jq '.[] | "\n### \(.user.login), \(.created_at[0:16])\n\(.body)"'
    fi
    echo
  done
}

[[ $# -gt 0 ]] || usage 1
command=$1
shift
case $command in
  list)
    out=$(run_workflow list "$*") || { printf '%s\n' "$out"; exit 1; }
    printf '%s\n' "$out"
    printf '%s\n' "$out" >"$CACHE"
    ;;
  set | fields) run_workflow "$command" "$*" ;;
  show) show "$@" ;;
  -h | --help | help) usage ;;
  *) usage 1 ;;
esac
