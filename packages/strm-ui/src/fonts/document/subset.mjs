// The two files of the document typefaces (the CV): Inter for text, Space Grotesk for headings,
// names and labels. Same character list as the Recursive files (read from the source), so the two
// stay in step.
//
//   node packages/strm-ui/src/fonts/document/subset.mjs --fetch
//   node packages/strm-ui/src/fonts/document/subset.mjs --build <inter.ttf> <space-grotesk.ttf> <inter-italic.ttf>
//
// --fetch downloads both from pinned commits of google/fonts (the official Google Fonts files,
// OFL-1.1, see OFL-Inter.txt and OFL-SpaceGrotesk.txt) and writes inter.woff2 and
// space-grotesk.woff2 beside this script. Needs Python and fonttools 4.68.0 with WOFF support:
// pip install 'fonttools[woff]==4.68.0'. Set PYTHON if python3 has no fonttools.
//
// Inter 4.001: opsz pinned to 14 (the text size), wght limited to 400 to 600, features kept: kern,
// ccmp, locl, mark, mkmk, ss01 and cv11 (the open digits and the single-storey a of the
// printed CV). Inter Italic: the same, wght pinned to 400 (one italic line on the page). Space Grotesk 2.000: wght limited to 500 to 700, features kept: kern, ccmp,
// locl, mark, mkmk and tnum (the tabular figures of the dates).
import { spawnSync } from "node:child_process"
import { mkdirSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { formatUnicodeRange, requiredCharacters } from "../subset.mjs"

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, "../../../../..")

export const SOURCES = {
  inter: {
    url: "https://github.com/google/fonts/raw/dbfdcd6cf817c18d0ea706577a40d9c490f2d821/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf",
    version: "4.001",
    out: join(here, "inter.woff2"),
  },
  interItalic: {
    url: "https://github.com/google/fonts/raw/dbfdcd6cf817c18d0ea706577a40d9c490f2d821/ofl/inter/Inter-Italic%5Bopsz%2Cwght%5D.ttf",
    version: "4.001",
    out: join(here, "inter-italic.woff2"),
  },
  grotesk: {
    url: "https://github.com/google/fonts/raw/00a38a53f92aef923b9353f40128e8f4552ddae4/ofl/spacegrotesk/SpaceGrotesk%5Bwght%5D.ttf",
    version: "2.000",
    out: join(here, "space-grotesk.woff2"),
  },
}

const BUILD = String.raw`
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.subset import Options, Subsetter

source, dest, codes_path, expect, kind = sys.argv[1:6]
codes = [int(x, 16) for x in Path(codes_path).read_text().split() if x]
font = TTFont(source)
version = next(r.toUnicode() for r in font["name"].names if r.nameID == 5)
if expect not in version:
    sys.exit(f"expected version {expect}, name ID 5 is {version!r}")
if kind == "interItalic":
    # One weight, for the one italic line of the CV (the title of the quoted talk).
    limits = {"opsz": 14, "wght": 400}
    features = ["kern", "ccmp", "locl", "mark", "mkmk", "ss01", "cv11"]
    want = []
elif kind == "inter":
    limits = {"opsz": 14, "wght": (400, 600)}
    features = ["kern", "ccmp", "locl", "mark", "mkmk", "ss01", "cv11"]
    want = [("wght", 400.0, 600.0)]
else:
    limits = {"wght": (500, 700)}
    features = ["kern", "ccmp", "locl", "mark", "mkmk", "tnum"]
    want = [("wght", 500.0, 700.0)]
font = instancer.instantiateVariableFont(font, limits)
axes = [(a.axisTag, a.minValue, a.maxValue) for a in font["fvar"].axes] if "fvar" in font else []
if axes != want:
    sys.exit(f"unexpected axes {axes}")
# U+2011 has no glyph in Space Grotesk: it takes the hyphen, as in the Recursive file.
have = font.getBestCmap()
requested = [cp for cp in codes if cp != 0x2011 and cp in have]
# What the file lacks is left to the next family of the stack (the soft hyphen is invisible).
codes = [cp for cp in codes if cp in have or cp == 0x2011]
options = Options(layout_features=features, ignore_missing_unicodes=False)
subsetter = Subsetter(options=options)
subsetter.populate(unicodes=requested)
subsetter.subset(font)
hyphen = next(t.cmap[0x2010] for t in font["cmap"].tables if t.isUnicode() and 0x2010 in t.cmap)
for t in font["cmap"].tables:
    if t.isUnicode():
        t.cmap[0x2011] = hyphen
cmap = font.getBestCmap()
missing = [cp for cp in codes if cp not in cmap]
if missing:
    sys.exit("missing after subset: " + " ".join(f"U+{cp:04X}" for cp in missing))
font.flavor = "woff2"
font.save(dest)
print(Path(dest).stat().st_size)
print(" ".join(f"{cp:x}" for cp in sorted(cmap)))
`

function python() {
  return process.env.PYTHON || "python3"
}

async function fetchTo(url, dest) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`download failed: ${response.status} ${url}`)
  mkdirSync(dirname(dest), { recursive: true })
  writeFileSync(dest, Buffer.from(await response.arrayBuffer()))
  return dest
}

export function build(kind, source) {
  const codes = [...requiredCharacters(repo)].sort((a, b) => a - b)
  const dir = join(tmpdir(), "strm-document-subset")
  mkdirSync(dir, { recursive: true })
  const codesPath = join(dir, "unicodes.txt")
  writeFileSync(codesPath, codes.map((cp) => cp.toString(16)).join("\n"))
  const { version, out } = SOURCES[kind]
  const run = spawnSync(python(), ["-c", BUILD, source, out, codesPath, version, kind], {
    encoding: "utf8",
  })
  if (run.status !== 0) throw new Error((run.stderr || run.stdout || "fonttools failed").trim())
  const printed = run.stdout.trim().split("\n")
  const kept = (printed[1] ?? "").split(" ").map((hex) => parseInt(hex, 16))
  return {
    path: out,
    bytes: statSync(out).size,
    characters: kept.length,
    range: formatUnicodeRange(kept),
  }
}

async function main() {
  const [, , flag, inter, grotesk, italic] = process.argv
  let files = { inter, grotesk, interItalic: italic }
  if (flag === "--fetch") {
    const dir = join(tmpdir(), "strm-document-subset")
    files = {
      inter: await fetchTo(SOURCES.inter.url, join(dir, "Inter.ttf")),
      grotesk: await fetchTo(SOURCES.grotesk.url, join(dir, "SpaceGrotesk.ttf")),
    }
    files.interItalic = await fetchTo(SOURCES.interItalic.url, join(dir, "InterItalic.ttf"))
  } else if (flag !== "--build" || !inter || !grotesk || !italic) {
    throw new Error(
      "usage: subset.mjs [--fetch | --build <inter.ttf> <space-grotesk.ttf> <inter-italic.ttf>]"
    )
  }
  for (const kind of ["inter", "interItalic", "grotesk"]) {
    const done = build(kind, files[kind])
    process.stdout.write(
      `${done.path} ${done.bytes} bytes, ${done.characters} characters\n${done.range}\n`
    )
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`)
    process.exit(1)
  })
}
