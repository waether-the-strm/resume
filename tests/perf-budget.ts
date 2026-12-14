/**
 * Performance budget for the home page, in two states.
 *
 * The phone profile is Lighthouse 12.8.2's mid-tier mobile device (Moto G Power) with
 * `mobileSlow4G` applied the way Lighthouse's DevTools throttling applies it: request
 * latency 150 × 3.75 ms, throughput in bytes per second, CPU 4× the host. That is the
 * throttled mid-range phone this job can run inside Chromium. It is not Lighthouse's
 * simulated score, and it does not call a hosted service.
 *
 * The finished page is reduced motion: paint, layout shift, and the document, CSS and
 * font bytes. The tour is motion allowed: layout shift once the first scene is on show,
 * and the script bytes. Paint on the tour is reported, not budgeted.
 *
 * Headroom on bytes (Jan, 14 Dec 2026): during intensive development the tight byte limits
 * blocked work over single bytes. Every byte budget is now its tight limit (below) plus
 * `byteHeadroom`, so CI fails only on real growth. The tight limit stays visible: the job
 * summary prints measured / previous limit / new limit / headroom per metric, and a metric
 * above its tight limit emits a `::warning::` (not a failure). That is the monitor. Time and
 * layout shift budgets are unchanged. Issue #250 (readiness thresholds on connection
 * profiles) will replace bytes as the hard gate.
 *
 * Tight budgets are the first cold-load measurement of this round plus the margin below.
 * Change `firstMeasurement` only when rebaselining from a new measurement. Do not edit
 * it so a run goes green.
 */

export const pages = ["/", "/pl/"] as const
export type PagePath = (typeof pages)[number]

export const pageStates = ["finished", "tour"] as const
export type PageState = (typeof pageStates)[number]

/** Added to each budgeted byte measurement. Covers header noise between two previews. */
export const byteMargin = 1024

/** Added to the measured cumulative layout shift. Sub-pixel noise, not a grade threshold. */
export const clsMargin = 0.01

/**
 * Finished-paint budget is the measurement times this. 1.3, because a factor of 2 let a
 * 50% regression through and the local and CI runs of the previous round agreed within 1%.
 */
export const paintFactor = 1.3

/** Headroom over the tight byte limit. The hard limit is the tight limit times this plus one. */
export const byteHeadroom = 0.15

/** Hard byte limit from a tight one: +15 %, rounded up to a multiple of 16 B. */
export function withHeadroom(tight: number): number {
  return Math.ceil((tight * (1 + byteHeadroom)) / 16) * 16
}

export const measuredOn = "21 Nov 2026"

export const phoneProfile = {
  viewport: { width: 412, height: 823 },
  deviceScaleFactor: 1.75,
  userAgent:
    "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36",
  latencyMs: 150 * 3.75,
  downloadThroughputBytesPerSecond: Math.floor((1.6 * 1024 * 1024) / 8),
  uploadThroughputBytesPerSecond: Math.floor((750 * 1024) / 8),
  cpuSlowdown: 4,
} as const

export type ResourceKind = "document" | "css" | "font" | "script" | "other"

/** What the finished page is budgeted on. */
export type FinishedSample = {
  finishedPaintMs: number
  cls: number
  document: number
  css: number
  font: number
}

/** What the tour is budgeted on. Paint is not one of them. */
export type TourSample = {
  cls: number
  /** Scripts the page needs before its `load` event. What the tour costs to start. */
  script: number
  /**
   * Everything the page asks for once it has loaded (the guide's titles and the opening
   * question, with their styles and the entrance script). Not in `script`, and limited on its own.
   */
  lazy: number
}

export type FinishedMetric = keyof FinishedSample
export type TourMetric = keyof TourSample
export type BudgetMetric = FinishedMetric | TourMetric

/**
 * Highest of three cold loads on 21 Nov 2026, this machine, the profile above, against
 * the built site on this branch. Finished paint is that highest sample rounded up to the
 * next millisecond. Bytes and layout shift were the same on every run. One layout-shift
 * entry was observed on each finished page and its score was 0. The tour recorded no
 * layout-shift entries. Replace these numbers only from a new measurement.
 *
 * Finished `/` paint ms: 2008.4, 1903.2, 1913.6.
 * Finished `/pl/` paint ms: 1875.9, 1903.1, 1888.0.
 * Tour `/` and `/pl/` layout shift: 0, 0, 0. Script bytes: 8874, 8874, 8874.
 *
 * Script bytes measured again the same day, when the keys and sound were wired to the tour
 * (two new parts, 1312 B): 10186, 10186, 10186. Nothing else moved.
 *
 * Measured again the same day, with the rail on that tour. Three cold loads, the same
 * bytes each time. Script 10591 (+405). CSS 7751 (+1031), which the previous margin
 * missed by 7 B. Document `/` 5079 (+361) and `/pl/` 5351 (+371). Font and layout
 * shift did not move. Paint this round stayed under the ceiling, so that ceiling stays:
 * `/` 1942.5, 1937.2, 1958.4; `/pl/` 1894.3, 1923.9, 1904.1.
 *
 * Measured again the same day, with the blob on that rail. Three cold loads, the same
 * bytes each time. CSS 10104 (+2353): the blob's stylesheet is on the home page.
 * Script 11399 (+808): the blob part. Document came out lower and stable, `/` 4947
 * and `/pl/` 5228. Font and layout shift did not move. Paint stayed under the
 * ceiling, so that ceiling stays: `/` 2417.8, 2421.0, 2422.3; `/pl/` 2421.7, 2392.4,
 * 2408.8.
 *
 * That paint was the blob's placement rules joining the page's component sheet. The sheet
 * had been inlined (3199 B). With the blob it was 4136 B, over the build's inline limit, so
 * the build emitted it as `/_astro/Work.*.css`: a third render-blocking stylesheet. On this
 * profile that is another round trip before paint. The rules are inlined in the document
 * now, and the home page is back to rebuild's two stylesheets. Three cold loads after that.
 * Paint is back with rebuild, so the ceiling stays: `/` 1957.0, 1930.4, 1944.3; `/pl/`
 * 1915.7, 1904.4, 1904.0. CSS is those two files, 5404 and 3214, 8618 together (the recorded
 * rebuild total was 7751; the third file, 1486, is gone). Document holds the blob and the
 * inlined rules: `/` 6062, `/pl/` 6354. Script, font and layout shift did not move.
 *
 * Measured again the same day, when the build's inline limit was set on purpose
 * (`vite.build.assetsInlineLimit` 16384 in astro.config.mjs, issue #111), and the blob's
 * hand-inlined `<style is:inline>` went back to ordinary `<style>` and `<style is:global>`.
 * The limit had been Astro's default, 4096, which the home page's component sheet crossed
 * with 937 B of new rules. At 16384 every component sheet is inlined and the home page loads
 * one stylesheet file, the shared base (21642 B raw, over the limit): the number of blocking
 * requests no longer depends on which component grows. Three cold loads, the same bytes each
 * time. CSS 5404 (-3214: the home sheet is in the document now). Document `/` 8938 (+2876)
 * and `/pl/` 9242 (+2888). Script 11405, font 49656 and layout shift did not move. Paint is
 * back under the ceiling, a little lower than the previous round, so that ceiling stays:
 * `/` 1886.6, 1918.8, 1886.3; `/pl/` 1934.3, 1916.7, 1916.4. For the record, with everything
 * inline (`inlineStylesheets: "always"`) the finished layout shift was 0.2854 on `/` and
 * 0.1380 on `/pl/` and the document 13458 B; with nothing inline (`"never"`) paint was
 * about 2420 ms.
 *
 * Measured again the same night, with the theme switch in the footer (#109), the blob's
 * raised surface (#108) and the notation (#110) on the page. Three cold loads, the same
 * bytes each time. Document `/` 9240 (+302) and `/pl/` 9531 (+289): the switch's markup and
 * its inlined rules. Script 11838 (+433): the switch binds through the preferences module.
 * CSS 5491 (+87). Font and layout shift did not move. Paint stayed with rebuild, so the
 * ceiling stays: `/` 1885.4, 1919.1; `/pl/` 1882.3, 1956.2 (the third run's table was lost
 * to two unrelated test failures, #118).
 *
 * Measured again on 22 Nov 2026, with the exit warp on the look. Three cold loads, the
 * same bytes each time. Document `/` 9679 and `/pl/` 9967. CSS 5900. Script 12387. Font
 * and layout shift did not move. Paint stayed with the ceiling, so that ceiling stays:
 * `/` 1891.8, 1894.8, 1871.2; `/pl/` 1862.2, 1925.3, 1893.5.
 *
 * The warp is the smaller part of that gap. Built with and without it, the stylesheet
 * file is the same 24519 B. The document grows by 246 B raw, about 53 B gzip, on both
 * locales: the inlined rules. The tour script grows by 581 B raw, about 169 B gzip. The
 * rest (CSS 5900 against the recorded 5491, and the remainder of the document and the
 * script) was already on rebuild and inside the margin. It is recorded here so the next
 * change is measured from the page as it is.
 *
 * Measured again on 22 Nov 2026, with the sparks (#38). Three cold loads, the same bytes
 * each time. CSS 6128 (+228): the `ui-spark` rules and its tokens, in the shared base sheet.
 * Script 12702 (+315): the sparks part and the plan it asks. Document `/` 9679 and `/pl/`
 * 9967, font and layout shift did not move. Paint stayed with the ceiling, so that ceiling
 * stays: `/` 1914.2, 1906.9, 1904.6; `/pl/` 1902.1, 1963.0, 1895.6 (rebuild's last round:
 * `/` 1891.8, 1894.8, 1871.2; `/pl/` 1862.2, 1925.3, 1893.5, about 1% to 3% apart, the
 * same noise as between those three runs).
 *
 * Measured again on 22 Nov 2026, with the structured data and the share tags (#144).
 * Three cold loads, the same bytes each time. Document `/` 10194 and `/pl/` 10502.
 * A build of rebuild, one cold load on this machine the same hour, transferred
 * document `/` 9952 and `/pl/` 10257, so this change adds 242 B and 245 B: the
 * JSON-LD block and the share-image tags, gzipped inside the document. CSS 6160
 * and script 12915 are that rebuild load as well. They sit ahead of the numbers
 * recorded after the sparks (6128 and 12702) and were already on the branch;
 * the stylesheet and the scripts are the same files. Font did not move. Layout
 * shift stayed 0: one tour load of `/pl/` scored 0.0004 and the other two scored
 * 0, under the margin. Paint stayed with rebuild, so the ceiling stays. This
 * round: `/` 1916.5, 1904.1, 1921.7; `/pl/` 1917.7, 1889.0, 1908.1. Rebuild's
 * load: `/` 1925.7, `/pl/` 1956.3. Rebuild's previous round: `/` 1914.2, 1906.9,
 * 1904.6; `/pl/` 1902.1, 1963.0, 1895.6. About 1% to 3% apart, the same noise.
 *
 * Measured again on 22 Nov 2026, with the scroll hint (#145). Three cold loads, the
 * same bytes each time. Document `/` 9981 (+302) and `/pl/` 10287 (+320): the hint's
 * markup. CSS 6549 (+421): `ui-hint` and its tokens, in the shared base sheet. Script
 * 13321 (+619): the hint part. Font did not move. Layout shift stayed 0, except one
 * tour `/` sample at 0.0004, inside the 0.01 margin, so it is not a new baseline.
 * Finished paint stayed with rebuild, so that ceiling stays: `/` 1938.5, 1937.1,
 * 1939.4; `/pl/` 1932.3, 1962.6, 1901.3. Against the sparks round above, `/` is about
 * 1% to 2% higher and `/pl/` is level with 1963.0. Tour paint is reported only:
 * `/` 2068.0, 2021.7, 2034.5; `/pl/` 2036.0, 2005.4, 2034.5.
 *
 * Measured again on 22 Nov 2026, this branch after merging rebuild (#144 and #155).
 * Three cold loads, the same bytes each time. Document `/` 9975 and `/pl/` 10279.
 * One load of this branch before that merge, after #149 had removed the footer
 * switch, transferred document `/` 9734 and `/pl/` 10035 and script 13006. #144
 * adds 242 B and 245 B of JSON-LD and share tags, which lands on 9976 and 10280;
 * this round is one byte under each. CSS 6549, the hint's sheet (#144's 6160 was
 * rebuild without the hint). Script 13007: the hint round's 13321 was before #149,
 * and #155's one position is the byte past 13006. Font did not move. Layout shift
 * stayed 0. Two tour loads of `/` scored 0.0005 and 0.0004, the other four loads
 * scored 0, inside the margin, so it is not a new baseline. Finished paint stayed
 * with the ceiling: `/` 1921.3, 1944.5, 1944.9; `/pl/` 1917.3, 1951.3, 1910.9.
 * The hint round was `/` 1938.5, 1937.1, 1939.4 and `/pl/` 1932.3, 1962.6, 1901.3.
 * #144's round was `/` 1916.5, 1904.1, 1921.7 and `/pl/` 1917.7, 1889.0, 1908.1.
 * About 1% to 3% apart, the same noise.
 *
 * Measured again on 22 Nov 2026, once the hint is dismissed only by leaving the
 * first frame. Three cold loads, the same bytes each time. Script 12964 (−43):
 * the part no longer listens for wheel, key or touch. Document `/` 9973 (−2) and
 * `/pl/` 10278 (−1): the hashed script address in the page. CSS 6549 and the font
 * did not move. Layout shift stayed 0, except one tour load of each locale at
 * 0.0005, inside the margin, so it is not a new baseline. Finished paint stayed
 * with the ceiling: `/` 1942.2, 1944.8, 1948.7; `/pl/` 1914.0, 1913.1, 1946.5.
 * The round above was `/` 1921.3, 1944.5, 1944.9 and `/pl/` 1917.3, 1951.3, 1910.9.
 * About 1% apart, the same noise.
 *
 * Measured again on 22 Nov 2026, with the phone's swipe finger (#146). Three cold
 * loads, the same bytes each time. CSS 6832 (+283): the finger, its keyframes and
 * its tokens, in the shared base sheet. Document `/` 9996 (+23) and `/pl/` 10299
 * (+21): the finger and the words `swipe up`. Script 12939 (−25): the part no
 * longer returns before showing anything on a coarse pointer. Font did not move.
 * Layout shift stayed 0 on all six loads. Finished paint stayed with the ceiling:
 * `/` 1952.4, 1939.4, 1945.1; `/pl/` 1941.2, 1943.0, 1938.6. The round above was
 * `/` 1942.2, 1944.8, 1948.7 and `/pl/` 1914.0, 1913.1, 1946.5. About 1% apart.
 *
 * Measured again on 22 Nov 2026, once the finger sits above the blob. Three cold
 * loads, the same bytes each time. CSS 6873 (+41): the clearance calc. Script
 * 12980 (+41): the part measures the blob's top. Document `/` 9999 (+3) and
 * `/pl/` 10303 (+4): the hashed script address. Font did not move. Layout shift
 * stayed 0. Three tour loads scored 0.0005 and the other three scored 0, inside
 * the margin, so it is not a new baseline. Finished paint stayed with the
 * ceiling: `/` 1946.8, 1943.1, 1918.0; `/pl/` 1942.4, 1943.6, 1944.5. The round
 * above was `/` 1952.4, 1939.4, 1945.1 and `/pl/` 1941.2, 1943.0, 1938.6.
 * About 1% apart.
 *
 * Measured again on 22 Nov 2026, once `--hint-blob-clear` is a token. Three
 * cold loads, the same bytes each time. CSS 6883 (+10): the initial value
 * moved into the token file and the component reads it plainly. Document `/`
 * 9998 (−1) and `/pl/` 10302 (−1): the hashed sheet address. Script and font
 * did not move. Layout shift stayed 0. One tour load scored 0.0005 and the
 * other five scored 0, inside the margin, so it is not a new baseline.
 * Finished paint stayed with the ceiling: `/` 1954.1, 1947.1, 1956.2; `/pl/`
 * 1933.1, 1918.1, 1950.7. The round above was `/` 1946.8, 1943.1, 1918.0 and
 * `/pl/` 1942.4, 1943.6, 1944.5. About 1% apart.
 *
 * Measured again on 22 Nov 2026, with the temporary copy switch. Three cold
 * loads. Script 16709 (+3729) on every load: the four English drafts travel in
 * the tour script. Document `/` 10128 (+130) and `/pl/` 10433 (+131): the
 * select in the settings strip. CSS 6910 (+27): the select's rules. Both were
 * inside the previous margin; they are the page now. Font did not move.
 * Layout shift stayed 0 on every finished load. One tour load scored 0.0005
 * and the other five scored 0, inside the margin, so it is not a new baseline.
 * Finished paint stayed with the ceiling: `/` 1987.7, 1981.8, 1982.6; `/pl/`
 * 1970.8, 1975.4, 1950.7. The round above was `/` 1954.1, 1947.1, 1956.2 and
 * `/pl/` 1933.1, 1918.1, 1950.7. About 2% apart.
 *
 * Measured again on 11 Dec 2026, with the temporary testing layer loaded only for a
 * testing address (#165). Three cold loads. Script 17836 (+1127) on every load: the
 * check for a testing address and the loader for the layer's chunk travel in the tour
 * script; the layer itself (script and styles) is a separate chunk this page never
 * requests. Document `/` 10130 (+2) and `/pl/` 10436 (+3), the hidden copy select,
 * stayed inside the margin, so those baselines stay. CSS 6910 and font 49656 did not
 * move. Finished layout shift stayed 0. Finished paint stayed with the ceiling: `/`
 * 1976.3, 1968.9, 2003.2; `/pl/` 1968.9, 1969.6, 1966.2.
 *
 * Measured again on 14 Dec 2026, with the opening question (#236) and title 0 with the questions as
 * sentences (#237), on the base of `rebuild` at 60a9cfe (Document `/` 11059, `/pl/` 11371; script
 * 18866, which was already 6 B over the budget). Three cold loads each, the same bytes every time.
 * The tour is now two figures. Script 18852, the scripts the page needs before its `load` event, down
 * 14 B from the base (the guide primes itself instead of the home script doing it) and under the
 * budget that was not touched. And `lazy` 7874, what the page asks for once it has loaded: the guide's
 * module (6381 B: the titles, the intro, the questions' fold and their styles, which are inlined in
 * it) and the entrance script (1493 B). It has its own limit and is no part of `script` (Jan, option
 * a, 14 Dec 2026). Document `/` 11429 (+370 on the base) and `/pl/` 11669 (+298): the intro's
 * pre-paint flag and trigger, the new stop in the track, the rail and the blob, title 0, and
 * the questions as sentences with their answers (hidden markup, so that the finished page and
 * the no-JavaScript page stay the signs). Over the old limits by 277 and 212 B, so this is a
 * rebaseline of the document, from this measurement; CSS 7884 and the font did not move, and the
 * layout shift of the tour stayed 0 (the intro's own lines move each other after that moment,
 * 0.005 on `/` and 0.012 on `/pl/`: reported as a note, not budgeted). Finished paint stayed with
 * the ceiling: `/` 1959.6; `/pl/` 1952.2.
 */
export const firstMeasurement: {
  finished: Record<PagePath, FinishedSample>
  tour: Record<PagePath, TourSample>
} = {
  finished: {
    "/": { finishedPaintMs: 2009, cls: 0, document: 11429, css: 6910, font: 49656 },
    "/pl/": { finishedPaintMs: 1904, cls: 0, document: 11669, css: 6910, font: 49656 },
  },
  tour: {
    "/": { cls: 0, script: 17836, lazy: 7874 },
    "/pl/": { cls: 0, script: 17836, lazy: 7874 },
  },
}

export function budgetForFinished(sample: FinishedSample): FinishedSample {
  return {
    finishedPaintMs: Math.ceil(sample.finishedPaintMs * paintFactor),
    cls: sample.cls + clsMargin,
    document: sample.document + byteMargin,
    css: sample.css + byteMargin,
    font: sample.font + byteMargin,
  }
}

export function budgetForTour(sample: TourSample): TourSample {
  return {
    cls: sample.cls + clsMargin,
    script: sample.script + byteMargin,
    lazy: sample.lazy + byteMargin,
  }
}

type Budgets = {
  finished: Record<PagePath, FinishedSample>
  tour: Record<PagePath, TourSample>
}

/** The previous (tight) limits, kept to report against. Not a gate. */
export const tightBudgets: Budgets = {
  finished: {
    "/": budgetForFinished(firstMeasurement.finished["/"]),
    "/pl/": budgetForFinished(firstMeasurement.finished["/pl/"]),
  },
  tour: {
    "/": budgetForTour(firstMeasurement.tour["/"]),
    "/pl/": budgetForTour(firstMeasurement.tour["/pl/"]),
  },
}

function finishedWithHeadroom(tight: FinishedSample): FinishedSample {
  return {
    ...tight,
    document: withHeadroom(tight.document),
    css: withHeadroom(tight.css),
    font: withHeadroom(tight.font),
  }
}

function tourWithHeadroom(tight: TourSample): TourSample {
  return { ...tight, script: withHeadroom(tight.script), lazy: withHeadroom(tight.lazy) }
}

/** The hard limits. Bytes carry headroom; paint and layout shift are the tight values. */
export const budgets: Budgets = {
  finished: {
    "/": finishedWithHeadroom(tightBudgets.finished["/"]),
    "/pl/": finishedWithHeadroom(tightBudgets.finished["/pl/"]),
  },
  tour: {
    "/": tourWithHeadroom(tightBudgets.tour["/"]),
    "/pl/": tourWithHeadroom(tightBudgets.tour["/pl/"]),
  },
}

export type ByteMetric = "document" | "css" | "font" | "script" | "lazy"

export type ByteReading = {
  state: PageState
  path: PagePath
  metric: ByteMetric
  measured: number
  previous: number
  limit: number
  /** Measured as a share of the previous limit, minus 100. Negative while under it. */
  headroomPercent: number
  aboveTight: boolean
}

/** One reading per budgeted byte metric of a sample. */
export function byteReadings(sample: Sample): ByteReading[] {
  const metrics: ByteMetric[] =
    sample.state === "finished" ? ["document", "css", "font"] : ["script", "lazy"]
  const zero = { document: 0, css: 0, font: 0, script: 0, lazy: 0 }
  const tight: Record<ByteMetric, number> = {
    ...zero,
    ...(sample.state === "finished" ? tightBudgets.finished : tightBudgets.tour)[sample.path],
  }
  const hard: Record<ByteMetric, number> = {
    ...zero,
    ...(sample.state === "finished" ? budgets.finished : budgets.tour)[sample.path],
  }
  return metrics.map((metric) => {
    const measured = sample.bytes[metric]
    return {
      state: sample.state,
      path: sample.path,
      metric,
      measured,
      previous: tight[metric],
      limit: hard[metric],
      headroomPercent: ((hard[metric] - measured) / hard[metric]) * 100,
      aboveTight: measured > tight[metric],
    }
  })
}

/** GitHub Actions `::warning::` lines for byte metrics above their previous (tight) limit. */
export function byteWarnings(samples: Sample[]): string[] {
  return samples
    .flatMap(byteReadings)
    .filter((reading) => reading.aboveTight)
    .map(
      (reading) =>
        `::warning title=Byte budget (${reading.state} ${reading.path})::${metricLabel[reading.metric]} is ${reading.measured} B, above the previous limit of ${reading.previous} B (new limit ${reading.limit} B).`
    )
}

export function kindOf(resourceType: string): ResourceKind {
  switch (resourceType) {
    case "document":
      return "document"
    case "stylesheet":
      return "css"
    case "font":
      return "font"
    case "script":
      return "script"
    default:
      return "other"
  }
}

export type ByteTotals = Record<ResourceKind, number> & {
  /** The tour's transfers that began at or after `load`; they are in no other total. */
  lazy: number
}

export type Transfer = {
  /** Asked for at or after the `load` event (tour only): counted as `lazy`, not by its type. */
  lazy?: boolean
  url: string
  resourceType: string
  transferSize: number
  encodedBodySize: number
  headerDelayMs: number
}

export type TimedEntry = {
  /** When the request started, ms from navigation start. */
  startMs?: number
  url: string
  transferSize: number
  encodedBodySize: number
  headerDelayMs: number
}

export type SeenResponse = {
  url: string
  resourceType: string
  status: number
}

export type RawMeasurement = {
  finishedPaintMs: number
  cls: number
  fcpMs: number | null
  lcpMs: number | null
  navigation: TimedEntry
  /** The navigation's `loadEventStart`, ms from navigation start. */
  loadStartMs?: number
  resources: TimedEntry[]
  responses: SeenResponse[]
}

export type Sample = {
  state: PageState
  path: PagePath
  finishedPaintMs: number
  cls: number
  fcpMs: number | null
  lcpMs: number | null
  bytes: ByteTotals
  transfers: Transfer[]
  notes: string[]
  gaps: string[]
}

export type Overage = {
  state: PageState
  path: PagePath
  metric: BudgetMetric
  measured: number
  budget: number
}

export function totalBytes(transfers: Transfer[]): ByteTotals {
  const totals: ByteTotals = { document: 0, css: 0, font: 0, script: 0, other: 0, lazy: 0 }
  for (const transfer of transfers) {
    if (transfer.lazy) totals.lazy += transfer.transferSize
    else totals[kindOf(transfer.resourceType)] += transfer.transferSize
  }
  return totals
}

export function assemble(path: PagePath, raw: RawMeasurement, state: PageState): Sample {
  const gaps: string[] = []
  const notes: string[] = []
  const where = `${state} ${path}`
  const transfers: Transfer[] = [
    {
      url: raw.navigation.url,
      resourceType: "document",
      transferSize: raw.navigation.transferSize,
      encodedBodySize: raw.navigation.encodedBodySize,
      headerDelayMs: raw.navigation.headerDelayMs,
    },
  ]
  if (raw.navigation.transferSize <= 0) {
    gaps.push(`${where} document transferSize is ${raw.navigation.transferSize}`)
  }

  /** Asked for once the page had loaded: the tour's lazy chunk, budgeted on its own. */
  const lateOnTour = (entry: TimedEntry) =>
    state === "tour" &&
    raw.loadStartMs !== undefined &&
    entry.startMs !== undefined &&
    entry.startMs >= raw.loadStartMs
  const pending = raw.resources.map((entry) => ({ ...entry, used: false }))
  for (const response of raw.responses) {
    if (response.url === "about:blank") continue
    if (response.status >= 300 && response.status < 400) continue
    if (response.status !== 200) {
      gaps.push(`${where} ${response.resourceType} ${response.url} status ${response.status}`)
      continue
    }
    if (response.resourceType === "document") continue

    const match = pending.find((entry) => !entry.used && entry.url === response.url)
    if (!match) {
      const counted = transfers.some((transfer) => transfer.url === response.url)
      if (counted) notes.push(`${where} duplicate response, counted once: ${response.url}`)
      else gaps.push(`${where} has no resource timing for ${response.resourceType} ${response.url}`)
      continue
    }
    match.used = true
    transfers.push({
      lazy: lateOnTour(match),
      url: response.url,
      resourceType: response.resourceType,
      transferSize: match.transferSize,
      encodedBodySize: match.encodedBodySize,
      headerDelayMs: match.headerDelayMs,
    })
  }

  for (const entry of pending) {
    if (entry.used) continue
    gaps.push(`${where} resource timing had no response: ${entry.url}`)
    transfers.push({
      lazy: lateOnTour(entry),
      url: entry.url,
      resourceType: "other",
      transferSize: entry.transferSize,
      encodedBodySize: entry.encodedBodySize,
      headerDelayMs: entry.headerDelayMs,
    })
  }

  const bytes = totalBytes(transfers)
  if (bytes.document <= 0) gaps.push(`${where} transferred no document`)
  if (bytes.css <= 0) gaps.push(`${where} transferred no CSS`)
  if (bytes.font <= 0) gaps.push(`${where} transferred no font`)
  if (state === "tour" && bytes.script <= 0) gaps.push(`${where} transferred no script`)

  return {
    state,
    path,
    finishedPaintMs: raw.finishedPaintMs,
    cls: raw.cls,
    fcpMs: raw.fcpMs,
    lcpMs: raw.lcpMs,
    bytes,
    transfers,
    notes,
    gaps,
  }
}

/** A cold transfer that returns faster than the throttle did not see the throttle. */
export function throttlingGaps(sample: Sample, latencyMs: number): string[] {
  const minimum = latencyMs * 0.9
  return sample.transfers
    .filter((transfer) => transfer.transferSize > 0 && transfer.headerDelayMs < minimum)
    .map(
      (transfer) =>
        `${sample.state} ${sample.path} ${kindOf(transfer.resourceType)} ${transfer.url} header delay ${transfer.headerDelayMs.toFixed(0)} ms, throttle is ${latencyMs} ms`
    )
}

const metricLabel: Record<BudgetMetric, string> = {
  finishedPaintMs: "Finished paint",
  cls: "Layout shift",
  document: "Document",
  css: "CSS",
  font: "Font",
  script: "Script",
  lazy: "After load",
}

/** Ignores a millionth, which is binary dust, not a looser budget. */
function exceeds(measured: number, budget: number): boolean {
  return measured - budget > 1e-6
}

export function overages(sample: Sample): Overage[] {
  const found: Overage[] = []
  const add = (metric: BudgetMetric, measured: number, limit: number) => {
    if (!exceeds(measured, limit)) return
    found.push({
      state: sample.state,
      path: sample.path,
      metric,
      measured,
      budget: limit,
    })
  }
  if (sample.state === "finished") {
    const budget = budgets.finished[sample.path]
    add("finishedPaintMs", sample.finishedPaintMs, budget.finishedPaintMs)
    add("cls", sample.cls, budget.cls)
    add("document", sample.bytes.document, budget.document)
    add("css", sample.bytes.css, budget.css)
    add("font", sample.bytes.font, budget.font)
    return found
  }
  const budget = budgets.tour[sample.path]
  add("cls", sample.cls, budget.cls)
  add("script", sample.bytes.script, budget.script)
  add("lazy", sample.bytes.lazy, budget.lazy)
  return found
}

function formatMetric(metric: BudgetMetric, value: number): string {
  if (metric === "finishedPaintMs") return `${value.toFixed(1)} ms`
  if (metric === "cls") return value.toFixed(4)
  return `${value} B`
}

function formatOptionalMs(value: number | null): string {
  return value === null ? "none" : `${value.toFixed(1)} ms`
}

function urlPath(url: string): string {
  try {
    const parsed = new URL(url)
    return `${parsed.pathname}${parsed.search}`
  } catch {
    return url
  }
}

export function verdict(samples: Sample[]): string {
  if (samples.length === 0) return "no measurement"
  const gapCount = samples.reduce((count, sample) => count + sample.gaps.length, 0)
  if (gapCount > 0) return "measurement incomplete"
  const over = samples.reduce((count, sample) => count + overages(sample).length, 0)
  if (over > 0) return "over budget"
  return "within budget"
}

function tableRows(sample: Sample): string[] {
  const row = (label: string, measured: string, budget: string) =>
    `| \`${sample.path}\` | ${label} | ${measured} | ${budget} |`
  const lines: string[] = []
  if (sample.state === "finished") {
    const budget = budgets.finished[sample.path]
    lines.push(
      row(
        "Finished paint",
        formatMetric("finishedPaintMs", sample.finishedPaintMs),
        formatMetric("finishedPaintMs", budget.finishedPaintMs)
      ),
      row("Layout shift", formatMetric("cls", sample.cls), formatMetric("cls", budget.cls)),
      row("Document", `${sample.bytes.document} B`, `${budget.document} B`),
      row("CSS", `${sample.bytes.css} B`, `${budget.css} B`),
      row("Font", `${sample.bytes.font} B`, `${budget.font} B`),
      row("Script", `${sample.bytes.script} B`, "reported")
    )
  } else {
    const budget = budgets.tour[sample.path]
    lines.push(
      row("Layout shift", formatMetric("cls", sample.cls), formatMetric("cls", budget.cls)),
      row("Script, before load", `${sample.bytes.script} B`, `${budget.script} B`),
      row("Fetched after load (script and styles)", `${sample.bytes.lazy} B`, `${budget.lazy} B`),
      row("Paint", formatMetric("finishedPaintMs", sample.finishedPaintMs), "reported"),
      row("Document", `${sample.bytes.document} B`, "reported"),
      row("CSS", `${sample.bytes.css} B`, "reported"),
      row("Font", `${sample.bytes.font} B`, "reported")
    )
  }
  lines.push(
    row("First contentful paint", formatOptionalMs(sample.fcpMs), "reported"),
    row("Largest contentful paint", formatOptionalMs(sample.lcpMs), "reported"),
    row("Other", `${sample.bytes.other} B`, "reported")
  )
  return lines
}

function stateSection(
  title: string,
  prose: string[],
  state: PageState,
  samples: Sample[]
): string[] {
  const lines = [`### ${title}`, "", ...prose, ""]
  const own = samples.filter((sample) => sample.state === state)
  if (own.length === 0) {
    lines.push("No page was measured.", "")
    return lines
  }
  lines.push("| Page | Metric | Measured | Budget |", "| --- | --- | ---: | ---: |")
  for (const sample of own) lines.push(...tableRows(sample))
  lines.push("")
  return lines
}

function headroomSection(samples: Sample[]): string[] {
  const lines = [
    "### Byte headroom",
    "",
    `Each byte limit is the previous (tight) limit plus ${byteHeadroom * 100}%. A metric above its previous limit is a warning, not a failure.`,
    "",
    "| Page | State | Metric | Measured | Previous limit | New limit | Headroom left |",
    "| --- | --- | --- | ---: | ---: | ---: | ---: |",
  ]
  for (const reading of samples.flatMap(byteReadings)) {
    lines.push(
      `| \`${reading.path}\` | ${reading.state} | ${metricLabel[reading.metric]} | ${reading.measured} B | ${reading.previous} B | ${reading.limit} B | ${reading.headroomPercent.toFixed(1)}%${reading.aboveTight ? " (above previous limit)" : ""} |`
    )
  }
  lines.push("")
  return lines
}

export function formatSummary(samples: Sample[]): string {
  const lines = [
    "### Performance budget",
    "",
    `Result: ${verdict(samples)}.`,
    "",
    "Chromium, cold load, cache disabled, JavaScript left on. The profile is Lighthouse 12.8.2 mid-tier mobile (Moto G Power) with DevTools throttling applied in the browser.",
    "",
    `- Device: Moto G Power (2022), ${phoneProfile.viewport.width}×${phoneProfile.viewport.height}, device scale ${phoneProfile.deviceScaleFactor}.`,
    `- Network: ${phoneProfile.latencyMs} ms latency, ${phoneProfile.downloadThroughputBytesPerSecond} B/s down, ${phoneProfile.uploadThroughputBytesPerSecond} B/s up.`,
    `- CPU: ${phoneProfile.cpuSlowdown}× the host.`,
    "",
    "Bytes are Resource Timing transferSize (response headers plus the encoded body) from astro preview. Inline CSS and the theme script travel inside the document. Layout shift ignores shifts with recent input.",
    "",
    ...stateSection(
      "Finished page",
      [
        "Reduced motion. This is the page the server rendered.",
        "",
        "Finished paint is the time from navigation start until the upright Recursive Variable face has loaded and two frames have been painted. Layout shift is the cumulative shift up to that moment.",
        "",
        `Budgets were set from the first measurement on ${measuredOn}: finished paint ×${paintFactor}, layout shift +${clsMargin}, each of document, CSS and font +${byteMargin} B. Script bytes are reported, not budgeted.`,
      ],
      "finished",
      samples
    ),
    ...stateSection(
      "Tour",
      [
        'Motion allowed. Layout shift and paint are read after the html element has `data-tour="on"` and the first scene is on show: the stage\'s `data-scene` is `0` and the equation is visible, then two frames. Paint is that moment. It is reported, not budgeted.',
        "",
        `Budgets were set from the first measurement on ${measuredOn}: layout shift +${clsMargin}, script +${byteMargin} B.`,
      ],
      "tour",
      samples
    ),
  ]

  if (samples.length === 0) return lines.join("\n")

  const readings = samples.map((sample) => ({
    state: sample.state,
    path: sample.path,
    finishedPaintMs: sample.finishedPaintMs,
    cls: sample.cls,
    document: sample.bytes.document,
    css: sample.bytes.css,
    font: sample.bytes.font,
    script: sample.bytes.script,
    lazy: sample.bytes.lazy,
    fcpMs: sample.fcpMs,
    lcpMs: sample.lcpMs,
    other: sample.bytes.other,
  }))
  lines.push(...headroomSection(samples))
  lines.push("```json", JSON.stringify(readings, null, 2), "```", "")

  for (const sample of samples) {
    const problems = overages(sample)
    if (problems.length > 0) {
      lines.push(`Over \`${sample.state} ${sample.path}\`:`)
      for (const problem of problems) {
        lines.push(
          `- ${metricLabel[problem.metric]} measured ${formatMetric(problem.metric, problem.measured)}, budget ${formatMetric(problem.metric, problem.budget)}.`
        )
      }
      lines.push("")
    }
    if (sample.gaps.length > 0) {
      lines.push(`Incomplete \`${sample.state} ${sample.path}\`:`)
      for (const gap of sample.gaps) lines.push(`- ${gap}`)
      lines.push("")
    }
    if (sample.notes.length > 0) {
      lines.push(`Notes \`${sample.state} ${sample.path}\`:`)
      for (const note of sample.notes) lines.push(`- ${note}`)
      lines.push("")
    }
    lines.push(`Transfers \`${sample.state} ${sample.path}\`:`, "")
    lines.push(
      "| Resource | Type | Transferred | Encoded body | Header delay |",
      "| --- | --- | ---: | ---: | ---: |"
    )
    for (const transfer of sample.transfers) {
      lines.push(
        `| \`${urlPath(transfer.url)}\` | ${kindOf(transfer.resourceType)} | ${transfer.transferSize} B | ${transfer.encodedBodySize} B | ${transfer.headerDelayMs.toFixed(0)} ms |`
      )
    }
    lines.push("")
  }

  return lines.join("\n")
}
