import { test } from "node:test"
import assert from "node:assert/strict"
import { STAGE_ENV, launchedLocales, mayBeIndexed, showsSelectedWork, parseStage } from "./stage.ts"
import { redirectsFile, unlaunched, unlaunchedShareImages } from "./stage-files.ts"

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

test("Selected work is built everywhere but production", () => {
  assert.equal(showsSelectedWork("production"), false)
  assert.equal(showsSelectedWork("preview"), true)
  assert.equal(showsSelectedWork("local"), true)
})
