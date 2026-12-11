import { test } from "node:test"
import assert from "node:assert/strict"
import { handle, notFoundPages, type Env } from "./not-found.ts"

const origin = "https://strm.dev"

/** A fake ASSETS binding over a map of path to body. Anything else is a bare 404. */
function assets(files: Record<string, string>): Env & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    ASSETS: {
      async fetch(input) {
        const url = new URL(typeof input === "string" ? input : input.url)
        calls.push(url.pathname)
        const body = files[url.pathname]
        if (body === undefined) return new Response("Not found", { status: 404 })
        return new Response(body, {
          status: 200,
          headers: { "Content-Type": "text/html", "Cache-Control": "public, max-age=0" },
        })
      },
    },
  }
}

const built = { "/": "home", "/404": "page en", "/pl/404/": "page pl" }

test("an asset that exists is passed through untouched", async () => {
  const res = await handle(new Request(`${origin}/`), assets(built))
  assert.equal(res.status, 200)
  assert.equal(await res.text(), "home")
})

test("an unknown English path gets the English 404 page with status 404", async () => {
  const res = await handle(new Request(`${origin}/nope`), assets(built))
  assert.equal(res.status, 404)
  assert.equal(await res.text(), "page en")
  assert.equal(res.headers.get("content-type"), "text/html")
  assert.equal(res.headers.get("cache-control"), "no-store")
})

test("an unknown Polish path gets the Polish 404 page when it was built", async () => {
  const res = await handle(new Request(`${origin}/pl/nope`), assets(built))
  assert.equal(res.status, 404)
  assert.equal(await res.text(), "page pl")
})

test("without a Polish 404 page, a Polish path falls back to the English one", async () => {
  const res = await handle(new Request(`${origin}/pl/nope`), assets({ "/404": "page en" }))
  assert.equal(res.status, 404)
  assert.equal(await res.text(), "page en")
})

test("HEAD gets the status and headers without a body", async () => {
  const res = await handle(new Request(`${origin}/nope`, { method: "HEAD" }), assets(built))
  assert.equal(res.status, 404)
  assert.equal(await res.text(), "")
})

test("with no 404 page at all, the answer is still a 404", async () => {
  const res = await handle(new Request(`${origin}/nope`), assets({}))
  assert.equal(res.status, 404)
})

test("the nearest page is chosen by the first segment only", () => {
  assert.deepEqual(notFoundPages("/nope"), ["/404"])
  assert.deepEqual(notFoundPages("/en/nope"), ["/404"])
  assert.deepEqual(notFoundPages("/pl"), ["/pl/404/", "/404"])
  assert.deepEqual(notFoundPages("/pl/a/b"), ["/pl/404/", "/404"])
  assert.deepEqual(notFoundPages("/plx/nope"), ["/404"])
})
