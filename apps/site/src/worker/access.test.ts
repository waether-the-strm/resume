import assert from "node:assert/strict"
import { test } from "node:test"
import { KEYS_TTL_MS, verifyAccess, type AccessEnv, type KeyCache } from "./access.ts"
import { authorize } from "./feedback-auth.ts"
import { handlePrivate, type PrivateEnv } from "./private.ts"

const TEAM = "strm.cloudflareaccess.com"
const AUD = "aud-tag-1234"
const EMAIL = "jan@example.com"
const NOW = Date.UTC(2026, 11, 19, 12)
const ENV: AccessEnv = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ACCESS_EMAIL: EMAIL }

const pair = await crypto.subtle.generateKey(
  {
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256",
  },
  true,
  ["sign", "verify"]
)
const other = await crypto.subtle.generateKey(
  {
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256",
  },
  true,
  ["sign", "verify"]
)
const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1" }
const fetchKeys = async (url: string) => {
  assert.equal(url, `https://${TEAM}/cdn-cgi/access/certs`)
  return [jwk]
}
const options = { fetchKeys, now: () => NOW, cache: new Map() as KeyCache }

const b64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "")
const part = (value: unknown) => b64url(new TextEncoder().encode(JSON.stringify(value)))

async function token(
  claims: Record<string, unknown> = {},
  { key = pair.privateKey, kid = "k1", alg = "RS256" } = {}
): Promise<string> {
  const head = part({ alg, kid, typ: "JWT" })
  const body = part({
    iss: `https://${TEAM}`,
    aud: [AUD],
    email: EMAIL,
    iat: NOW / 1000 - 10,
    exp: NOW / 1000 + 3600,
    ...claims,
  })
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(`${head}.${body}`)
  )
  return `${head}.${body}.${b64url(new Uint8Array(signature))}`
}

const request = (jwt?: string, path = "/_/") =>
  new Request(`https://strm.dev${path}`, {
    headers: jwt ? { "cf-access-jwt-assertion": jwt } : {},
  })

test("a token Access signed for Jan opens the gate", async () => {
  const identity = await verifyAccess(request(await token()), ENV, options)
  assert.deepEqual(identity, { email: EMAIL })
  // The address is compared without case.
  const upper = await verifyAccess(request(await token({ email: "Jan@Example.com" })), ENV, options)
  assert.ok(upper)
})

test("anything else is refused", async () => {
  const cases: Array<[string, string | undefined]> = [
    ["no token", undefined],
    ["not a token", "abc"],
    ["another person", await token({ email: "someone@example.com" })],
    ["another application", await token({ aud: ["other"] })],
    ["another team", await token({ iss: "https://evil.cloudflareaccess.com" })],
    ["expired", await token({ exp: NOW / 1000 - 1 })],
    ["not yet valid", await token({ nbf: NOW / 1000 + 3600 })],
    ["signed by another key", await token({}, { key: other.privateKey })],
    ["an unknown key id", await token({}, { kid: "k2" })],
    ["another algorithm", await token({}, { alg: "none" })],
  ]
  for (const [name, jwt] of cases) {
    assert.equal(await verifyAccess(request(jwt), ENV, options), null, name)
  }
  // A token whose payload was changed after signing.
  const [h, , s] = (await token()).split(".")
  const forged = `${h}.${part({ iss: `https://${TEAM}`, aud: [AUD], email: EMAIL, exp: NOW / 1000 + 9 })}.${s}`
  assert.equal(await verifyAccess(request(forged), ENV, options), null, "forged")
})

test("a half-done setup lets nobody in", async () => {
  const jwt = await token()
  for (const missing of ["ACCESS_TEAM_DOMAIN", "ACCESS_AUD", "ACCESS_EMAIL"] as const) {
    const env = { ...ENV, [missing]: undefined }
    assert.equal(await verifyAccess(request(jwt), env, options), null, missing)
    const denied = await authorize(
      request(jwt),
      { ...env, FEEDBACK_PASSWORD: "pw" },
      {
        access: options,
      }
    )
    assert.equal(denied?.status, 403, missing)
  }
})

test("with Access configured the password no longer opens the gate", async () => {
  const basic = { authorization: `Basic ${btoa("jan:pw")}` }
  const withPassword = new Request("https://strm.dev/_/", { headers: basic })
  const env = { ...ENV, FEEDBACK_PASSWORD: "pw" }
  assert.equal((await authorize(withPassword, env, { access: options }))?.status, 403)
  assert.equal(await authorize(request(await token()), env, { access: options }), null)
  // Without Access (a preview), the password still works.
  assert.equal(await authorize(withPassword, { FEEDBACK_PASSWORD: "pw" }), null)
})

const PRODUCTION_FILES = new Set([
  "/_/lab/",
  "/_/lab/split-pill/",
  "/_/ui/",
  "/_/ui/primitives/",
  "/cv/",
])

/** The Worker's env in Access mode, with a production build's private pages. */
const PRIVATE_ENV: PrivateEnv = {
  ...ENV,
  FEEDBACK_PASSWORD: "pw",
  ASSETS: {
    async fetch(input: Request | string) {
      const path = new URL(typeof input === "string" ? input : input.url).pathname
      // A production build: the private pages exist only under /_/ (ADR 0025).
      return PRODUCTION_FILES.has(path)
        ? new Response(`<p>${path}</p>`, { headers: { "content-type": "text/html" } })
        : new Response("missing", { status: 404 })
    },
  },
}
/** The same env on a preview: no Access, the password. */
const { ACCESS_TEAM_DOMAIN: _t, ACCESS_AUD: _a, ACCESS_EMAIL: _e, ...PASSWORD_ENV } = PRIVATE_ENV
const PRIVATE_HEADERS = {
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
}

test("every address under /_/ gives an outsider the same answer, with the private headers", async () => {
  const paths = [
    "/_",
    "/_/",
    "/_/feedback",
    "/_/feedback/",
    "/_/api/feedback-list",
    "/_/api/invites",
    "/_/api/board/1",
    "/_/lab/",
    "/_/lab/split-pill/",
    "/_/ui/",
    "/_/ui/primitives/",
    "/_/work/",
    "/_/work/a-project/",
    "/_/nothing-here",
  ]
  for (const path of paths) {
    for (const [mode, env] of [
      ["access", PRIVATE_ENV],
      ["password", PASSWORD_ENV],
    ] as const) {
      const method = path === "/_/api/board/1" ? "DELETE" : "GET"
      const response = await handlePrivate(
        new Request(`https://strm.dev${path}`, { method }),
        env,
        {
          access: options,
        }
      )
      assert.equal(response.status, mode === "access" ? 403 : 401, `${mode} ${path}`)
      for (const [name, value] of Object.entries(PRIVATE_HEADERS)) {
        assert.equal(response.headers.get(name), value, `${mode} ${path} ${name}`)
      }
    }
  }
})

test("signed in, the panel, a private page and a miss all carry the private headers", async () => {
  const jwt = await token()
  const page = await handlePrivate(request(jwt, "/_/lab/split-pill/"), PRIVATE_ENV, {
    access: options,
  })
  assert.equal(page.status, 200)
  const miss = await handlePrivate(request(jwt, "/_/nothing-here"), PRIVATE_ENV, {
    access: options,
  })
  assert.equal(miss.status, 404)
  // No database in this env: the panel says so, after the gate.
  const panel = await handlePrivate(request(jwt, "/_/feedback/"), PRIVATE_ENV, { access: options })
  assert.equal(panel.status, 503)
  for (const response of [page, miss, panel]) {
    for (const [name, value] of Object.entries(PRIVATE_HEADERS)) {
      assert.equal(response.headers.get(name), value, name)
    }
  }
})

test("the keys are held for an hour, refetched for an unknown kid at most once a minute, and kept when a fetch fails", async () => {
  let fetches = 0
  let failing = false
  let clock = NOW
  const counted = {
    cache: new Map() as KeyCache,
    now: () => clock,
    fetchKeys: async () => {
      fetches += 1
      if (failing) throw new Error("down")
      return [jwk]
    },
  }
  const good = await token({ exp: NOW / 1000 + 4 * 3600 })
  const unknown = await token({}, { kid: "k9" })
  const check = (jwt: string) => verifyAccess(request(jwt), ENV, counted)

  assert.ok(await check(good))
  assert.ok(await check(good))
  assert.equal(fetches, 1, "held")

  clock += 61_000
  assert.equal(await check(unknown), null)
  assert.equal(fetches, 2, "an unknown kid refetches")
  assert.equal(await check(unknown), null)
  clock += 30_000
  assert.equal(await check(unknown), null)
  assert.equal(fetches, 2, "not again within the minute")

  clock = NOW + KEYS_TTL_MS + 120_000
  failing = true
  assert.ok(await check(good), "the old keys still check a good token while the fetch fails")
  assert.equal(fetches, 3)
  assert.ok(await check(good))
  assert.equal(fetches, 3, "a failed fetch is not retried within the minute")

  failing = false
  clock += 61_000
  assert.ok(await check(good))
  assert.equal(fetches, 4, "the hour is over: fetched again")
})

test("the team's domain is compared without case", async () => {
  const env = { ...ENV, ACCESS_TEAM_DOMAIN: "https://Strm.CloudflareAccess.com/" }
  assert.ok(await verifyAccess(request(await token()), env, options))
})

test("the index of /_/ is behind the gate and lists the feedback panel", async () => {
  const closed = await handlePrivate(request(), PRIVATE_ENV, { access: options })
  assert.equal(closed.status, 403)
  assert.equal(closed.headers.get("cache-control"), "private, no-store")
  const open = await handlePrivate(request(await token()), PRIVATE_ENV, { access: options })
  assert.equal(open.status, 200)
  assert.equal(open.headers.get("x-robots-tag"), "noindex, nofollow")
  assert.match(await open.text(), /href="\/_\/feedback\/"/)
})

test("the old panel address and the bare /_ redirect", async () => {
  const old = await handlePrivate(request(undefined, "/_feedback-review?persona=x"), PRIVATE_ENV)
  assert.equal(old.status, 301)
  assert.equal(old.headers.get("location"), "https://strm.dev/_/feedback/?persona=x")
  const bare = await handlePrivate(request(await token(), "/_"), PRIVATE_ENV, { access: options })
  assert.equal(bare.headers.get("location"), "https://strm.dev/_/")
})

test("signed in, the private pages are served from under /_/, and a missing one is a 404", async () => {
  const jwt = await token()
  for (const path of ["/_/lab/", "/_/lab/split-pill/", "/_/ui/", "/_/ui/primitives/"]) {
    const response = await handlePrivate(request(jwt, path), PRIVATE_ENV, { access: options })
    assert.equal(response.status, 200, path)
    assert.equal(await response.text(), `<p>${path}</p>`, path)
  }
  // No project page is built yet: /_/work/ is a private 404, like any other miss.
  for (const path of ["/_/work/", "/_/work/a-project/", "/_/lab/gone/"]) {
    const response = await handlePrivate(request(jwt, path), PRIVATE_ENV, { access: options })
    assert.equal(response.status, 404, path)
    assert.equal(response.headers.get("cache-control"), "private, no-store", path)
  }
})

test("on a preview the password opens the private pages, and nothing else does", async () => {
  const basic = (password: string) =>
    new Request("https://pr-410-strm-dev.example.workers.dev/_/ui/", {
      headers: { authorization: `Basic ${btoa(`jan:${password}`)}` },
    })
  assert.equal((await handlePrivate(basic("pw"), PASSWORD_ENV)).status, 200)
  assert.equal((await handlePrivate(basic("wrong"), PASSWORD_ENV)).status, 401)
  // An Access token means nothing where Access is not configured.
  const jwt = await token()
  assert.equal((await handlePrivate(request(jwt, "/_/ui/"), PASSWORD_ENV)).status, 401)
})

test("the index links each room where this host serves it", async () => {
  const jwt = await token()
  const production = await (
    await handlePrivate(request(jwt), PRIVATE_ENV, { access: options })
  ).text()
  assert.match(production, /href="\/_\/lab\/"/)
  assert.match(production, /href="\/_\/ui\/"/)
  const preview = await (
    await handlePrivate(
      new Request("https://pr-410-strm-dev.example.workers.dev/_/", {
        headers: { authorization: `Basic ${btoa("jan:pw")}` },
      }),
      PASSWORD_ENV
    )
  ).text()
  assert.match(preview, /href="\/lab\/"/)
  assert.match(preview, /href="\/ui\/"/)
  assert.match(preview, /href="\/_\/feedback\/"/)
})

test("the Worker's entry: the public paths of the private pages are gone, /_/ is gated", async () => {
  const { default: worker } = await import("../../worker/index.ts")
  const env = PASSWORD_ENV as unknown as Parameters<typeof worker.fetch>[1]
  const ctx = { waitUntil() {} }
  const at = (path: string, headers: Record<string, string> = {}) =>
    worker.fetch(new Request(`https://strm.dev${path}`, { headers }), env, ctx)
  // What a production build leaves at the old paths: nothing.
  for (const path of ["/lab/", "/lab/split-pill/", "/ui/", "/ui/primitives/", "/work/x/"]) {
    assert.equal((await at(path)).status, 404, path)
  }
  // The private paths answer only through the gate.
  assert.equal((await at("/_/lab/split-pill/")).status, 401)
  const opened = await at("/_/lab/split-pill/", { authorization: `Basic ${btoa("jan:pw")}` })
  assert.equal(opened.status, 200)
  assert.equal(opened.headers.get("x-frame-options"), "DENY")
  // A public page is untouched.
  assert.equal((await at("/cv/")).status, 200)
})

test("a handler that throws answers 500 with the private headers and no stack", async () => {
  const jwt = await token()
  const failing = {
    ...PRIVATE_ENV,
    TELEMETRY_DB: {
      prepare() {
        throw new Error("no such table: events")
      },
    },
  } as unknown as PrivateEnv
  const errors = console.error
  console.error = () => {}
  try {
    const response = await handlePrivate(request(jwt, "/_/feedback/"), failing, { access: options })
    assert.equal(response.status, 500)
    assert.equal(response.headers.get("x-frame-options"), "DENY")
    assert.doesNotMatch(await response.text(), /no such table/)
  } finally {
    console.error = errors
  }
})
