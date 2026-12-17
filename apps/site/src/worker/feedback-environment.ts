// The environment of a session, for the review (#330): what the Worker and the browser
// recorded when the tester let them, put into one scannable line and a list of fields.
// Pure of HTTP and HTML. No address is ever stored, so none can show here.

import { readStored, type DeviceV2, type EnvironmentV2, type FeedbackConfig } from "@strm/feedback"

/**
 * What a session recorded about where and on what it ran. `shared` is `null` for a session
 * from before the setting existed, `false` for a tester who turned it off.
 */
export interface SessionEnvironment {
  shared: boolean | null
  pagePath: string
  environment: EnvironmentV2 | null
  device: DeviceV2 | null
}

export const NO_ENVIRONMENT: SessionEnvironment = {
  shared: null,
  pagePath: "",
  environment: null,
  device: null,
}

/** The environment of a stored `session_start`; none when it is not a v2 start. */
export function readSessionEnvironment(
  payload: string | undefined,
  config: FeedbackConfig
): SessionEnvironment {
  if (!payload) return NO_ENVIRONMENT
  const stored = readStored(payload, config)
  if (stored?.version !== 2 || stored.event.type !== "session_start") return NO_ENVIRONMENT
  const start = stored.event
  return {
    shared: start.shareEnvironment ?? null,
    pagePath: start.pagePath ?? "",
    environment: start.environment ?? null,
    device: start.device ?? null,
  }
}

/** The line in four groups: place, device, screen, where. Empty groups are left out. */
export function environmentGroups(env: SessionEnvironment): string[] {
  if (env.shared !== true) return []
  const { environment: e, device: d } = env
  const place = [e?.country, e?.city, e?.network]
  const device = [
    e?.deviceType,
    join(e?.os, e?.osVersion || d?.platformVersion),
    d?.model,
    join(e?.browser, e?.browserVersion),
  ]
  const screen = d ? [`${d.screen.w}×${d.screen.h} @${d.dpr}x`, POINTER_NAMES[d.pointer]] : []
  const where = [`${e?.host ?? ""}${env.pagePath}`]
  return [place, device, screen, where].map(dots).filter((group) => group !== "")
}

/** What the card says when there is no line: a quiet note for a tester who said no. */
export function environmentNote(env: SessionEnvironment): string {
  return env.shared === false ? "device not shared" : ""
}

/** The full fields, for the session's detail: label and value, empty ones left out. */
export function environmentFields(env: SessionEnvironment): [string, string][] {
  if (env.shared !== true) return []
  const { environment: e, device: d } = env
  const fields: [string, string | undefined][] = [
    ["Country", e?.country],
    ["Region", e?.region],
    ["City", e?.city],
    ["Network", e?.network],
    ["Device type", e?.deviceType],
    ["System", join(e?.os, e?.osVersion)],
    ["Browser", join(e?.browser, e?.browserVersion)],
    ["Model", d?.model],
    ["Browsers", d?.browsers],
    ["Screen", d ? `${d.screen.w} × ${d.screen.h}` : ""],
    ["Pixel ratio", d ? `${d.dpr}x` : ""],
    ["Pointer", d ? POINTER_NAMES[d.pointer] || "none" : ""],
    ["Page", `${e?.host ?? ""}${env.pagePath}`],
  ]
  return fields.filter((f): f is [string, string] => Boolean(f[1]))
}

const POINTER_NAMES: Record<DeviceV2["pointer"], string> = {
  coarse: "touch",
  fine: "mouse",
  none: "",
}

/** Words of one thing, "iOS 18.2". */
function join(...parts: (string | undefined)[]): string {
  return present(parts).join(" ")
}

/** Things of one group, "PL · Kraków · UPC". */
function dots(parts: (string | undefined)[]): string {
  return present(parts).join(" · ")
}

function present(parts: (string | undefined)[]): string[] {
  return parts.filter((p): p is string => Boolean(p && p.trim()))
}
