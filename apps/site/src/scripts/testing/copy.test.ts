import assert from "node:assert/strict"
import { test } from "node:test"
import { testingCopy } from "./copy.ts"

test("the testing layer's Polish is not a copy of its English", () => {
  const en = testingCopy.en
  const pl = testingCopy.pl
  assert.notEqual(pl.feedback, en.feedback)
  assert.notEqual(pl.changeName, en.changeName)
  assert.notEqual(pl.nameLabel, en.nameLabel)
  assert.notEqual(pl.clarity, en.clarity)
  assert.notEqual(pl.tone, en.tone)
  assert.notEqual(pl.favorite, en.favorite)
  assert.notEqual(pl.fold, en.fold)
  assert.notEqual(pl.hide, en.hide)
  assert.notEqual(pl.hiddenNote, en.hiddenNote)
  assert.notEqual(pl.variantSentence("b"), en.variantSentence("b"))
  assert.notEqual(pl.thanksNamed("Ada"), en.thanksNamed("Ada"))
  assert.equal(pl.changeName, "To nie Ty? Zmień")
  assert.equal(en.changeName, "Not you? Change name")
  assert.equal(pl.feedback, "Oceń stronę")
  assert.equal(en.feedback, "Leave feedback")
  assert.equal(pl.nameLabel, "Twoje imię lub ksywka")
  assert.equal(en.namePlaceholder, "Your name or nickname")
  assert.equal(pl.title, "To szkic mojej nowej strony.")
  assert.equal(pl.titleNamed("Ada"), "Hej Ada! Dzięki, że tu jesteś.")
  assert.equal(en.titleNamed("Ada"), "Hi Ada! Thanks for being here.")
  assert.equal(pl.shrink, "Zwiń do ikony")
  assert.equal(en.shrink, "Shrink to an icon")
  assert.equal(pl.expand, "Rozwiń")
  assert.equal(en.expand, "Expand")
  assert.equal(pl.move, "Przesuń")
  assert.equal(en.move, "Move")
  assert.equal(en.fold, "Fold into the bar")
  assert.equal(pl.fold, "Zwiń do paska")
  assert.match(en.hide, /Reload the page/)
  assert.match(en.hide, /testing link/)
  assert.match(pl.hide, /Odśwież stronę/)
  assert.match(en.hiddenNote, /Reload the page/)
  assert.match(pl.hiddenNote, /link testowy/)
  assert.equal(en.variantSentence(""), "You are reading the default version of the text.")
  assert.equal(en.variantSentence("b"), "You are reading version B of the text.")
  assert.equal(pl.variantSentence(""), "Czytasz domyślną wersję tekstu.")
  assert.equal(pl.signed("Ada"), "Podpis: Ada")
  assert.equal(en.signed("Ada"), "Signed: Ada")
  assert.equal(en.changeSignature, "change")
  assert.equal(pl.changeSignature, "zmień")
  assert.equal(en.sentMark, "Sent")
  assert.equal(pl.sentMark, "Wysłane")
  assert.equal(pl.thanksNamed("Ada"), "Dzięki, Ada. Możesz zostawić kolejną opinię.")
  assert.match(en.stored, /used only to improve this site/)
  assert.match(pl.stored, /wyłącznie do ulepszania tej strony/)
  assert.match(en.comparative, /menu at the bottom/)
  assert.match(pl.comparative, /menu na dole/)
  assert.doesNotMatch(en.respond, /corner/)
  assert.doesNotMatch(pl.favorite, /\//)
  assert.equal(pl.favorite, "Która wersja najbardziej Ci leży?")
  const internal = /Tekst ·|Copy ·|Oglądałem\/am|Zamknij/
  for (const phrases of [en, pl]) {
    for (const value of Object.values(phrases)) {
      if (typeof value === "string") assert.doesNotMatch(value, internal)
    }
  }
})
