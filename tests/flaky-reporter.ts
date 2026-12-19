// CI retries a failed test once (ADR 0023, amended): a test that fails now and then costs its own
// seconds again, not the whole suite. This reporter keeps such a test in sight: every test that
// passed only on its retry is named in the job summary, with the first line of what it failed on.
import { appendFileSync } from "node:fs"
import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter"

export interface Flaky {
  /** The spec file and line, as the list reporter prints them. */
  where: string
  title: string
  /** The first line of the failed attempt's error. */
  error: string
}

/** The summary's text. Empty when no test needed its retry, so nothing is written then. */
export function flakySummary(flaky: readonly Flaky[]): string {
  if (flaky.length === 0) return ""
  const rows = flaky.map((test) => `- \`${test.where}\` ${test.title}: ${test.error}`)
  return [
    `## Passed only on a retry: ${flaky.length}`,
    "",
    "Each of these failed once and passed when run again. The run is green; the test is not sound.",
    "",
    ...rows,
    "",
  ].join("\n")
}

const firstLine = (text: string | undefined): string =>
  // The error carries the terminal's colour codes.
  (text ?? "no message")
    .replace(/\u001b\[[0-9;]*m/g, "")
    .split("\n")[0]!
    .trim()

export default class FlakyReporter implements Reporter {
  private readonly failed = new Map<TestCase, string>()

  onTestEnd(test: TestCase, result: TestResult): void {
    if (result.status !== "passed" && result.status !== "skipped" && !this.failed.has(test))
      this.failed.set(test, firstLine(result.error?.message))
  }

  onEnd(): void {
    const flaky = [...this.failed]
      .filter(([test]) => test.outcome() === "flaky")
      .map(([test, error]) => ({
        where: `${test.location.file.split("/specs/").pop()}:${test.location.line}`,
        title: test.titlePath().slice(3).join(" › "),
        error,
      }))
    const text = flakySummary(flaky)
    if (text && process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${text}`)
  }

  printsToStdio(): boolean {
    return false
  }
}
