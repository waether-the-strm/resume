import assert from "node:assert/strict"
import { test } from "node:test"
import type { DeviceV2 } from "@strm/feedback"
import { environmentOf, readAgent, withDevice } from "./environment.ts"

const UA = {
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
  ipadDesktop:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15",
  android:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  samsung:
    "Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.86",
  firefoxMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.7; rv:133.0) Gecko/20100101 Firefox/133.0",
  chromeIos:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
}

const device = (over: Partial<DeviceV2> = {}): DeviceV2 => ({
  screen: { w: 1512, h: 982 },
  dpr: 2,
  pointer: "fine",
  platform: "",
  platformVersion: "",
  model: "",
  browsers: "",
  ...over,
})

test("the user agents a tester is likely to bring are named", () => {
  assert.deepEqual(readAgent(UA.iphone), {
    deviceType: "phone",
    os: "iOS",
    osVersion: "18.2",
    browser: "Safari",
    browserVersion: "18.2",
  })
  assert.deepEqual(readAgent(UA.android), {
    deviceType: "phone",
    os: "Android",
    osVersion: "14",
    browser: "Chrome",
    browserVersion: "131.0.0.0",
  })
  assert.equal(readAgent(UA.samsung).browser, "Samsung Internet")
  assert.deepEqual(readAgent(UA.edge), {
    deviceType: "desktop",
    os: "Windows",
    osVersion: "10",
    browser: "Edge",
    browserVersion: "131.0.2903.86",
  })
  assert.deepEqual(readAgent(UA.firefoxMac), {
    deviceType: "desktop",
    os: "macOS",
    osVersion: "14.7",
    browser: "Firefox",
    browserVersion: "133.0",
  })
  assert.equal(readAgent(UA.chromeIos).browser, "Chrome")
  assert.deepEqual(readAgent("curl/8.7.1"), {
    deviceType: "",
    os: "",
    osVersion: "",
    browser: "",
    browserVersion: "",
  })
})

// The published shapes of the common in-app agents (#442): a link opened inside an app on iOS.
// Each was read as no browser at all before.
const IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)"
const IN_APP: [string, string, string][] = [
  [
    "Facebook",
    `${IOS} Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0.40.107;FBBV/6501;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBID/phone;FBLC/en_US;FBOP/5;FBRV/0]`,
    "490.0.0.40.107",
  ],
  ["Facebook", `${IOS} Mobile/15E148 [FBAN/FBIOS;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS]`, ""],
  [
    "Messenger",
    `${IOS} Mobile/15E148 [FBAN/MessengerForiOS;FBAV/480.0.0.38.109;FBBV/6400;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS]`,
    "480.0.0.38.109",
  ],
  [
    "Instagram",
    `${IOS} Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; en_US; en; scale=3.00; 1179x2556; 0)`,
    "357.0.0.25.101",
  ],
  ["LinkedIn", `${IOS} Mobile/15E148 [LinkedInApp]/9.30.1234`, "9.30.1234"],
  ["Google", `${IOS} GSA/345.0.689290178 Mobile/15E148 Safari/604.1`, "345.0.689290178"],
  // A web view that does not name its app: no Safari token, so not Safari.
  ["in-app", `${IOS} Mobile/15E148`, ""],
  ["in-app", `${IOS} Mobile/15E148 SomeApp/1.2`, ""],
]

test("an app's own web view is named by its app, or in-app; never by its raw agent", () => {
  for (const [browser, ua, version] of IN_APP) {
    const agent = readAgent(ua)
    assert.equal(agent.browser, browser, ua)
    assert.equal(agent.browserVersion, version, ua)
    assert.equal(agent.os, "iOS", ua)
    assert.equal(agent.osVersion, "18.1", ua)
  }
  // Instagram on Android carries Chrome's token too: the app is the family.
  assert.equal(
    readAgent(
      "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 Instagram 357.0.0.25.101 Android"
    ).browser,
    "Instagram"
  )
  // The browsers of iOS keep their names: each carries Safari's token.
  assert.equal(readAgent(UA.iphone).browser, "Safari")
  assert.equal(readAgent(UA.chromeIos).browser, "Chrome")
  // A Mac's or a desktop's agent without Safari's token is not guessed at.
  assert.equal(readAgent(UA.firefoxMac).browser, "Firefox")
  assert.equal(readAgent("Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15").browser, "")
})

test("client hints and the pointer sharpen the user agent", () => {
  const windows = withDevice(readAgent(UA.edge), device({ platformVersion: "15.0.0" }))
  assert.equal(windows.osVersion, "11")
  const ten = withDevice(readAgent(UA.edge), device({ platformVersion: "10.0.0" }))
  assert.equal(ten.osVersion, "10")
  // An iPad asking for the desktop site says Mac; a finger says otherwise.
  const ipad = withDevice(readAgent(UA.ipadDesktop), device({ pointer: "coarse" }))
  assert.deepEqual([ipad.os, ipad.deviceType], ["iPadOS", "tablet"])
})

test("the environment of a request: the host, the place, the agent, and never the IP", () => {
  const request = new Request("https://strm.dev/api/telemetry", {
    headers: { "user-agent": UA.iphone, "cf-connecting-ip": "203.0.113.8" },
  })
  const environment = environmentOf(request, undefined, {
    country: "PL",
    region: "Mazovia",
    city: "Warsaw",
    asOrganization: "Orange Polska",
  })
  assert.deepEqual(environment, {
    host: "strm.dev",
    country: "PL",
    region: "Mazovia",
    city: "Warsaw",
    network: "Orange Polska",
    deviceType: "phone",
    os: "iOS",
    osVersion: "18.2",
    browser: "Safari",
    browserVersion: "18.2",
  })
  assert.ok(!JSON.stringify(environment).includes("203.0.113.8"))
  // Locally there is no place.
  assert.equal(environmentOf(request, undefined, undefined).city, "")
})
