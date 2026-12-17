import assert from "node:assert/strict"
import { test } from "node:test"
import { testingCopy, withMinuteSpace } from "./copy.ts"

test("the testing layer's Polish is not a copy of its English", () => {
  const en = testingCopy.en
  const pl = testingCopy.pl
  assert.notEqual(pl.feedback, en.feedback)
  assert.notEqual(pl.changeName, en.changeName)
  assert.notEqual(pl.nameLabel, en.nameLabel)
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
  assert.equal(pl.title, "Dzięki za sprawdzenie strony.")
  assert.equal(en.title, "Thanks for testing.")
  assert.equal(pl.eyebrow, "Redesign strm.dev")
  assert.equal(en.eyebrow, "strm.dev redesign")
  assert.equal(pl.titleNamed("Ada"), "Hej Ada! Dzięki, że tu jesteś.")
  assert.match(pl.beforeNote, /teksty \{EN\}/)
  assert.doesNotMatch(pl.beforeNote, /jak technicznie podchodzisz/)
  assert.match(pl.stored, /imię, uwagi, sposób/)
  assert.equal(pl.notesLabel, "Co się dzieje z Twoimi uwagami")
  assert.doesNotMatch(pl.notesLabel, /notkami/)
  assert.equal(en.titleNamed("Ada"), "Hi Ada, thanks for testing.")
  assert.equal(pl.move, "Przesuń")
  assert.equal(en.move, "Move")
  assert.equal(en.fold, "Fold into the button")
  assert.equal(pl.fold, "Zwiń do przycisku")
  assert.equal(en.about, "About this test")
  assert.equal(pl.about, "O tym teście")
  assert.equal(en.hide, "Hide until the next visit")
  assert.equal(pl.hide, "Ukryj do następnej wizyty")
  assert.match(en.hiddenNote, /Reload the page/)
  assert.match(en.hiddenNote, /next visit/)
  assert.match(pl.hiddenNote, /następnej wizyty/)
  assert.doesNotMatch(en.hiddenNote, /testing link/)
  assert.equal(en.variantSentence(""), "You are reading the default version of the text.")
  assert.equal(en.variantSentence("b"), "You are reading version B of the text.")
  assert.equal(pl.variantSentence(""), "Czytasz domyślną wersję tekstu.")
  assert.equal(pl.signed("Ada"), "Ada")
  assert.equal(en.signed("Ada"), "Signed: Ada")
  assert.equal(en.changeSignature, "change")
  assert.equal(pl.changeSignature, "zmień")
  assert.equal(en.sentMark, "Sent")
  assert.equal(pl.sentMark, "Wysłane")
  assert.equal(pl.thanksNamed("Ada"), "Dzięki, Ada. Możesz zostawić kolejną opinię.")
  assert.equal(en.another, "Leave another note")
  assert.equal(pl.another, "Zostaw kolejną opinię")
  assert.equal(en.endLabel, "Once you've viewed the page")
  assert.equal(
    en.endNote,
    "At the bottom of the page, a feedback button will appear – click it to leave your notes. If you close it, it will come back when you reload the page."
  )
  assert.equal(en.start, "Start reading")
  assert.equal(pl.start, "Ołkidołki")
  assert.notEqual(pl.start, en.start)
  assert.equal(withMinuteSpace("2–3 min"), "\u00A02–3\u00A0min")
  assert.equal(withMinuteSpace("5–7 min"), "\u00A05–7\u00A0min")
  assert.equal(withMinuteSpace(en.quickTime).charCodeAt(0), 160)
  assert.equal(withMinuteSpace(pl.comparativeTime).includes("\u00A0"), true)
  assert.equal(en.personaOtherPlaceholder, "What I do…")
  assert.equal(pl.personaOtherPlaceholder, "Co robię…")
  assert.equal(en.back, "Back to the form")
  assert.equal(pl.back, "Wróć do formularza")
  assert.match(
    en.privacy,
    /^Your notes – and general details of the device and place you read from – are used only/
  )
  assert.match(en.beforeNote, /^Both English and Polish versions/)
  assert.match(en.beforeNote, /\{EN\}/)
  assert.equal(en.quickTitle, "Quick")
  assert.equal(en.quickTime, "2–3 min")
  assert.equal(en.comparativeTitle, "Comparative")
  assert.equal(en.comparativeTime, "5–7 min")
  assert.deepEqual(en.reach, [
    "A message on Messenger",
    "An email to jan@strm.dev",
    "A voice note, if that is easier",
  ])
  assert.equal(pl.reach.length, 3)
  assert.notEqual(pl.reach[0], en.reach[0])
  assert.equal(en.achieved, "Achievement unlocked")
  assert.equal(en.achievedTitle, "You made it to the very end!")
  assert.equal(en.achievedNote, "Feedback is open. Tell me everything.")
  assert.notEqual(pl.endNote, en.endNote)
  assert.notEqual(pl.achievedTitle, en.achievedTitle)
  assert.equal(pl.achieved, "Osiągnięcie odblokowane")
  assert.equal(pl.achievedTitle, "Koniec trasy. Szacun!")
  assert.equal(pl.achievedNote, "Teraz Twoja kolej – nie gryź się w\u00A0język.")
  assert.equal(pl.achievedNote.includes(" – "), true)
  assert.equal(pl.achievedNote.includes("w\u00A0język"), true)
  assert.notEqual(pl.another, en.another)
  assert.match(en.stored, /used only to improve this site/)
  assert.match(pl.stored, /wyłącznie do ulepszania tej strony/)
  assert.match(en.comparativeBody, /menu at the bottom/)
  assert.match(pl.comparativeBody, /menu na dole/)
  assert.doesNotMatch(en.reach.join(" "), /corner/)
  assert.equal(
    en.antiPraise,
    "Imagine you don't know me and just landed here for the first time. I'm not looking for praise – honest notes on anything that feels unclear, dull, or wouldn't convince you to reach out are what help most."
  )
  assert.match(pl.antiPraise, /Nie szukam pochwał – /)
  assert.equal(en.ratedSentence("b"), "The scores are about version B, the one you started with.")
  assert.equal(
    en.ratedSentence(""),
    "The scores are about the default version, the one you started with."
  )
  assert.notEqual(pl.ratedSentence("b"), en.ratedSentence("b"))
  assert.match(pl.ratedSentence(""), /wersji domyślnej/)
  assert.doesNotMatch(pl.ratedSentence("b"), /\//)
  const internal = /Tekst ·|Copy ·|Oglądałem\/am|Zamknij/
  for (const phrases of [en, pl]) {
    for (const value of Object.values(phrases)) {
      const lines = typeof value === "string" ? [value] : Array.isArray(value) ? value : []
      for (const line of lines) assert.doesNotMatch(line, internal)
    }
  }
})
