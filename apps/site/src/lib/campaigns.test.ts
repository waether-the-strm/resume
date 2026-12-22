import assert from "node:assert/strict"
import { test } from "node:test"
import {
  CAMPAIGN_VALUES,
  LINK_ORIGIN,
  MEDIUM_VALUES,
  SOURCE_VALUES,
  TAG_FORM,
  TAG_MAX,
  taggedLink,
  tagsOf,
} from "./campaigns.ts"
import { CAMPAIGNS, MEDIUMS, SOURCES } from "./campaign-meanings.ts"
import { parseBatch, USAGE_VERSION } from "./usage.ts"

test("the registry: lower-case short words, none twice, each with its meaning", () => {
  for (const [values, meanings] of [
    [SOURCE_VALUES, SOURCES],
    [MEDIUM_VALUES, MEDIUMS],
    [CAMPAIGN_VALUES, CAMPAIGNS],
  ] as const) {
    assert.equal(new Set(values).size, values.length)
    assert.deepEqual(Object.keys(meanings).sort(), [...values].sort())
    for (const value of values) {
      assert.ok(TAG_FORM.test(value) && value.length <= TAG_MAX, value)
      const meaning = (meanings as Record<string, string>)[value]
      assert.ok(typeof meaning === "string" && meaning.length > 0, value)
    }
  }
  assert.ok((CAMPAIGN_VALUES as readonly string[]).includes("premiere-2027-01"))
})

test("the tags of an address: the registry's values kept, anything else left out", () => {
  assert.deepEqual(
    tagsOf("?utm_source=linkedin&utm_medium=post&utm_campaign=premiere-2027-01&utm_term=x"),
    { source: "linkedin", medium: "post", campaign: "premiere-2027-01" }
  )
  // A spelling of one thing, a name, a value of another field: none of them kept.
  assert.deepEqual(
    tagsOf("?utm_source=LinkedIn&utm_medium=jan.kowalski&utm_campaign=acme-corp"),
    {}
  )
  assert.deepEqual(tagsOf("?utm_source=mail"), { source: "mail" })
  assert.deepEqual(tagsOf(""), {})
})

test("a tagged link: production's origin, the page, the three tags in order", () => {
  assert.equal(
    taggedLink("/cv/", { source: "mail", medium: "cv", campaign: "premiere-2027-01" }),
    `${LINK_ORIGIN}/cv/?utm_source=mail&utm_medium=cv&utm_campaign=premiere-2027-01`
  )
  assert.equal(taggedLink("/", { source: "reddit" }), `${LINK_ORIGIN}/?utm_source=reddit`)
})

test("the contract: a known tag is kept on the visit, an unknown one dropped", () => {
  const batch = (f: Record<string, unknown>) =>
    parseBatch({
      v: USAGE_VERSION,
      visit: "abcdefabcdefabcdef12",
      page: "cover",
      events: [{ t: "visit", at: 0, f }],
    })
  assert.deepEqual(
    batch({ source: "linkedin", medium: "post", campaign: "premiere-2027-01" })?.events[0]?.f,
    { source: "linkedin", medium: "post", campaign: "premiere-2027-01" }
  )
  assert.deepEqual(
    batch({ source: "jan", medium: "Post", campaign: "acme-corp", ref: "social" })?.events[0]?.f,
    { ref: "social" }
  )
})
