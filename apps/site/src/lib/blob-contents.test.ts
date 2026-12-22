import { test } from "node:test"
import assert from "node:assert/strict"
import { blobContents } from "./blob-contents.ts"

test("home keeps the whole blob", () => {
  assert.deepEqual(blobContents.home, {
    title: "tour",
    card: true,
    navigation: ["start", "cv"],
    settings: ["sound", "theme", "language", "copy"],
  })
})

test("the CV has no tour: no sound, no card, no way to the work", () => {
  const cv = blobContents.cv
  assert.equal(cv.title, "sections")
  assert.equal(cv.card, false)
  assert.ok(!cv.settings.includes("sound"))
  assert.ok(!cv.navigation.includes("start"))
  assert.deepEqual(cv.navigation, ["home", "pdf", "sections"])
  assert.deepEqual(cv.settings, ["theme", "language"])
})

test("the cover is one screen: a fixed label, the way to the CV, the theme alone", () => {
  assert.deepEqual(blobContents.cover, {
    title: "label",
    card: false,
    navigation: ["cv"],
    settings: ["theme", "motion"],
  })
})
