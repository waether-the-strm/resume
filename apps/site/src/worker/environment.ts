// Where and on what a tester's session runs (#330): the place, from Cloudflare's reading of the
// request (`request.cf`), and the device, system and browser, from the user agent, sharpened by
// the browser's client hints where it sent them. Only when the tester shares it; never the IP.
//
// The user agent is read here, by a small parser for the browsers and systems a tester is
// likely to use, and not by a library: the one most used changed to AGPL at v2, and this needs
// a name and a major version, not a database of devices. What it does not know is "".

import type { DeviceV2, EnvironmentV2 } from "@strm/feedback"

/** The part of Cloudflare's `request.cf` this reads. Absent locally and in tests. */
export interface RequestPlace {
  country?: unknown
  region?: unknown
  city?: unknown
  asOrganization?: unknown
}

export interface Agent {
  deviceType: EnvironmentV2["deviceType"]
  os: string
  osVersion: string
  browser: string
  browserVersion: string
}

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "")
const dotted = (version: string | undefined): string => (version ?? "").replaceAll("_", ".")

/** The device, system and browser a user agent names. */
export function readAgent(ua: string): Agent {
  const match = (pattern: RegExp): RegExpMatchArray | null => ua.match(pattern)
  let os = ""
  let osVersion = ""
  let deviceType: Agent["deviceType"] = ""

  const ios = match(/(iPhone|iPad|iPod).*? OS (\d+(?:_\d+){0,2})/)
  const android = match(/Android (\d+(?:\.\d+){0,2})/)
  const windows = match(/Windows NT (\d+\.\d+)/)
  const mac = match(/Mac OS X (\d+(?:[_.]\d+){0,2})/)
  if (ios) {
    os = ios[1] === "iPad" ? "iPadOS" : "iOS"
    osVersion = dotted(ios[2])
    deviceType = ios[1] === "iPad" ? "tablet" : "phone"
  } else if (android) {
    os = "Android"
    osVersion = android[1] ?? ""
    deviceType = /Mobile/.test(ua) ? "phone" : "tablet"
  } else if (windows) {
    os = "Windows"
    // NT 10.0 is both 10 and 11; the client hints tell them apart (`withHints`).
    osVersion = windows[1] === "10.0" ? "10" : (windows[1] ?? "")
    deviceType = "desktop"
  } else if (/CrOS/.test(ua)) {
    os = "ChromeOS"
    deviceType = "desktop"
  } else if (mac) {
    // An iPad asking for the desktop site says it is a Mac; touch tells it apart (`withDevice`).
    os = "macOS"
    osVersion = dotted(mac[1])
    deviceType = "desktop"
  } else if (/Linux/.test(ua)) {
    os = "Linux"
    deviceType = "desktop"
  }

  // An app that opens a link in its own web view names itself in the agent, before any browser's
  // token it may also carry (Instagram's on Android carries Chrome's): the app is the family.
  const browsers: [string, RegExp][] = [
    ["Messenger", /(?:FBAN\/Messenger|FB_IAB\/Orca).*?(?:FBAV\/([\d.]+)|$)/],
    ["Facebook", /(?:FBAN|FB_IAB)\/.*?(?:FBAV\/([\d.]+)|$)/],
    ["Instagram", /Instagram ([\d.]+)/],
    ["LinkedIn", /LinkedInApp(?:\]\/)?([\d.]+)?/],
    ["Google", /GSA\/([\d.]+)/],
    ["Edge", /Edg(?:A|iOS)?\/([\d.]+)/],
    ["Opera", /OPR\/([\d.]+)/],
    ["Samsung Internet", /SamsungBrowser\/([\d.]+)/],
    ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/],
    ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/],
    ["Safari", /Version\/([\d.]+).*Safari/],
  ]
  let browser = ""
  let browserVersion = ""
  for (const [name, pattern] of browsers) {
    const found = match(pattern)
    if (!found) continue
    browser = name
    browserVersion = found[1] ?? ""
    break
  }
  // Every browser on iOS carries Safari's token; a web view inside an app does not. An app that
  // does not name itself is "in-app", never its raw agent.
  if (!browser && ios && /AppleWebKit\//.test(ua) && /Mobile\//.test(ua) && !/Safari\//.test(ua)) {
    browser = "in-app"
  }
  return { deviceType, os, osVersion, browser, browserVersion }
}

/** What the client hints and the screen add to the user agent's reading. */
export function withDevice(agent: Agent, device: DeviceV2 | undefined): Agent {
  if (!device) return agent
  const next = { ...agent }
  const version = device.platformVersion
  if (next.os === "Windows" && version) {
    // Client hints give Windows 11 as platform version 13 and up, Windows 10 as 1 to 10.
    next.osVersion = Number(version.split(".")[0]) >= 13 ? "11" : "10"
  } else if (next.os === "macOS" && version) {
    next.osVersion = version
  } else if (next.os === "Android" && version) {
    next.osVersion = version
  }
  // A "Mac" with a finger for a pointer is an iPad asking for the desktop site.
  if (next.os === "macOS" && device.pointer === "coarse") {
    next.os = "iPadOS"
    next.deviceType = "tablet"
  }
  return next
}

/** The whole environment of a request, for a tester who shares it. */
export function environmentOf(
  request: Request,
  device: DeviceV2 | undefined,
  place: RequestPlace | undefined
): EnvironmentV2 {
  const agent = withDevice(readAgent(request.headers.get("user-agent") ?? ""), device)
  return {
    host: new URL(request.url).host,
    country: text(place?.country).slice(0, 2),
    region: text(place?.region),
    city: text(place?.city),
    network: text(place?.asOrganization),
    ...agent,
  }
}

/** Cloudflare's reading of the request, where there is one. */
export function placeOf(request: Request): RequestPlace | undefined {
  const cf = (request as Request & { cf?: unknown }).cf
  return typeof cf === "object" && cf !== null ? (cf as RequestPlace) : undefined
}
