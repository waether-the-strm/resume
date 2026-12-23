import { defineConfig, devices } from "@playwright/test"
import { phoneProfile } from "./perf-budget.ts"

// The suite hits the built site. `astro preview` defaults to 4321, which other work on this
// machine uses, so the static server stays on 4333. E2E_PORT moves it when that port is taken.
const host = "127.0.0.1"
const port = Number(process.env.E2E_PORT ?? 4333)

export default defineConfig({
  testDir: "./specs",
  // Joins the per-test rest files (workers write in parallel) into one measurement for the
  // job summary. Without it the scenario G evidence never leaves test-results/rest/.
  globalTeardown: "./global-teardown.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // In CI a failed test is run once more, alone: a test that fails now and then costs its own
  // seconds again and not the whole suite (ADR 0023, amended). `flaky-reporter.ts` names every
  // test that needed it in the job summary. Locally a failure is a failure at once.
  retries: process.env.CI ? 1 : 0,
  // Unset, Playwright takes half the cores. The self-hosted runner sets it to fit its CPU share.
  ...(process.env.E2E_WORKERS ? { workers: Number(process.env.E2E_WORKERS) } : {}),
  reporter: process.env.CI
    ? [
        ["github"],
        ["list"],
        // One job writes the HTML report itself; several write blobs that CI merges into one.
        process.env.E2E_SHARDED ? ["blob"] : ["html", { open: "never" }],
        ["./flaky-reporter.ts"],
      ]
    : [["list"]],
  use: {
    baseURL: `http://${host}:${port}`,
    trace: "retain-on-failure",
    // The specs here check the finished page: what the server renders, and what a reader who
    // asks for reduced motion keeps. With motion allowed the tour takes the page over; its
    // specs opt back in with `test.use({ contextOptions: { reducedMotion: "no-preference" } })`.
    contextOptions: { reducedMotion: "reduce" },
    // The cover asks a visitor with reduced motion once whether to turn it on, and the page waits
    // behind it (#520). Here it has been answered; `motion-notice.spec.ts` clears this.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://${host}:${port}`,
          localStorage: [{ name: "strm-motion-asked", value: "1" }],
        },
      ],
    },
  },
  projects: [
    {
      name: "chromium",
      testIgnore: ["**/perf-budget.spec.ts", "**/scenarios-g.spec.ts"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // The live-scroll walks. They are their own project so the rest of the suite is not
      // the thing that takes the time: one language, and still most of the job.
      name: "scenarios-g",
      testMatch: "**/scenarios-g.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // A timed cold load. It starts after the other projects so those browsers are gone.
      name: "performance",
      testMatch: "**/perf-budget.spec.ts",
      // A measurement: a second try would report a warm machine.
      retries: 0,
      dependencies: ["chromium", "scenarios-g"],
      use: {
        viewport: phoneProfile.viewport,
        screen: phoneProfile.viewport,
        deviceScaleFactor: phoneProfile.deviceScaleFactor,
        isMobile: true,
        hasTouch: true,
        userAgent: phoneProfile.userAgent,
        defaultBrowserType: "chromium",
      },
    },
  ],
  webServer: {
    // Astro's static preview drops Vite plugins, so this wraps it and answers
    // POST /api/telemetry with the same handler the Worker uses.
    command: `node --experimental-strip-types ../apps/site/preview-with-telemetry.mjs --host ${host} --port ${port}`,
    url: `http://${host}:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
