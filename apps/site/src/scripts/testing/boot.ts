// Starts the temporary testing layer on the home page, and only when the address asks
// for it, or this browser already did. The page copies that localStorage flag into
// sessionStorage before this module runs, so this file does not read localStorage.
// Without that, this is the whole cost: no layer, no styles, no requests. Without
// JavaScript the server HTML is unchanged.

import { browserMemory, testingActive } from "./active.ts"

function boot(): void {
  if (typeof document === "undefined") return
  if (!document.querySelector("main")) return
  if (document.documentElement.dataset.testingBoot === "1") return
  const memory = browserMemory()
  if (!testingActive(location.search, memory)) return
  document.documentElement.dataset.testingBoot = "1"
  void import("./start.ts").then(({ start }) => start(memory))
}

boot()
