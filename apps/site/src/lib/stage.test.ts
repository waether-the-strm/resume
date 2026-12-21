import { test } from "node:test"
import assert from "node:assert/strict"
import {
  STAGE_ENV,
  launchedLocales,
  mayBeIndexed,
  showsCover,
  testingNeedsInvite,
  showsWork,
  privateHref,
  privatePrefix,
  parseStage,
} from "./stage.ts"
import {
  redirectsFile,
  removedWhenCoverIsHome,
  movedUnderPrivate,
  unlaunched,
  unlaunchedShareImages,
} from "./stage-files.ts"

test("the stage is named by STRM_STAGE", () => {
  assert.equal(STAGE_ENV, "STRM_STAGE")
})

test("unset or empty is local; the three names parse; anything else stops the build", () => {
  assert.equal(parseStage(undefined), "local")
  assert.equal(parseStage(""), "local")
  assert.equal(parseStage("production"), "production")
  assert.equal(parseStage("preview"), "preview")
  assert.equal(parseStage("local"), "local")
  assert.throws(() => parseStage("true"), /STRM_STAGE/)
  assert.throws(() => parseStage("Production"), /STRM_STAGE/)
})

test("production launches English only; previews and local builds add Polish", () => {
  assert.deepEqual(launchedLocales("production"), ["en"])
  assert.deepEqual(launchedLocales("preview"), ["en", "pl"])
  assert.deepEqual(launchedLocales("local"), ["en", "pl"])
})

test("only production may be indexed", () => {
  assert.equal(mayBeIndexed("production"), true)
  assert.equal(mayBeIndexed("preview"), false)
  assert.equal(mayBeIndexed("local"), false)
})

test("production redirects the Polish addresses to the home page", () => {
  const built = launchedLocales("production")
  assert.deepEqual(unlaunched(built), ["pl", "no"])
  const file = redirectsFile(built) ?? ""
  const rules = file.split("\n").filter((line) => line && !line.startsWith("#"))
  assert.deepEqual(rules, ["/pl / 301", "/pl/* / 301", "/no / 301", "/no/* / 301"])
  assert.deepEqual(unlaunchedShareImages(built), ["share/pl.png", "share/no.png"])
})

test("a preview keeps Polish and redirects only what is not launched", () => {
  const built = launchedLocales("preview")
  assert.deepEqual(unlaunched(built), ["no"])
  assert.ok(!(redirectsFile(built) ?? "").includes("/pl"))
})

test("the work (section and project pages) is built everywhere but production", () => {
  assert.equal(showsWork("production"), false)
  assert.equal(showsWork("preview"), true)
  assert.equal(showsWork("local"), true)
})

test("the cover is the home page in production only", () => {
  assert.equal(showsCover("production"), true)
  assert.equal(showsCover("preview"), false)
  assert.equal(showsCover("local"), false)
})

test("when the cover is the home page, its own address is not built", () => {
  assert.deepEqual(removedWhenCoverIsHome(true), ["cover"])
  assert.deepEqual(removedWhenCoverIsHome(false), [])
})

test("the testing layer needs an invitation key in production only", () => {
  assert.equal(testingNeedsInvite("production"), true)
  assert.equal(testingNeedsInvite("preview"), false)
  assert.equal(testingNeedsInvite("local"), false)
})

test("production moves the private pages under /_/; previews and local builds keep them", () => {
  assert.equal(privatePrefix("production"), "/_")
  assert.equal(privatePrefix("preview"), "")
  assert.equal(privatePrefix("local"), "")
  assert.equal(privateHref("/lab/split-pill/", "production"), "/_/lab/split-pill/")
  assert.equal(privateHref("/ui/", "preview"), "/ui/")
  assert.deepEqual(movedUnderPrivate(privatePrefix("production")), [
    ["lab", "_/lab"],
    ["ui", "_/ui"],
    ["work", "_/work"],
  ])
  assert.deepEqual(movedUnderPrivate(privatePrefix("preview")), [])
})
