import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { shareImagePath, shareVersion } from "./share.ts"

const digest = (file: string) =>
  createHash("sha256")
    .update(readFileSync(new URL(`../../public/share/${file}`, import.meta.url)))
    .digest("hex")
    .slice(0, 10)

test("each share image address carries the digest of the file it names", () => {
  for (const locale of ["en", "pl"] as const) {
    assert.equal(
      shareVersion[locale],
      digest(`${locale}.png`),
      `redrawn ${locale}.png: update shareVersion`
    )
  }
})

test("the address is the file plus its version", () => {
  assert.equal(shareImagePath("en"), `/share/en.png?v=${shareVersion.en}`)
  assert.equal(shareImagePath("pl"), `/share/pl.png?v=${shareVersion.pl}`)
  assert.equal(shareImagePath("no"), `/share/en.png?v=${shareVersion.en}`)
})
