// Serves POST /api/telemetry during `astro dev`. The built site is static, and
// `astro preview` drops user Vite plugins, so the Playwright server wraps that
// command instead (preview-with-telemetry.mjs). The handler is the Worker's;
// without a D1 binding it logs the event and answers 200.

import { handleBoard, isBoardPath, memoryBoard } from "./src/worker/board.ts"
import { memoryInvites } from "./src/worker/invites.ts"
import { checkTesterPath, isTesterPath } from "./src/worker/tester-path.ts"
import { handleTelemetry } from "./src/worker/telemetry.ts"
import { handleFeedback } from "./src/worker/feedback.ts"
import { handleUsage, memoryUsage, USAGE_EXPORT_PATH, USAGE_PATH } from "./src/worker/usage.ts"
import { handleTraffic, TRAFFIC_PATH } from "./src/worker/traffic.ts"

// The tester path's gate (#291) with two fixture invitations, so the Playwright suite meets the
// same refusals the Worker gives. Documented in tests/README.md.
export const FIXTURE_KEYS = { valid: "AB2CD3", revoked: "ZZ9YY8" }
const fixture = (key, revokedAt) => ({
  key,
  name: "Fixture",
  variant: "",
  note: "",
  createdAt: "2026-12-16 09:00:00",
  firstSeenAt: null,
  lastSeenAt: null,
  revokedAt,
})
const invites = memoryInvites([
  fixture(FIXTURE_KEYS.valid, null),
  fixture(FIXTURE_KEYS.revoked, "2026-12-16 10:00:00"),
])

export function telemetryPreview() {
  return {
    name: "strm-telemetry-preview",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (await respondTelemetry(req, res)) return
        if (await respondBoard(req, res)) return
        if (await respondUsage(req, res)) return
        if (await respondTraffic(req, res)) return
        if (await respondUsageExport(req, res)) return
        if (await respondTesterPath(req, res)) return
        next()
      })
    },
  }
}

// The game's shared board (#317) in memory, one per server: the Worker's handler. A restart
// empties it.
const board = memoryBoard()

export async function respondBoard(req, res) {
  const path = (req.url ?? "").split("?")[0]
  if (!isBoardPath(path)) return false
  try {
    const response = await handleBoard(await toRequest(req), {}, { store: board })
    res.statusCode = response.status
    const type = response.headers.get("content-type")
    if (type) res.setHeader("content-type", type)
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch {
    res.statusCode = 500
    res.end()
  }
  return true
}

// What the cover and the game report about their own use (ADR 0022), in memory, one per
// server: the Worker's handler. A restart empties it.
const usage = memoryUsage()

export async function respondUsage(req, res) {
  const path = (req.url ?? "").split("?")[0]
  if (path !== USAGE_PATH) return false
  try {
    const response = await handleUsage(await toRequest(req), {}, { store: usage })
    res.statusCode = response.status
    const type = response.headers.get("content-type")
    if (type) res.setHeader("content-type", type)
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch {
    res.statusCode = 500
    res.end()
  }
  return true
}

// Traffic (#528): the Worker's handler. A local host is not production, so nothing is forwarded;
// the answer is the Worker's 204, and the specs see what the page posted.
export async function respondTraffic(req, res) {
  const path = (req.url ?? "").split("?")[0]
  if (path !== TRAFFIC_PATH) return false
  try {
    const response = await handleTraffic(await toRequest(req), {})
    res.statusCode = response.status
    res.end()
  } catch {
    res.statusCode = 500
    res.end()
  }
  return true
}

// The usage export (#414), behind the same handler the Worker uses. Localhost is open
// (`FEEDBACK_DEV`), as `astro dev` is for the panel.
export async function respondUsageExport(req, res) {
  const path = (req.url ?? "").split("?")[0]
  if (path !== USAGE_EXPORT_PATH) return false
  try {
    const response = await handleFeedback(await toRequest(req), { FEEDBACK_DEV: "1" }, { usage })
    res.statusCode = response.status
    response.headers.forEach((value, name) => res.setHeader(name, value))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch {
    res.statusCode = 500
    res.end()
  }
  return true
}

export async function respondTelemetry(req, res) {
  const path = (req.url ?? "").split("?")[0]
  if (req.method !== "POST" || path !== "/api/telemetry") return false
  try {
    const request = await toRequest(req)
    const response = await handleTelemetry(request, {})
    res.statusCode = response.status
    const type = response.headers.get("content-type")
    if (type) res.setHeader("content-type", type)
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch {
    console.log(JSON.stringify({ error: "preview_failed" }))
    res.statusCode = 500
    res.end()
  }
  return true
}

async function toRequest(req) {
  const host = req.headers.host ?? "127.0.0.1"
  const url = `http://${host}${req.url ?? "/"}`
  const method = req.method ?? "GET"
  const chunks = []
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(key, value)
    else if (Array.isArray(value)) headers.set(key, value.join(", "))
  }
  headers.delete("content-length")
  headers.delete("transfer-encoding")
  if (!headers.has("cf-connecting-ip") && req.socket?.remoteAddress) {
    headers.set("cf-connecting-ip", req.socket.remoteAddress)
  }
  const body = Buffer.concat(chunks)
  return new Request(url, {
    method,
    headers,
    body: method === "GET" || method === "HEAD" ? undefined : body,
  })
}

/**
 * Answers the refusal of the tester path's gate; true when it did. A request the gate lets
 * through is left to the static listeners (which serve /t/ as a file).
 */
export async function respondTesterPath(req, res) {
  const url = new URL(req.url ?? "/", "http://127.0.0.1")
  if (!isTesterPath(url.pathname)) return false
  const checked = await checkTesterPath(new Request(url, { method: req.method ?? "GET" }), invites)
  if (!("refuse" in checked)) return false
  res.statusCode = checked.refuse.status
  checked.refuse.headers.forEach((value, name) => res.setHeader(name, value))
  res.end()
  return true
}
