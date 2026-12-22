import assert from "node:assert/strict"
import { test } from "node:test"
import {
  TRAFFIC_EVENTS,
  TRAFFIC_PATH,
  isUnreported,
  parseReport,
  reduceAddress,
  referrerOrigin,
} from "../lib/traffic.ts"
import {
  UMAMI_HOSTNAME,
  UMAMI_SEND,
  handleTraffic,
  shortenAddress,
  umamiPayload,
  type TrafficEnv,
} from "./traffic.ts"

const WEBSITE = "00000000-0000-4000-8000-000000000000"
const ENV: TrafficEnv = { UMAMI_WEBSITE: WEBSITE }
const AGENT = "Mozilla/5.0 (Macintosh) Test"

interface Sent {
  url: string
  init: RequestInit
}

/** A request to the endpoint on a host, with the headers a browser and Cloudflare would add. */
function post(
  body: unknown,
  { host = "strm.dev", headers = {} as Record<string, string> } = {}
): Request {
  return new Request(`https://${host}${TRAFFIC_PATH}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: `https://${host}`,
      "user-agent": AGENT,
      "cf-connecting-ip": "203.0.113.57",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  })
}

/** Runs the handler with a fake fetch; returns the status and what was forwarded. */
async function run(request: Request, env: TrafficEnv = ENV) {
  const sent: Sent[] = []
  const waits: Promise<unknown>[] = []
  const response = await handleTraffic(request, env, {
    fetch: async (url, init) => {
      sent.push({ url, init })
      return new Response(JSON.stringify({ cache: "a-token" }), { status: 200 })
    },
    waitUntil: (p) => void waits.push(p),
    hits: new Map(),
  })
  await Promise.all(waits)
  return { status: response.status, sent }
}

const VIEW = {
  url: "/cv/?utm_source=linkedin&utm_campaign=premiere&fbclid=abc",
  referrer: "https://www.linkedin.com",
  title: "Jan Mirecki · CV",
  language: "en-GB",
  screen: "1440x900",
}

test("the payload: Umami's shape, website and hostname set by the Worker", async () => {
  const { status, sent } = await run(post(VIEW))
  assert.equal(status, 204)
  assert.equal(sent.length, 1)
  assert.equal(sent[0]!.url, UMAMI_SEND)
  assert.deepEqual(JSON.parse(String(sent[0]!.init.body)), {
    type: "event",
    payload: {
      website: WEBSITE,
      hostname: UMAMI_HOSTNAME,
      url: "/cv/?utm_source=linkedin&utm_campaign=premiere",
      referrer: "https://www.linkedin.com",
      title: "Jan Mirecki · CV",
      language: "en-GB",
      screen: "1440x900",
      ip: "203.0.113.0",
    },
  })
  const headers = new Headers(sent[0]!.init.headers)
  assert.equal(headers.get("user-agent"), AGENT)
  // The address goes in the payload; Umami ignores a forwarded header from a Worker.
  assert.equal(headers.get("x-forwarded-for"), null)
  assert.equal(headers.get("cookie"), null)
  // A named event carries its name.
  const named = umamiPayload({ url: "/", name: "game-start" }, WEBSITE)
  assert.deepEqual(named.payload, {
    website: WEBSITE,
    hostname: UMAMI_HOSTNAME,
    url: "/",
    referrer: "",
    name: "game-start",
  })
})

test("1. only from production, and only with a website id", async () => {
  for (const host of ["preview-1.strm-dev.workers.dev", "localhost:4321", "127.0.0.1"]) {
    const { status, sent } = await run(post(VIEW, { host }))
    assert.equal(status, 204, host)
    assert.equal(sent.length, 0, host)
  }
  assert.equal((await run(post(VIEW), {})).sent.length, 0)
  assert.equal((await run(post(VIEW), { UMAMI_WEBSITE: " " })).sent.length, 0)
})

test("2. not for a visitor who asks not to be tracked", async () => {
  for (const headers of [{ "sec-gpc": "1" }, { dnt: "1" }]) {
    const { status, sent } = await run(post(VIEW, { headers }))
    assert.equal(status, 204)
    assert.equal(sent.length, 0)
  }
})

test("3. never from the private part or the tester path", async () => {
  for (const url of ["/_/usage/", "/_", "/_feedback-review", "/t", "/t/?k=AB2CD3", "/t/x"]) {
    assert.equal(isUnreported(new URL(url, "https://strm.dev").pathname), true, url)
    const { status, sent } = await run(post({ ...VIEW, url }))
    assert.equal(status, 400, url)
    assert.equal(sent.length, 0, url)
  }
  assert.equal(isUnreported("/tools/"), false)
  assert.equal(isUnreported("/cv/"), false)
})

test("4. the address: the path and the five utm values, cut; nothing else, no hash", () => {
  assert.equal(
    reduceAddress("/cv/?k=SECRET&utm_term=a&utm_source=x&utm_medium=m&utm_content=c#top"),
    "/cv/?utm_source=x&utm_medium=m&utm_content=c&utm_term=a"
  )
  assert.equal(reduceAddress("/?utm_source=" + "s".repeat(300)), `/?utm_source=${"s".repeat(80)}`)
  assert.equal(reduceAddress("/pl/?q=1"), "/pl/")
  assert.equal(reduceAddress("/t/?k=AB2CD3"), null)
  // The Worker reduces again, whatever the page sent; an absolute address is not a path.
  assert.equal(parseReport({ url: "/?gclid=1&utm_source=x" })?.url, "/?utm_source=x")
  assert.equal(parseReport({ url: "https://evil.example/" }), null)
  assert.equal(parseReport({ url: "//evil.example/" }), null)
})

test("5. the referrer: its origin only; the site's own is none", () => {
  assert.equal(
    referrerOrigin("https://news.ycombinator.com/item?id=1", "https://strm.dev"),
    "https://news.ycombinator.com"
  )
  assert.equal(referrerOrigin("https://strm.dev/cv/", "https://strm.dev"), undefined)
  assert.equal(referrerOrigin("", "https://strm.dev"), undefined)
  assert.equal(referrerOrigin("android-app://com.linkedin", "https://strm.dev"), undefined)
  assert.equal(parseReport({ url: "/", referrer: "https://a.example/path?x=1" }), null)
  assert.equal(parseReport({ url: "/", referrer: "https://strm.dev" })?.referrer, undefined)
})

test("6. the address that leaves is shortened: IPv4 to /24, IPv6 to its first 48 bits", async () => {
  assert.equal(shortenAddress("203.0.113.57"), "203.0.113.0")
  assert.equal(shortenAddress("2001:db8:85a3:8d3:1319:8a2e:370:7348"), "2001:db8:85a3::")
  assert.equal(shortenAddress("2001:0db8:0000::1"), "2001:db8:0::")
  assert.equal(shortenAddress("2001:db8::1"), "2001:db8:0::")
  assert.equal(shortenAddress("::1"), "0:0:0::")
  assert.equal(shortenAddress("999.1.1.1"), null)
  assert.equal(shortenAddress("local"), null)
  const { sent } = await run(
    post(VIEW, { headers: { "cf-connecting-ip": "2a02:a311:4000:1:2:3:4:5" } })
  )
  assert.equal(JSON.parse(String(sent[0]!.init.body)).payload.ip, "2a02:a311:4000::")
  assert.equal(new Headers(sent[0]!.init.headers).get("x-forwarded-for"), null)
  // With no address or no user agent, nothing leaves.
  assert.equal((await run(post(VIEW, { headers: { "user-agent": "" } }))).sent.length, 0)
})

test("7. a fixed shape: an unknown field, a bad value or another origin is refused", async () => {
  for (const body of [
    { ...VIEW, website: "someone-else" },
    { ...VIEW, hostname: "evil.example" },
    { ...VIEW, extra: 1 },
    { ...VIEW, screen: "big" },
    { ...VIEW, language: "en GB; drop" },
    { ...VIEW, name: "signup" },
    [VIEW],
    "not json",
  ]) {
    const { status, sent } = await run(post(body))
    assert.equal(status, 400, JSON.stringify(body))
    assert.equal(sent.length, 0)
  }
  const other = await run(post(VIEW, { headers: { origin: "https://evil.example" } }))
  assert.equal(other.status, 403)
  assert.equal(other.sent.length, 0)
  assert.equal(
    (await handleTraffic(new Request(`https://strm.dev${TRAFFIC_PATH}`), ENV)).status,
    405
  )
  // The title is cleaned and cut.
  assert.equal(
    parseReport({ url: "/", title: `a\u0000\n  b${"c".repeat(300)}` })?.title?.length,
    120
  )
})

test("the event list: three names, each accepted", async () => {
  assert.deepEqual([...TRAFFIC_EVENTS], ["game-start", "contact", "cv-download"])
  for (const name of TRAFFIC_EVENTS) {
    const { sent } = await run(post({ url: "/", name }))
    assert.equal(JSON.parse(String(sent[0]!.init.body)).payload.name, name)
  }
})

test("8. Umami failing never reaches the page: 204, and the answer does not wait", async () => {
  const waits: Promise<unknown>[] = []
  let resolve: () => void = () => undefined
  const response = await handleTraffic(post(VIEW), ENV, {
    fetch: () =>
      new Promise((_, reject) => {
        resolve = () => reject(new Error("down"))
      }),
    waitUntil: (p) => void waits.push(p),
    hits: new Map(),
  })
  assert.equal(response.status, 204)
  resolve()
  await Promise.all(waits)
})

test("the rate limit: per address, under a key of its own", async () => {
  const keys: string[] = []
  const env: TrafficEnv = {
    ...ENV,
    USAGE_LIMIT: {
      limit: async ({ key }) => {
        keys.push(key)
        return { success: false }
      },
    },
  }
  const { status, sent } = await run(post(VIEW), env)
  assert.equal(status, 429)
  assert.equal(sent.length, 0)
  assert.deepEqual(keys, ["page:203.0.113.57"])
})

test("the cover announces the game's start by the signal's own name", async () => {
  const { readFileSync } = await import("node:fs")
  const { TRAFFIC_SIGNAL } = await import("../lib/traffic.ts")
  const cover = readFileSync(new URL("../scripts/cover.ts", import.meta.url), "utf8")
  assert.ok(cover.includes(`new CustomEvent("${TRAFFIC_SIGNAL}", { detail: "game-start" })`))
})
