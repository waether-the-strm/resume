import assert from "node:assert/strict"
import { test } from "node:test"
import { bodyWithinLimit, parseEvent, readStored } from "./parse.ts"
import { testConfig as config } from "./fixture.ts"

const context = {
  sessionId: "session-1",
  testerName: "Ada",
  feedbackLang: "pl",
  pageLang: "en",
  viewport: { w: 390, h: 664 },
  theme: "dark",
  reducedMotion: false,
}

const v1Note = {
  type: "feedback_submitted",
  ...context,
  copy: "b",
  scores: { visuals: 4, clarity: 5, tone: 3 },
  favorite: "one",
  comment: "  Calm.  ",
  signature: "Ada",
}

const v2Note = {
  schemaVersion: 2,
  type: "feedback_submitted",
  ...context,
  submissionId: "submission-1",
  variantRated: "a",
  persona: "hiring",
  scores: { clarity: 4, level: 3, conviction: 5 },
  favorite: "b",
  favoriteReasons: ["calm"],
  friction: "  The second screen.  ",
  signature: "Ada",
}

const answer = {
  schemaVersion: 2,
  type: "followup_answered",
  sessionId: "session-1",
  submissionId: "submission-1",
  questionId: "level-gap",
  chips: ["scope"],
  text: "Too narrow.",
}

test("a row without schemaVersion is v1 and stays readable", () => {
  const read = readStored(JSON.stringify(v1Note), config)
  assert.equal(read?.version, 1)
  assert.equal(read?.event.type, "feedback_submitted")
  if (read?.version === 1 && read.event.type === "feedback_submitted") {
    assert.equal(read.event.comment, "Calm.")
    assert.equal(read.event.scores.tone, 3)
  }
})

test("every v1 event type is accepted", () => {
  const events = [
    { type: "session_start", ...context, copy: "" },
    { type: "modal_dismissed", sessionId: "session-1", openMs: 1200 },
    { type: "variant_switched", sessionId: "session-1", from: "", to: "a" },
    { type: "scroll_milestone", sessionId: "session-1", milestone: "middle", depth: 40 },
    { type: "skip_to_card_clicked", sessionId: "session-1" },
    { type: "cta_clicked", sessionId: "session-1" },
    { type: "feedback_unlocked", sessionId: "session-1", elapsedMs: 5000 },
    v1Note,
  ]
  for (const event of events) assert.equal(parseEvent(event, config)?.version, 1, event.type)
})

test("v1 reads ids from the config, not from the package", () => {
  assert.equal(parseEvent({ ...v1Note, copy: "z" }, config), null)
  assert.equal(parseEvent({ ...v1Note, favorite: "z" }, config), null)
  assert.equal(
    parseEvent(
      { type: "scroll_milestone", sessionId: "session-1", milestone: "card", depth: 1 },
      config
    ),
    null
  )
  assert.equal(parseEvent({ ...v1Note, scores: { visuals: 6, clarity: 1, tone: 1 } }, config), null)
})

test("a v2 feedback_submitted is accepted and tagged v2", () => {
  const read = parseEvent(v2Note, config)
  assert.equal(read?.version, 2)
  if (read?.version === 2 && read.event.type === "feedback_submitted") {
    assert.equal(read.event.schemaVersion, 2)
    assert.equal(read.event.friction, "The second screen.")
    assert.deepEqual(read.event.favoriteReasons, ["calm"])
    assert.equal(read.event.variantRated, "a")
  }
})

const v2Start = {
  schemaVersion: 2,
  type: "session_start",
  ...context,
  variantRated: "b",
  persona: "client",
}

test("a v2 session_start carries the rated variant and the persona", () => {
  const read = parseEvent(v2Start, config)
  assert.equal(read?.version, 2)
  if (read?.version === 2 && read.event.type === "session_start") {
    assert.equal(read.event.variantRated, "b")
    assert.equal(read.event.persona, "client")
  }
  assert.equal(parseEvent({ ...v2Start, persona: "" }, config)?.version, 2)
  assert.equal(parseEvent({ ...v2Start, persona: "nobody" }, config), null)
  assert.equal(parseEvent({ ...v2Start, variantRated: "z" }, config), null)
  assert.equal(parseEvent({ ...v2Start, variantRated: undefined }, config), null)
})

test("a persona note is kept, and an event stored without one still parses", () => {
  const read = parseEvent({ ...v2Start, personaNote: "product analyst" }, config)
  assert.equal(read?.version, 2)
  if (read?.version === 2 && read.event.type === "session_start") {
    assert.equal(read.event.personaNote, "product analyst")
  }
  const older = parseEvent(v2Start, config)
  if (older?.version === 2 && older.event.type === "session_start") {
    assert.equal(older.event.personaNote, "")
  }
  assert.equal(parseEvent({ ...v2Start, personaNote: "x".repeat(81) }, config), null)
  assert.equal(parseEvent({ ...v2Note, personaNote: 4 }, config), null)
})

test("the invite key is kept on a start and on a note, and is empty when absent", () => {
  for (const base of [v2Start, v2Note]) {
    const keyed = parseEvent({ ...base, inviteKey: "7KQ2MX" }, config)
    assert.equal(keyed?.version, 2)
    if (keyed?.version === 2 && "inviteKey" in keyed.event) {
      assert.equal(keyed.event.inviteKey, "7KQ2MX")
    }
    // An event stored before the field existed has none, and still parses.
    const old = parseEvent(base, config)
    assert.equal(old?.version, 2)
    if (old?.version === 2 && "inviteKey" in old.event) assert.equal(old.event.inviteKey, "")
  }
})

test("a malformed invite key becomes empty and never rejects the event", () => {
  for (const base of [v2Start, v2Note]) {
    for (const bad of ["7kq2mx", "7KQ", "7KQ2MX-extra-long", "<b>", 7, null, {}, ""]) {
      const read = parseEvent({ ...base, inviteKey: bad }, config)
      assert.equal(read?.version, 2, String(bad))
      if (read?.version === 2 && "inviteKey" in read.event) {
        assert.equal(read.event.inviteKey, "", String(bad))
      }
    }
  }
})

test("a tester who did not give a persona can still submit", () => {
  assert.equal(parseEvent({ ...v2Note, persona: "" }, config)?.version, 2)
})

test("a v2 followup_answered is accepted and tagged v2", () => {
  const read = parseEvent(answer, config)
  assert.equal(read?.version, 2)
  assert.equal(read?.event.type, "followup_answered")
})

test("v2 rejects ids the config does not list", () => {
  assert.equal(parseEvent({ ...v2Note, persona: "nobody" }, config), null)
  assert.equal(parseEvent({ ...v2Note, variantRated: "z" }, config), null)
  assert.equal(parseEvent({ ...v2Note, favorite: "z" }, config), null)
  assert.equal(parseEvent({ ...v2Note, favoriteReasons: ["calm", "calm"] }, config), null)
  assert.equal(parseEvent({ ...v2Note, favoriteReasons: ["loud"] }, config), null)
  assert.equal(parseEvent({ ...answer, questionId: "other" }, config), null)
  assert.equal(parseEvent({ ...answer, chips: ["nope"] }, config), null)
})

test("v2 rejects missing or out-of-range fields", () => {
  assert.equal(parseEvent({ ...v2Note, scores: { clarity: 4, level: 3 } }, config), null)
  assert.equal(
    parseEvent({ ...v2Note, scores: { clarity: 4, level: 0, conviction: 5 } }, config),
    null
  )
  assert.equal(parseEvent({ ...v2Note, submissionId: "x" }, config), null)
  assert.equal(parseEvent({ ...v2Note, friction: "x".repeat(2001) }, config), null)
  assert.equal(parseEvent({ ...v2Note, favoriteReasons: undefined }, config), null)
})

test("an unknown schemaVersion, type or shape is rejected", () => {
  assert.equal(parseEvent({ ...v2Note, schemaVersion: 3 }, config), null)
  assert.equal(parseEvent({ ...v1Note, schemaVersion: 1 }, config), null)
  assert.equal(parseEvent({ ...v2Note, type: "other" }, config), null)
  assert.equal(parseEvent({ ...answer, type: "session_start" }, config), null)
  for (const junk of [null, 1, "x", [], {}]) assert.equal(parseEvent(junk, config), null)
})

test("v2-only event names are not accepted without the version", () => {
  const { schemaVersion: _drop, ...bare } = answer
  assert.equal(parseEvent(bare, config), null)
})

test("readStored returns null for text that is not JSON", () => {
  assert.equal(readStored("{nope", config), null)
})

test("bodyWithinLimit", () => {
  assert.equal(bodyWithinLimit(""), false)
  assert.equal(bodyWithinLimit("x"), true)
  assert.equal(bodyWithinLimit("x".repeat(8_001)), false)
})
