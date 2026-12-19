import assert from "node:assert/strict"
import { test } from "node:test"
import { matrixOf, MOST_JOBS } from "./e2e-matrix.mjs"

test("one job is the whole suite in one run, and it times the cold load", () => {
  assert.deepEqual(matrixOf(1), [
    { index: 1, name: "", args: "--project=chromium --project=scenarios-g", perf: true },
  ])
})

test("anything that is not a count from 1 to the most is one job", () => {
  for (const count of [0, -1, 2.5, Number.NaN, MOST_JOBS + 1, undefined, "4"])
    assert.equal(matrixOf(count).length, 1, String(count))
})

test("four jobs: three for the suite and one for the walks", () => {
  const jobs = matrixOf(4)
  assert.deepEqual(
    jobs.map((job) => job.args),
    [
      "--project=chromium --shard=1/3",
      "--project=chromium --shard=2/3",
      "--project=chromium --shard=3/3",
      "--project=scenarios-g --shard=1/1",
    ]
  )
  assert.deepEqual(
    jobs.map((job) => job.name),
    ["chromium 1/3", "chromium 2/3", "chromium 3/3", "scenarios-g 1/1"]
  )
})

test("at every count: both projects run, each shard once, one job times the cold load", () => {
  for (let count = 2; count <= MOST_JOBS; count++) {
    const jobs = matrixOf(count)
    assert.equal(jobs.length, count)
    assert.deepEqual(
      jobs.map((job) => job.index),
      Array.from({ length: count }, (_, at) => at + 1)
    )
    assert.equal(jobs.filter((job) => job.perf).length, 1)
    for (const project of ["chromium", "scenarios-g"]) {
      const shards = jobs.filter((job) => job.args.startsWith(`--project=${project} `))
      assert.ok(shards.length >= 1, `${project} at ${count}`)
      assert.deepEqual(
        shards.map((job) => job.args.split("--shard=")[1]),
        shards.map((_, at) => `${at + 1}/${shards.length}`)
      )
    }
  }
})
