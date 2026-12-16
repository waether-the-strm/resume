// The way back (#291, ADR 0015). The CV's link to the start leads to `/`, which in production is
// the cover. A browser that holds an invitation is sent from there to the tester path; a key the
// gate refused comes back to `/#closed`, which forgets what the browser remembered, so there is
// no loop. A visitor without an invitation is not affected.
//
// Pure: storage, location and history are passed in. The page inlines this function's source
// (components/WayBack.astro), so it must stay self-contained: no imports, no outer names, the
// two storage keys written out. way-back.test.ts keeps them equal to the ones the layer writes.

interface WayBackStorage {
  getItem(key: string): string | null
  removeItem(key: string): void
}

/** What the cover does before its first paint. Never throws. */
export function wayBack(
  storage: WayBackStorage,
  where: { hash: string; pathname: string; search: string; replace(url: string): void },
  history: { replaceState(state: unknown, title: string, url: string): void }
): void {
  try {
    if (where.hash === "#closed") {
      storage.removeItem("strm.testing.invite")
      storage.removeItem("strm.testing.on")
      history.replaceState(null, "", where.pathname + where.search)
      return
    }
    const query = storage.getItem("strm.testing.invite")
    if (query) where.replace("/t/?" + query)
  } catch {
    // Storage can be blocked. The cover is shown as it is.
  }
}
