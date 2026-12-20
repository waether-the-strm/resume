// How CI splits the functional suite over jobs (ADR 0023, amended; #440). Plain JavaScript, so
// the `changes` job runs it with whatever Node the machine has, before anything is installed:
//
//   node tests/e2e-matrix.mjs 4 >> "$GITHUB_OUTPUT"
//
// One job is the whole suite in one Playwright run, the setting for a runner of our own. More
// than one is for GitHub's machines while minutes cost nothing there.
import { pathToFileURL } from "node:url"

/**
 * The share of the suite's time that the live-scroll walks take: 501 s of 1950 s in the run on
 * `main` of 19 Dec 2026. Playwright splits a run by the number of tests, not by their time, and
 * these 35 tests are a quarter of the time, so they get jobs of their own in that proportion.
 */
export const WALKS_SHARE = 0.26
export const MOST_JOBS = 12

/**
 * The jobs for a count. `args` goes to `playwright test`; `name` is shown in the job's name;
 * `perf` marks the one job that also times the cold load, after its own run.
 * Anything that is not a whole number from 1 to `MOST_JOBS` is one job.
 */
export function matrixOf(count) {
  const jobs = Number.isInteger(count) && count >= 1 && count <= MOST_JOBS ? count : 1
  if (jobs === 1)
    return [{ index: 1, name: "", args: "--project=chromium --project=scenarios-g", perf: true }]
  const walks = Math.min(jobs - 1, Math.max(1, Math.round(jobs * WALKS_SHARE)))
  const rest = jobs - walks
  const of = (project, total, from) =>
    Array.from({ length: total }, (_, at) => ({
      index: from + at,
      name: `${project} ${at + 1}/${total}`,
      args: `--project=${project} --shard=${at + 1}/${total}`,
      perf: from + at === 1,
    }))
  return [...of("chromium", rest, 1), ...of("scenarios-g", walks, rest + 1)]
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const asked = (process.argv[2] ?? "").trim()
  const include = matrixOf(/^\d+$/.test(asked) ? Number(asked) : 1)
  console.log(`matrix=${JSON.stringify({ include })}`)
  console.log(`sharded=${include.length > 1}`)
}
