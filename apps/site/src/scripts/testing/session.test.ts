import assert from "node:assert/strict"
import { test } from "node:test"
import { activeKeys, copySwitchWanted, createMemory, testingActive } from "./active.ts"
import {
  asksFavorite,
  copyVariant,
  langFromSearch,
  readIdentity,
  readPanelBox,
  readPanelPlace,
  readPersona,
  readPersonaNote,
  readRated,
  readPlace,
  readSeen,
  rememberSeen,
  testerFromSearch,
  testingKeys,
  writeLang,
  writePanelBox,
  writePanelPlace,
  writePersona,
  writePersonaNote,
  writePlace,
  writeWelcomed,
} from "./session.ts"

const id = () => "session-1"

test("a tester name arrives only as tester; t stays the tour's", () => {
  assert.equal(testerFromSearch("?tester=Ada"), "Ada")
  assert.equal(testerFromSearch("?t=Ada"), null)
  assert.equal(testerFromSearch("?tester=Bea&t=Ada"), "Bea")
  assert.equal(testerFromSearch("?tester="), "")
  assert.equal(testerFromSearch("?stage=2&t=0.5"), null)
  assert.equal(testerFromSearch("?stage=jan&t=1"), null)
  assert.equal(testerFromSearch("?stage=2&t=0.5&tester=Ada"), "Ada")
  assert.equal(testerFromSearch(""), null)
})

test("the feedback language is independent of whatever else is in the address", () => {
  assert.equal(langFromSearch("?feedbackLang=pl"), "pl")
  assert.equal(langFromSearch("?fl=en"), "en")
  assert.equal(langFromSearch("?feedbackLang=en&fl=pl"), "en")
  assert.equal(langFromSearch("?fl=no"), null)
  assert.equal(langFromSearch("?copy=a&stage=2&t=0.5"), null)
})

test("the name and language persist, and the default language is English", () => {
  const memory = createMemory()
  const first = readIdentity("", memory, id)
  assert.equal(first.lang, "en")
  assert.equal(first.name, "")
  assert.equal(first.sessionId, "session-1")
  assert.equal(first.welcomed, false)

  const named = readIdentity("?tester=Ada&fl=pl", memory, id)
  assert.equal(named.name, "Ada")
  assert.equal(named.lang, "pl")
  assert.equal(named.sessionId, "session-1")

  const later = readIdentity("?copy=b&stage=2&t=0.5", memory, () => "other-session")
  assert.equal(later.name, "Ada")
  assert.equal(later.lang, "pl")
  assert.equal(later.sessionId, "session-1")
  assert.equal(copyVariant("?copy=b&stage=2&t=0.5"), "b")
})

test("an empty tester clears a stored name, and an unknown copy is the default", () => {
  const memory = createMemory({ [testingKeys.name]: "Ada" })
  const cleared = readIdentity("?tester=", memory, id)
  assert.equal(cleared.name, "")
  assert.equal(memory.getItem(testingKeys.name), "")
  assert.equal(copyVariant("?copy=nope"), "")
  writeLang(memory, "en")
  writeWelcomed(memory, true)
  const again = readIdentity("", memory, id)
  assert.equal(again.lang, "en")
  assert.equal(again.welcomed, true)
})

test("the widget remembers where it was dropped", () => {
  const memory = createMemory()
  assert.equal(readPlace(memory), null)
  writePlace(memory, 12.4, 40.6)
  assert.deepEqual(readPlace(memory), { x: 12, y: 41 })
  assert.equal(memory.getItem("strm.testing.closed"), null)
  memory.setItem(testingKeys.place, "nope")
  assert.equal(readPlace(memory), null)
})

test("seen variants accumulate, and the favourite question waits for a second one", () => {
  const memory = createMemory()
  assert.deepEqual(readSeen(memory), [])
  assert.equal(asksFavorite([]), false)
  assert.deepEqual(rememberSeen(memory, ""), [""])
  assert.equal(asksFavorite(readSeen(memory)), false)
  assert.deepEqual(rememberSeen(memory, ""), [""])
  assert.deepEqual(rememberSeen(memory, "b"), ["", "b"])
  assert.equal(memory.getItem(testingKeys.seen), "-,b")
  assert.equal(asksFavorite(readSeen(memory)), true)
  memory.setItem(testingKeys.seen, "nope,a,a,c")
  assert.deepEqual(readSeen(memory), ["a", "c"])
})

test("the panel place is stored apart from the bar", () => {
  const memory = createMemory()
  assert.equal(readPanelPlace(memory), null)
  writePanelPlace(memory, 20.2, 30.8)
  writePlace(memory, 1, 2)
  assert.deepEqual(readPanelPlace(memory), { x: 20, y: 31 })
  assert.deepEqual(readPlace(memory), { x: 1, y: 2 })
  assert.equal(readPanelBox(memory), null)
  writePanelBox(memory, 320.4, 480.6)
  assert.deepEqual(readPanelBox(memory), { w: 320, h: 481 })
  memory.setItem(testingKeys.panelBox, "nope")
  assert.equal(readPanelBox(memory), null)
})

test("a name drops control characters and stays short", () => {
  const memory = createMemory()
  const noisy = readIdentity(`?tester=${"A".repeat(90)}%0A`, memory, id)
  assert.equal(noisy.name.includes("\n"), false)
  assert.ok(noisy.name.length <= 80)
})

test("a later visit is remembered by the layer, not by the eager gate", () => {
  const memory = createMemory()
  assert.equal(testingActive("?tester=Ada", memory), true)
  assert.equal(memory.getItem(activeKeys.active), "1")
  assert.equal(testingActive("", createMemory()), false)
})

test("only a testing address turns the layer on, and the session keeps it on", () => {
  const off = createMemory()
  assert.equal(testingActive("", off), false)
  assert.equal(testingActive("?copy=a", off), false)
  assert.equal(testingActive("?stage=2&t=0.5", off), false)
  assert.equal(testingActive("?t=Ada", off), false)
  assert.equal(off.getItem(activeKeys.active), null)
  for (const search of ["?test", "?tester=Ada", "?fl=pl", "?feedbackLang=en"]) {
    const memory = createMemory()
    assert.equal(testingActive(search, memory), true, search)
    assert.equal(testingActive("", memory), true, `${search}, then a plain address`)
  }
})

test("the copy select shows after a ?copy= address or while testing", () => {
  assert.equal(copySwitchWanted("", createMemory()), false)
  const sent = createMemory()
  assert.equal(copySwitchWanted("?copy=a", sent), true)
  assert.equal(copySwitchWanted("", sent), true)
  assert.equal(copySwitchWanted("?fl=pl", createMemory()), true)
})

test("the variant to rate is the one in the first address, and switching never changes it", () => {
  const memory = createMemory()
  assert.equal(readIdentity("?tester=Ada&copy=c", memory, id).rated, "c")
  assert.equal(memory.getItem(testingKeys.rated), "c")
  // The reader switches to another variant: the address changes, the rated one does not.
  assert.equal(readRated(memory, "?copy=a"), "c")
  assert.equal(readIdentity("", memory, id).rated, "c")
})

test("no copy in the first address means the default is rated, and it sticks", () => {
  const memory = createMemory()
  assert.equal(readRated(memory, "?tester=Ada"), "")
  assert.equal(memory.getItem(testingKeys.rated), "-")
  assert.equal(readRated(memory, "?copy=b"), "")
})

test("a stored rated variant that is not a variant is ignored", () => {
  const memory = createMemory({ [testingKeys.rated]: "z" })
  assert.equal(readRated(memory, "?copy=d"), "d")
})

test("the persona is kept for the session, and only a listed one", () => {
  const memory = createMemory()
  assert.equal(readPersona(memory), "")
  writePersona(memory, "design")
  assert.equal(readPersona(memory), "design")
  assert.equal(readIdentity("", memory, id).persona, "design")
  memory.setItem(testingKeys.persona, "nobody")
  assert.equal(readPersona(memory), "")
})

test("a short phrase for the other persona is kept, and trimmed", () => {
  const memory = createMemory()
  assert.equal(readPersonaNote(memory), "")
  writePersonaNote(memory, "  product analyst  ")
  assert.equal(readPersonaNote(memory), "product analyst")
  writePersonaNote(memory, "x".repeat(120))
  assert.equal(readPersonaNote(memory).length, 80)
})
