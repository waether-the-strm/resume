import assert from "node:assert/strict"
import { test } from "node:test"
import {
  assemble,
  budgetForFinished,
  budgetForTour,
  budgets,
  byteHeadroom,
  byteMargin,
  byteReadings,
  byteWarnings,
  tightBudgets,
  withHeadroom,
  clsMargin,
  firstMeasurement,
  formatSummary,
  kindOf,
  overages,
  pages,
  paintFactor,
  phoneProfile,
  throttlingGaps,
  type FinishedSample,
  type PagePath,
  type PageState,
  type RawMeasurement,
  type Sample,
  type TourSample,
} from "./perf-budget.ts"

test("the phone profile is Lighthouse 12.8.2 devtools throttling of a Moto G Power", () => {
  assert.equal(phoneProfile.viewport.width, 412)
  assert.equal(phoneProfile.viewport.height, 823)
  assert.equal(phoneProfile.deviceScaleFactor, 1.75)
  assert.equal(phoneProfile.cpuSlowdown, 4)
  // enableNetworkThrottling uses requestLatencyMs (150 × 3.75) and bytes per second.
  assert.equal(phoneProfile.latencyMs, 150 * 3.75)
  assert.equal(phoneProfile.downloadThroughputBytesPerSecond, Math.floor((1.6 * 1024 * 1024) / 8))
  assert.equal(phoneProfile.uploadThroughputBytesPerSecond, Math.floor((750 * 1024) / 8))
  assert.match(phoneProfile.userAgent, /moto g power \(2022\)/)
})

test("each budget is the first measurement plus the stated margin", () => {
  assert.equal(paintFactor, 1.3)
  for (const path of pages) {
    const finished = firstMeasurement.finished[path]
    assert.deepEqual(tightBudgets.finished[path], budgetForFinished(finished))
    assert.equal(
      budgets.finished[path].finishedPaintMs,
      tightBudgets.finished[path].finishedPaintMs
    )
    assert.equal(
      budgets.finished[path].finishedPaintMs,
      Math.ceil(finished.finishedPaintMs * paintFactor)
    )
    assert.equal(budgets.finished[path].cls, finished.cls + clsMargin)
    assert.equal(tightBudgets.finished[path].document, finished.document + byteMargin)
    assert.equal(budgets.finished[path].document, withHeadroom(finished.document + byteMargin))
    assert.equal(tightBudgets.finished[path].css, finished.css + byteMargin)
    assert.equal(budgets.finished[path].css, withHeadroom(finished.css + byteMargin))
    assert.equal(tightBudgets.finished[path].font, finished.font + byteMargin)
    assert.equal(budgets.finished[path].font, withHeadroom(finished.font + byteMargin))

    const tour = firstMeasurement.tour[path]
    assert.deepEqual(tightBudgets.tour[path], budgetForTour(tour))
    assert.equal(budgets.tour[path].cls, tour.cls + clsMargin)
    assert.equal(tightBudgets.tour[path].script, tour.script + byteMargin)
    assert.equal(budgets.tour[path].script, withHeadroom(tour.script + byteMargin))
    assert.equal(tightBudgets.tour[path].lazy, tour.lazy + byteMargin)
    assert.equal(budgets.tour[path].lazy, withHeadroom(tour.lazy + byteMargin))
  }
})

test("resource types fall into document, CSS, font, script, or other", () => {
  assert.equal(kindOf("document"), "document")
  assert.equal(kindOf("stylesheet"), "css")
  assert.equal(kindOf("font"), "font")
  assert.equal(kindOf("script"), "script")
  assert.equal(kindOf("image"), "other")
  assert.equal(kindOf("xhr"), "other")
})

function timing(url: string, transferSize: number, headerDelayMs = 600) {
  return { url, transferSize, encodedBodySize: transferSize - 200, headerDelayMs }
}

function raw(overrides: Partial<RawMeasurement> = {}): RawMeasurement {
  const origin = "http://127.0.0.1:4333"
  return {
    finishedPaintMs: 1000,
    cls: 0,
    fcpMs: 400,
    lcpMs: 900,
    navigation: timing(`${origin}/`, 14000),
    resources: [
      timing(`${origin}/_astro/base.css`, 12000),
      timing(`${origin}/_astro/recursive.woff2`, 50000),
      timing(`${origin}/favicon.svg`, 2500),
    ],
    responses: [
      { url: `${origin}/`, resourceType: "document", status: 200 },
      { url: `${origin}/_astro/base.css`, resourceType: "stylesheet", status: 200 },
      { url: `${origin}/_astro/recursive.woff2`, resourceType: "font", status: 200 },
      { url: `${origin}/favicon.svg`, resourceType: "image", status: 200 },
    ],
    ...overrides,
  }
}

test("transferred bytes are summed by type, once per resource", () => {
  const origin = "http://127.0.0.1:4333"
  const sample = assemble(
    "/",
    {
      ...raw(),
      responses: [
        ...raw().responses,
        { url: `${origin}/_astro/recursive.woff2`, resourceType: "font", status: 200 },
      ],
    },
    "finished"
  )
  assert.deepEqual(sample.bytes, {
    document: 14000,
    css: 12000,
    font: 50000,
    script: 0,
    other: 2500,
    lazy: 0,
  })
  assert.deepEqual(sample.gaps, [])
  assert.equal(sample.notes.length, 1)
})

test("on the tour, what is asked for once the page has loaded is counted on its own", () => {
  const origin = "http://127.0.0.1:4333"
  const before = { ...timing(`${origin}/_astro/home.js`, 18000), startMs: 300 }
  const after = { ...timing(`${origin}/_astro/guide.js`, 4000), startMs: 2100 }
  const late = { ...timing(`${origin}/_astro/entrance.css`, 900), startMs: 2150 }
  const input = raw({
    loadStartMs: 2000,
    resources: [...raw().resources, before, after, late],
    responses: [
      ...raw().responses,
      { url: before.url, resourceType: "script", status: 200 },
      { url: after.url, resourceType: "script", status: 200 },
      { url: late.url, resourceType: "stylesheet", status: 200 },
    ],
  })
  const tour = assemble("/", input, "tour")
  assert.equal(tour.bytes.script, 18000)
  assert.equal(tour.bytes.lazy, 4900)
  assert.equal(tour.bytes.css, 12000)
  // The finished page has no such split: a script is a script, whenever it was asked for.
  const finished = assemble("/", input, "finished")
  assert.equal(finished.bytes.script, 22000)
  assert.equal(finished.bytes.lazy, 0)
  // Over its own limit, it is its own overage, and the script is not.
  const over = overages({
    ...tour,
    bytes: { ...tour.bytes, lazy: budgets.tour["/"].lazy + 1 },
  })
  assert.deepEqual(
    over.map((item) => item.metric),
    ["lazy"]
  )
})

test("a response without timing, a timing without a response, and a failed status are gaps", () => {
  const origin = "http://127.0.0.1:4333"
  const sample = assemble(
    "/pl/",
    raw({
      navigation: timing(`${origin}/pl/`, 0),
      resources: [timing(`${origin}/_astro/base.css`, 12000), timing(`${origin}/mystery.js`, 300)],
      responses: [
        { url: `${origin}/pl/`, resourceType: "document", status: 200 },
        { url: `${origin}/app.js`, resourceType: "script", status: 200 },
        { url: `${origin}/favicon.svg`, resourceType: "image", status: 404 },
        { url: `${origin}/old`, resourceType: "document", status: 302 },
      ],
    }),
    "finished"
  )
  assert.ok(sample.gaps.some((gap) => gap.includes("document transferSize is 0")))
  assert.ok(sample.gaps.some((gap) => gap.includes("no resource timing")))
  assert.ok(sample.gaps.some((gap) => gap.includes("status 404")))
  assert.ok(sample.gaps.some((gap) => gap.includes("mystery.js")))
  assert.ok(sample.gaps.some((gap) => gap.includes("transferred no font")))
  assert.equal(
    sample.gaps.some((gap) => gap.includes("status 302")),
    false
  )
  assert.equal(
    sample.gaps.some((gap) => gap.includes("transferred no script")),
    false
  )
})

test("the tour is incomplete without a script, and the finished page is not", () => {
  assert.equal(
    assemble("/", raw(), "finished").gaps.some((gap) => gap.includes("transferred no script")),
    false
  )
  assert.ok(assemble("/", raw(), "tour").gaps.some((gap) => gap.includes("transferred no script")))
})

test("a transfer faster than the throttle is a gap, and a cache hit is not", () => {
  const sample = assemble("/", raw(), "finished")
  const fast = { ...sample.transfers[0]!, headerDelayMs: 10, transferSize: 100 }
  const cached = { ...fast, transferSize: 0 }
  assert.equal(throttlingGaps({ ...sample, transfers: [fast] }, 562.5).length, 1)
  assert.deepEqual(throttlingGaps({ ...sample, transfers: [cached] }, 562.5), [])
  assert.deepEqual(throttlingGaps(sample, 562.5), [])
})

type Flat = FinishedSample & TourSample

function sampleAt(state: PageState, path: PagePath, metrics: Flat, gaps: string[] = []): Sample {
  return {
    state,
    path,
    finishedPaintMs: metrics.finishedPaintMs,
    cls: metrics.cls,
    fcpMs: 1,
    lcpMs: 2,
    bytes: {
      document: metrics.document,
      css: metrics.css,
      font: metrics.font,
      script: metrics.script,
      other: 0,
      lazy: metrics.lazy,
    },
    transfers: [],
    notes: [],
    gaps,
  }
}

function finishedFlat(budget: FinishedSample, script = 0): Flat {
  return { ...budget, script, lazy: 0 }
}

function tourFlat(budget: TourSample, paint = 1): Flat {
  return {
    finishedPaintMs: paint,
    cls: budget.cls,
    document: 1,
    css: 1,
    font: 1,
    script: budget.script,
    lazy: budget.lazy,
  }
}

test("a page on its budget passes, and one byte or one moment over the budgeted metric fails", () => {
  const path: PagePath = "/"
  const finished = budgets.finished[path]
  assert.deepEqual(overages(sampleAt("finished", path, finishedFlat(finished, 9_999_999))), [])
  const overFont = overages(
    sampleAt("finished", path, finishedFlat({ ...finished, font: finished.font + 1 }))
  )
  assert.equal(overFont.length, 1)
  assert.equal(overFont[0]?.metric, "font")
  assert.equal(overFont[0]?.state, "finished")

  const tour = budgets.tour[path]
  assert.deepEqual(overages(sampleAt("tour", path, tourFlat(tour, 99_999))), [])
  const overScript = overages(
    sampleAt("tour", path, tourFlat({ ...tour, script: tour.script + 1 }))
  )
  assert.equal(overScript.length, 1)
  assert.equal(overScript[0]?.metric, "script")
  assert.equal(overScript[0]?.state, "tour")
})

test("the summary names both states and both pages, and an incomplete measurement", () => {
  const within = [
    ...pages.map((path) => sampleAt("finished", path, finishedFlat(budgets.finished[path]))),
    ...pages.map((path) => sampleAt("tour", path, tourFlat(budgets.tour[path]))),
  ]
  const ok = formatSummary(within)
  assert.match(ok, /within budget/)
  assert.match(ok, /### Finished page/)
  assert.match(ok, /### Tour/)
  assert.match(ok, new RegExp(String(byteMargin)))
  assert.match(ok, /×1\.3/)
  assert.match(ok, /\/pl\//)
  assert.equal(ok.includes("engine attaches"), false)
  const broken = formatSummary([
    sampleAt("finished", "/", finishedFlat(budgets.finished["/"]), ["missing font"]),
  ])
  assert.match(broken, /measurement incomplete/)
  assert.match(broken, /missing font/)
  assert.match(broken, /### Tour/)
  assert.match(formatSummary([]), /no measurement/)
})

test("byte headroom is 15 % over the previous limit, rounded up, and never below it", () => {
  assert.equal(byteHeadroom, 0.15)
  assert.equal(withHeadroom(1000), 1152)
  for (const path of pages) {
    for (const [state, hard, tight] of [
      ["finished", budgets.finished[path], tightBudgets.finished[path]],
      ["tour", budgets.tour[path], tightBudgets.tour[path]],
    ] as const) {
      const bytes =
        state === "finished"
          ? (["document", "css", "font"] as const)
          : (["script", "lazy"] as const)
      for (const metric of bytes) {
        const h = (hard as Record<string, number>)[metric] ?? 0
        const t = (tight as Record<string, number>)[metric] ?? 1
        assert.ok(h >= t * 1.15 && h < t * 1.15 + 16, `${state} ${path} ${metric}`)
      }
    }
  }
  assert.equal(budgets.finished["/"].cls, tightBudgets.finished["/"].cls)
  assert.equal(budgets.finished["/"].finishedPaintMs, tightBudgets.finished["/"].finishedPaintMs)
})

test("a byte metric above the previous limit warns but does not fail", () => {
  const path: PagePath = "/"
  const tight = tightBudgets.finished[path]
  const quiet = sampleAt("finished", path, finishedFlat(tight, 9_999_999))
  assert.deepEqual(byteWarnings([quiet]), [])
  assert.ok(byteReadings(quiet).every((reading) => !reading.aboveTight))

  const grown = sampleAt(
    "finished",
    path,
    finishedFlat({ ...tight, css: tight.css + 1 }, 9_999_999)
  )
  assert.deepEqual(overages(grown), [])
  const warnings = byteWarnings([grown])
  assert.equal(warnings.length, 1)
  assert.match(warnings[0] ?? "", /^::warning /)
  assert.match(
    warnings[0] ?? "",
    new RegExp(`${tight.css + 1} B.*${tight.css} B.*${budgets.finished[path].css} B`)
  )
  const summary = formatSummary([grown])
  assert.match(summary, /### Byte headroom/)
  assert.match(summary, /above previous limit/)
  assert.match(summary, /within budget/)
})

test("above the new limit still fails, and also warns", () => {
  const tour = budgets.tour["/"]
  const sample = sampleAt(
    "tour",
    "/",
    tourFlat({ ...tightBudgets.tour["/"], lazy: tour.lazy + 1 }, 99_999)
  )
  assert.equal(overages(sample).length, 1)
  assert.equal(byteWarnings([sample]).length, 1)
})
