import base from "/home/user/resume/tests/playwright.config.ts"
export default {
  ...base,
  testDir: "/home/user/resume/tests/specs",
  use: { ...base.use, launchOptions: { executablePath: "/opt/pw-browsers/chromium" } },
}
