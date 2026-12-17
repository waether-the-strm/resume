// Stored rows for the review's tests and screenshots: twenty schema v2 notes across the
// variants and personas, two v1 notes, two sessions that sent nothing, and a few follow-up
// answers. Neutral names and text; nothing here came from a real tester. Not imported by the
// Worker, so it never ships.

import { defineFeedbackConfig } from "@strm/feedback"
import type { Row } from "./feedback-data.ts"
import { feedbackConfig } from "../testing/config.ts"

/** The site's config with the v2 vocabulary the notes below use. */
export const fixtureConfig = defineFeedbackConfig({
  ...feedbackConfig,
  scales: [
    {
      id: "clarity",
      label: { en: "Clear?", pl: "Jasno?" },
      anchors: { low: { en: "Still unclear", pl: "Niejasne" }, high: { en: "Clear", pl: "Jasne" } },
      min: 1,
      max: 5,
    },
    {
      id: "level",
      label: { en: "Level", pl: "Poziom" },
      anchors: {
        low: { en: "Executes", pl: "Wykonuje" },
        high: { en: "Shapes", pl: "Kształtuje" },
      },
      min: 1,
      max: 5,
    },
    {
      id: "conviction",
      label: { en: "Convinced?", pl: "Przekonuje?" },
      anchors: { low: { en: "No", pl: "Nie" }, high: { en: "Yes", pl: "Tak" } },
      min: 1,
      max: 5,
    },
  ],
  questions: [
    { id: "clarity", kind: "scale", scale: "clarity", prompt: { en: "Clear?", pl: "Jasno?" } },
    { id: "level", kind: "scale", scale: "level", prompt: { en: "Level", pl: "Poziom" } },
    {
      id: "conviction",
      kind: "scale",
      scale: "conviction",
      prompt: { en: "Convinced?", pl: "Przekonuje?" },
    },
  ],
  personas: [
    { id: "hiring", label: { en: "Hiring", pl: "Rekrutuję" } },
    { id: "founder", label: { en: "Founder", pl: "Founder" } },
    { id: "design", label: { en: "Design", pl: "Design" } },
    { id: "tech", label: { en: "Tech", pl: "Tech" } },
    { id: "outside", label: { en: "Outside tech", pl: "Poza tech" } },
  ],
  favoriteReasons: [
    { id: "calm", label: { en: "Calm", pl: "Spokojnie" } },
    { id: "clear", label: { en: "Clear", pl: "Jasno" } },
    { id: "bold", label: { en: "Bold", pl: "Odważnie" } },
    { id: "human", label: { en: "Human", pl: "Ludzko" } },
    { id: "craft", label: { en: "Craft", pl: "Rzemiosło" } },
  ],
  followups: [
    {
      id: "convince-gap",
      prompt: {
        en: "It is clear, but what stopped you from reaching out?",
        pl: "Jest jasno, ale co powstrzymało Cię przed napisaniem?",
      },
      chips: [
        { id: "proof", label: { en: "Needed proof", pl: "Brak dowodów" } },
        { id: "fit", label: { en: "Not my need", pl: "Nie moja potrzeba" } },
      ],
      text: true,
    },
    {
      id: "level-gap",
      prompt: { en: "What made it feel junior?", pl: "Co sprawiło, że wyglądało juniorsko?" },
      chips: [
        { id: "scope", label: { en: "Scope", pl: "Zakres" } },
        { id: "polish", label: { en: "Polish", pl: "Dopracowanie" } },
      ],
      text: true,
    },
  ],
  features: { persona: true, followUp: true, languageSwitch: true },
})

interface Seed {
  name: string
  persona: string
  rated: string
  /** The variant the session opened on, when it is not the rated one. */
  opened?: string
  scores: [number, number, number]
  favorite: string
  reasons: string[]
  friction: string
  seconds: number
  depth: number
  width?: number
  theme?: "light" | "dark"
  followup?: { question: string; chips: string[]; text: string }
}

/** What a session recorded about its environment (#330). The first sessions below have none,
 *  as sessions from before the setting; "off" is a tester who turned it off. */
type Env = "off" | "iphone" | "pixel" | "windows" | "mac" | "ipad"

const ENVS: Record<Exclude<Env, "off">, object> = {
  iphone: {
    pagePath: "/t/",
    device: {
      screen: { w: 390, h: 844 },
      dpr: 3,
      pointer: "coarse",
      platform: "",
      platformVersion: "",
      model: "",
      browsers: "",
    },
    environment: {
      host: "strm.dev",
      country: "PL",
      region: "Lesser Poland",
      city: "Kraków",
      network: "UPC Polska",
      deviceType: "phone",
      os: "iOS",
      osVersion: "18.2",
      browser: "Safari",
      browserVersion: "18.2",
    },
  },
  pixel: {
    pagePath: "/t/",
    device: {
      screen: { w: 412, h: 915 },
      dpr: 2.63,
      pointer: "coarse",
      platform: "Android",
      platformVersion: "15.0.0",
      model: "Pixel 8",
      browsers: "Google Chrome 131.0.6778.104",
    },
    environment: {
      host: "strm.dev",
      country: "DE",
      region: "Berlin",
      city: "Berlin",
      network: "Deutsche Telekom",
      deviceType: "phone",
      os: "Android",
      osVersion: "15",
      browser: "Chrome",
      browserVersion: "131",
    },
  },
  windows: {
    pagePath: "/cover/",
    device: {
      screen: { w: 1920, h: 1080 },
      dpr: 1,
      pointer: "fine",
      platform: "Windows",
      platformVersion: "15.0.0",
      model: "",
      browsers: "Microsoft Edge 131.0.2903.70",
    },
    environment: {
      host: "strm.dev",
      country: "NO",
      region: "Oslo",
      city: "Oslo",
      network: "Telenor",
      deviceType: "desktop",
      os: "Windows",
      osVersion: "11",
      browser: "Edge",
      browserVersion: "131",
    },
  },
  mac: {
    pagePath: "/t/",
    device: {
      screen: { w: 1512, h: 982 },
      dpr: 2,
      pointer: "fine",
      platform: "",
      platformVersion: "",
      model: "",
      browsers: "",
    },
    environment: {
      host: "strm.dev",
      country: "PL",
      region: "Mazovia",
      city: "Warszawa",
      network: "Orange Polska",
      deviceType: "desktop",
      os: "macOS",
      osVersion: "10.15.7",
      browser: "Firefox",
      browserVersion: "133",
    },
  },
  ipad: {
    pagePath: "/t/",
    device: {
      screen: { w: 820, h: 1180 },
      dpr: 2,
      pointer: "coarse",
      platform: "",
      platformVersion: "",
      model: "",
      browsers: "",
    },
    environment: {
      host: "strm.dev",
      country: "GB",
      region: "England",
      city: "London",
      network: "BT",
      deviceType: "tablet",
      os: "iPadOS",
      osVersion: "18.1",
      browser: "Safari",
      browserVersion: "18.1",
    },
  },
}

const ENV_OF: Record<string, Env> = {
  bo: "windows",
  cy: "iphone",
  di: "mac",
  eli: "pixel",
  fay: "ipad",
  gus: "off",
  kai: "iphone",
  "silent-one": "iphone",
}

const LONG = Array.from(
  { length: 14 },
  (_, i) =>
    `Line ${i + 1}: the introduction promises more than the first screen shows, and I had to scroll to find what is actually offered.`
).join("\n")

const SEEDS: Seed[] = [
  {
    name: "Ada",
    persona: "hiring",
    rated: "a",
    scores: [5, 4, 2],
    favorite: "a",
    reasons: ["clear", "calm"],
    friction: LONG,
    seconds: 410,
    depth: 92,
    followup: {
      question: "convince-gap",
      chips: ["proof"],
      text: "I wanted one finished project.",
    },
  },
  {
    name: "Bo",
    persona: "founder",
    rated: "b",
    scores: [4, 4, 4],
    favorite: "b",
    reasons: ["bold"],
    friction: "The first screen is bold, but I did not know what you build.",
    seconds: 300,
    depth: 80,
  },
  {
    name: "Cy",
    persona: "design",
    rated: "",
    scores: [3, 2, 3],
    favorite: "",
    reasons: ["craft"],
    friction: "Looks careful, but small. It reads like a student portfolio.",
    seconds: 240,
    depth: 70,
    width: 390,
    followup: { question: "level-gap", chips: ["scope"], text: "" },
  },
  {
    name: "Di",
    persona: "tech",
    rated: "c",
    scores: [4, 5, 5],
    favorite: "c",
    reasons: ["clear", "human"],
    friction: "Nothing blocked me. The words under the card are slightly long.",
    seconds: 520,
    depth: 100,
    theme: "dark",
  },
  {
    name: "Eli",
    persona: "outside",
    rated: "d",
    scores: [2, 3, 2],
    favorite: "one",
    reasons: [],
    friction: "I did not understand what is for sale.",
    seconds: 95,
    depth: 45,
    width: 390,
  },
  {
    name: "Fay",
    persona: "hiring",
    rated: "",
    scores: [4, 4, 3],
    favorite: "a",
    reasons: ["calm"],
    friction: "Good, but I could not tell if you have led a team.",
    seconds: 360,
    depth: 85,
    opened: "a",
  },
  {
    name: "Gus",
    persona: "founder",
    rated: "a",
    scores: [4, 3, 4],
    favorite: "a",
    reasons: ["clear"],
    friction: "",
    seconds: 280,
    depth: 75,
  },
  {
    name: "Hana",
    persona: "design",
    rated: "b",
    scores: [5, 5, 4],
    favorite: "b",
    reasons: ["bold", "craft"],
    friction: "The motion is lovely. The work section hides the best project.",
    seconds: 600,
    depth: 100,
    theme: "dark",
  },
  {
    name: "Ivo",
    persona: "tech",
    rated: "c",
    scores: [3, 1, 3],
    favorite: "c",
    reasons: ["human"],
    friction: "Feels like a junior who learned a lot of CSS.",
    seconds: 330,
    depth: 66,
    followup: { question: "level-gap", chips: ["scope", "polish"], text: "Mostly small demos." },
  },
  {
    name: "Jun",
    persona: "hiring",
    rated: "d",
    scores: [4, 4, 5],
    favorite: "d",
    reasons: ["clear", "calm"],
    friction: "Fine. I would call.",
    seconds: 200,
    depth: 90,
  },
  {
    name: "Kai",
    persona: "outside",
    rated: "a",
    scores: [3, 3, 3],
    favorite: "",
    reasons: ["calm"],
    friction: "Pretty. I am not sure who it is for.",
    seconds: 15,
    depth: 30,
    width: 390,
  },
  {
    name: "Lea",
    persona: "founder",
    rated: "",
    scores: [5, 4, 3],
    favorite: "b",
    reasons: ["bold"],
    friction: "I understand it and I am not moved. No story about a result.",
    seconds: 450,
    depth: 95,
    opened: "b",
  },
  {
    name: "Max",
    persona: "design",
    rated: "c",
    scores: [4, 4, 4],
    favorite: "c",
    reasons: ["craft"],
    friction: "Type is excellent. The accent is faint in the dark theme.",
    seconds: 380,
    depth: 88,
    theme: "dark",
  },
  {
    name: "Noa",
    persona: "hiring",
    rated: "b",
    scores: [4, 2, 2],
    favorite: "b",
    reasons: ["bold"],
    friction: "Clear and not convincing: where is the scale of what you did?",
    seconds: 290,
    depth: 82,
  },
  {
    name: "Oli",
    persona: "tech",
    rated: "a",
    scores: [5, 5, 5],
    favorite: "a",
    reasons: ["clear", "craft"],
    friction: "Nothing, honestly.",
    seconds: 470,
    depth: 100,
  },
  {
    name: "Pia",
    persona: "outside",
    rated: "d",
    scores: [3, 3, 4],
    favorite: "d",
    reasons: ["human"],
    friction: "Warm. A bit long before it gets to the point.",
    seconds: 260,
    depth: 72,
  },
  {
    name: "Quin",
    persona: "founder",
    rated: "d",
    scores: [4, 4, 3],
    favorite: "d",
    reasons: ["clear"],
    friction: "I wanted a price or a range before I would write.",
    seconds: 310,
    depth: 77,
    width: 390,
  },
  {
    name: "Ray",
    persona: "hiring",
    rated: "c",
    scores: [2, 2, 2],
    favorite: "one",
    reasons: [],
    friction: "Closed it after the first screen.",
    seconds: 40,
    depth: 20,
    width: 390,
  },
  {
    name: "Sol",
    persona: "design",
    rated: "",
    scores: [4, 3, 4],
    favorite: "",
    reasons: ["calm", "craft"],
    friction: "The default is the calmest. I would not change the headline.",
    seconds: 340,
    depth: 90,
  },
  {
    name: "Tess",
    persona: "tech",
    rated: "a",
    scores: [3, 4, 4],
    favorite: "b",
    reasons: ["bold"],
    friction: "A few words in the second paragraph are vague.",
    seconds: 280,
    depth: 68,
  },
]

const MILESTONES: [number, string][] = [
  [100, "depth"],
  [85, "work"],
  [70, "card"],
  [55, "look"],
  [40, "structure"],
  [25, "words"],
  [0, "equation"],
]

const BASE = Date.parse("2026-12-10T08:00:00Z")
const MINUTE = 60_000

function stamp(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace("T", " ")
}

/** A schema v2 start, with the environment as the Worker would have stored it. */
function v2Start(context: object, variant: string, persona: string, env: Env): object {
  return {
    schemaVersion: 2,
    ...context,
    variantRated: variant,
    persona,
    personaNote: "",
    inviteKey: "",
    ...(env === "off" ? { shareEnvironment: false } : { shareEnvironment: true, ...ENVS[env] }),
  }
}

/** The rows a database would hold for the fixture, oldest first, with ascending ids. */
export function fixtureRows(): Row[] {
  const rows: Row[] = []
  let id = 0
  const add = (at: number, event: string, session: string, payload: object): void => {
    id += 1
    rows.push({
      id,
      received_at: stamp(at),
      event,
      session_id: session,
      payload: JSON.stringify({ type: event, sessionId: session, ...payload }),
    })
  }

  SEEDS.forEach((seed, index) => {
    const session = `fixture-${seed.name.toLowerCase()}`
    const start = BASE + index * 50 * MINUTE
    const width = seed.width ?? 1280
    const context = {
      testerName: seed.name,
      feedbackLang: "en",
      pageLang: "en",
      viewport: { w: width, h: width === 390 ? 844 : 800 },
      theme: seed.theme ?? "light",
      reducedMotion: false,
    }
    const opened = seed.opened ?? seed.rated
    const env = ENV_OF[seed.name.toLowerCase()]
    add(
      start,
      "session_start",
      session,
      env
        ? v2Start({ ...context, copy: opened }, seed.rated, seed.persona, env)
        : { ...context, copy: opened }
    )
    if (opened !== seed.rated) {
      add(start + 20_000, "variant_switched", session, { from: opened, to: seed.rated })
    }
    const milestone = MILESTONES.find(([depth]) => seed.depth >= depth)?.[1] ?? "equation"
    add(start + 30_000, "scroll_milestone", session, { milestone, depth: seed.depth })
    const submissionId = `sub-${seed.name.toLowerCase()}-0001`
    const sentAt = start + seed.seconds * 1000
    add(sentAt, "feedback_submitted", session, {
      schemaVersion: 2,
      submissionId,
      ...context,
      variantRated: seed.rated,
      persona: seed.persona,
      scores: { clarity: seed.scores[0], level: seed.scores[1], conviction: seed.scores[2] },
      favorite: seed.favorite,
      favoriteReasons: seed.reasons,
      friction: seed.friction,
      signature: seed.name,
    })
    if (seed.followup) {
      add(sentAt + 30_000, "followup_answered", session, {
        schemaVersion: 2,
        submissionId,
        questionId: seed.followup.question,
        chips: seed.followup.chips,
        text: seed.followup.text,
      })
    }
  })

  // Two notes from the first testing layer, before schema versions.
  for (const [name, scores, favorite, comment] of [
    ["Vic", { visuals: 4, clarity: 3, tone: 5 }, "a", "Calm. The tone is the best part."],
    ["Wes", { visuals: 2, clarity: 4, tone: 3 }, "", "Too much text on the first screen."],
  ] as const) {
    const session = `fixture-${name.toLowerCase()}-v1`
    const start = BASE - 2 * 24 * 60 * MINUTE + (name === "Wes" ? 90 * MINUTE : 0)
    const context = {
      testerName: name,
      feedbackLang: "en",
      copy: "",
      pageLang: "en",
      viewport: { w: 1280, h: 800 },
      theme: "light",
      reducedMotion: false,
    }
    add(start, "session_start", session, context)
    add(start + 5 * MINUTE, "feedback_submitted", session, {
      ...context,
      scores,
      favorite,
      comment,
      signature: name,
    })
  }

  // Two sessions that sent nothing.
  add(
    BASE + 21 * 50 * MINUTE,
    "session_start",
    "fixture-silent-one",
    v2Start(
      {
        testerName: "Xan",
        feedbackLang: "en",
        pageLang: "en",
        viewport: { w: 390, h: 844 },
        theme: "light",
        reducedMotion: false,
      },
      "a",
      "",
      "iphone"
    )
  )
  add(BASE + 22 * 50 * MINUTE, "session_start", "fixture-silent-two", {
    testerName: "",
    feedbackLang: "en",
    copy: "",
    pageLang: "en",
    viewport: { w: 1280, h: 800 },
    theme: "dark",
    reducedMotion: false,
  })
  return rows
}
