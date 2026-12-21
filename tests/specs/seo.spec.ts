import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { expect, test, type APIRequestContext, type Page } from "@playwright/test"
import { emitsNoindex } from "../../apps/site/src/lib/indexing.ts"
import { shareHeight, shareImagePath, shareWidth } from "../../apps/site/src/lib/share.ts"

const root = fileURLToPath(new URL("../../", import.meta.url))

const pages = [
  { path: "/", image: `https://strm.dev${shareImagePath("en")}` },
  { path: "/pl/", image: `https://strm.dev${shareImagePath("pl")}` },
  { path: "/cv/", image: `https://strm.dev${shareImagePath("en")}` },
  { path: "/pl/cv/", image: `https://strm.dev${shareImagePath("pl")}` },
] as const

interface SitemapUrl {
  loc: string
  lastmod: string
  links: { hreflang: string; href: string }[]
}

function sitemapUrls(xml: string): SitemapUrl[] {
  return xml
    .split("<url>")
    .slice(1)
    .map((block) => {
      const loc = block.match(/<loc>([^<]+)<\/loc>/)?.[1]
      const lastmod = block.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1]
      const links = [...block.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((match) => ({
        hreflang: match[1] ?? "",
        href: match[2] ?? "",
      }))
      if (!loc || !lastmod) throw new Error(`Sitemap url is missing loc or lastmod: ${block}`)
      return { loc, lastmod, links }
    })
}

async function sitemap(request: APIRequestContext): Promise<SitemapUrl[]> {
  const response = await request.get("/sitemap-0.xml")
  expect(response.status()).toBe(200)
  return sitemapUrls(await response.text())
}

function commitLastmod(): string {
  const iso = execFileSync("git", ["log", "-1", "--format=%cI"], {
    cwd: root,
    encoding: "utf8",
  }).trim()
  return new Date(iso).toISOString()
}

function pngSize(body: Buffer): { width: number; height: number } {
  expect(body.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a")
  expect(body.subarray(12, 16).toString("ascii")).toBe("IHDR")
  return { width: body.readUInt32BE(16), height: body.readUInt32BE(20) }
}

async function jsonLd(page: Page): Promise<Record<string, unknown>> {
  const raw = await page.locator('script[type="application/ld+json"]').textContent()
  expect(raw, "JSON-LD block").toBeTruthy()
  return JSON.parse(raw ?? "") as Record<string, unknown>
}

function personOf(data: Record<string, unknown>): Record<string, unknown> {
  if (data["@type"] === "ProfilePage") return data.mainEntity as Record<string, unknown>
  const graph = data["@graph"] as { "@type": string }[]
  const person = graph.find((node) => node["@type"] === "Person")
  expect(person, "Person node").toBeTruthy()
  return person as Record<string, unknown>
}

test.describe("what a crawler and a link preview get", () => {
  test("canonical, hreflang and the sitemap are the trailing-slash URL", async ({
    page,
    request,
  }) => {
    const listed = await sitemap(request)
    const locs = listed.map((entry) => entry.loc)
    const lastmod = commitLastmod()

    for (const entry of pages) {
      await page.goto(entry.path)
      const canonical = await page.locator('link[rel="canonical"]').getAttribute("href")
      expect(canonical, entry.path).toBe(`https://strm.dev${entry.path}`)
      expect(locs, entry.path).toContain(canonical)
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
        "content",
        canonical ?? ""
      )

      const row = listed.find((item) => item.loc === canonical)
      expect(row, entry.path).toBeTruthy()
      expect(row?.links, entry.path).toHaveLength(2)
      expect(row?.lastmod).toBe(lastmod)
      for (const link of row?.links ?? []) {
        const alternate = page.locator(`link[rel="alternate"][hreflang="${link.hreflang}"]`)
        await expect(alternate).toHaveAttribute("href", link.href)
      }
    }

    expect(new Set(listed.map((entry) => entry.lastmod))).toEqual(new Set([lastmod]))
    for (const loc of locs) {
      expect(emitsNoindex(new URL(loc).pathname, true), loc).toBe(false)
    }
  })

  test("the home page names a person and a website, and the CV points at that person", async ({
    page,
  }) => {
    await page.goto("/cv/")
    const cv = await jsonLd(page)
    expect(cv["@type"]).toBe("ProfilePage")
    const fromCv = personOf(cv)
    expect(fromCv["@type"]).toBe("Person")
    expect(fromCv.name).toBe((await page.locator("h1").innerText()).trim())
    expect(fromCv.jobTitle).toBe(
      (await page.locator("header.cv-head .role strong").innerText()).trim()
    )
    expect(fromCv.address).toBe(
      (
        await page
          .locator("address li")
          .filter({ hasNot: page.locator("a") })
          .first()
          .innerText()
      ).trim()
    )
    const mailto = await page.locator('address a[href^="mailto:"]').getAttribute("href")
    expect(`mailto:${fromCv.email}`).toBe(mailto?.split("?")[0])
    const linkedin = await page.locator('address a[href*="linkedin.com"]').getAttribute("href")
    expect(fromCv.sameAs).toEqual([linkedin])
    const web = await page.locator('address a[href^="https://strm.dev"]').getAttribute("href")
    expect(fromCv.url).toBe(new URL("/", web ?? "https://strm.dev").href)
    expect(cv.url).toBe("https://strm.dev/cv/")
    expect(fromCv["@id"]).toBe("https://strm.dev/#jan")

    await page.goto("/")
    const home = await jsonLd(page)
    const graph = home["@graph"] as {
      "@type": string
      name?: string
      url?: string
      inLanguage?: string
    }[]
    expect(graph.map((node) => node["@type"])).toEqual(["Person", "WebSite"])
    const website = graph.find((node) => node["@type"] === "WebSite")
    expect(website?.name).toBe(await page.title())
    expect(website?.url).toBe("https://strm.dev/")
    expect(website?.inLanguage).toBe("en")
    expect(personOf(home)).toEqual(fromCv)

    await page.goto("/pl/")
    const polish = await jsonLd(page)
    const polishSite = (
      polish["@graph"] as { "@type": string; inLanguage?: string; url?: string }[]
    ).find((node) => node["@type"] === "WebSite")
    expect(polishSite?.inLanguage).toBe("pl")
    expect(polishSite?.url).toBe("https://strm.dev/pl/")
    const polishPerson = personOf(polish)
    expect(polishPerson["@id"]).toBe(fromCv["@id"])
    expect(polishPerson.url).toBe(fromCv.url)
    expect(polishPerson.name).toBe(fromCv.name)

    await page.goto("/pl/cv/")
    const polishCv = await jsonLd(page)
    expect(polishCv["@type"]).toBe("ProfilePage")
    expect(polishCv.url).toBe("https://strm.dev/pl/cv/")
    expect(personOf(polishCv)["@id"]).toBe(fromCv["@id"])
  })

  test("every page points at a share image of the declared size", async ({ page, request }) => {
    const seen = new Map<string, { width: number; height: number }>()
    const targets = [
      ...pages,
      { path: "/ui/", image: `https://strm.dev${shareImagePath("en")}` },
      { path: "/ui/primitives/", image: `https://strm.dev${shareImagePath("en")}` },
    ]
    for (const entry of targets) {
      await page.goto(entry.path)
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        "content",
        entry.image
      )
      await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute(
        "content",
        String(shareWidth)
      )
      await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute(
        "content",
        String(shareHeight)
      )
      const alt = await page.locator('meta[property="og:image:alt"]').getAttribute("content")
      expect(alt?.length, entry.path).toBeGreaterThan(0)
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
        "content",
        "summary_large_image"
      )
      await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
        "content",
        entry.image
      )

      const width = Number(
        await page.locator('meta[property="og:image:width"]').getAttribute("content")
      )
      const height = Number(
        await page.locator('meta[property="og:image:height"]').getAttribute("content")
      )
      let size = seen.get(entry.image)
      if (!size) {
        const response = await request.get(new URL(entry.image).pathname)
        expect(response.status(), entry.image).toBe(200)
        expect(response.headers()["content-type"]).toContain("image/png")
        size = pngSize(await response.body())
        seen.set(entry.image, size)
      }
      expect(size, entry.image).toEqual({ width, height })
    }
  })

  test("a production build does not noindex a page the sitemap lists", async ({ request }) => {
    test.setTimeout(60_000)
    // The suite runs on a local build (English and Polish). Production launches English
    // only (ADR 0013), so its sitemap is the local one without the Polish addresses.
    const preview = (await sitemap(request))
      .map((entry) => entry.loc)
      .filter((loc) => !new URL(loc).pathname.startsWith("/pl/"))
      // The project pages are not built in production either (#182).
      .filter((loc) => !new URL(loc).pathname.startsWith("/work/"))
      .sort()
    const out = mkdtempSync(join(tmpdir(), "strm-prod-"))
    try {
      execFileSync("pnpm", ["--filter", "@strm/site", "exec", "astro", "build", "--outDir", out], {
        cwd: root,
        env: { ...process.env, STRM_STAGE: "production" },
        stdio: "pipe",
      })
      const xml = readFileSync(join(out, "sitemap-0.xml"), "utf8")
      const listed = sitemapUrls(xml)
      expect(listed.map((entry) => entry.loc).sort()).toEqual(preview)
      expect(xml).not.toContain("hreflang")

      // No Polish page, no Polish share image, no language control, and /pl goes home.
      expect(existsSync(join(out, "pl"))).toBe(false)
      expect(existsSync(join(out, "share/pl.png"))).toBe(false)
      const home = readFileSync(join(out, "index.html"), "utf8")
      // Until the premiere `/` is the cover (#291): its title, the canonical of the home page,
      // indexable, and none of the story's markup. The cover's own address is not shipped.
      expect(home).toContain("How to build a page")
      expect(home).toContain('<link rel="canonical" href="https://strm.dev/"')
      expect(home).not.toContain('name="robots" content="noindex"')
      expect(home).not.toContain("data-track")
      expect(existsSync(join(out, "cover"))).toBe(false)
      expect(xml).not.toContain("/cover/")
      // The pill splits in production too (#317): a plain link to the CV with the pair beside it,
      // hidden until the script takes over, and the game's words. /play/ is shipped (where the
      // filled pill goes with no JavaScript and under reduced motion) but never indexed. The lab
      // is shipped only under the private prefix, behind the Worker's gate (ADR 0025).
      expect(home).toContain("data-split")
      // The pill's words are in a box of their own, so they can rise out and back (#394); the
      // link's text is still "Read the CV", and the hint's words are on the root for the script.
      expect(home).toMatch(
        /<a class="ui-pill ui-split__whole" href="\/cv\/"><span class="ui-split__label">Read the CV<\/span><\/a>/
      )
      expect(home).toContain('data-hint-pssst="pssst…"')
      expect(home).toContain('data-hint-hold="hold me!"')
      expect(home).toContain('<span class="ui-split__parts" hidden>')
      expect(home).toContain('href="/play/"')
      expect(home).toContain("data-game-words")
      expect(home).not.toContain('class="ui-pill cover__cv"')
      const play = readFileSync(join(out, "play/index.html"), "utf8")
      expect(play).toContain('name="robots" content="noindex"')
      expect(play).not.toContain('rel="canonical"')
      expect(existsSync(join(out, "lab"))).toBe(false)
      const lab = readFileSync(join(out, "_/lab/index.html"), "utf8")
      expect(lab).toContain('href="/_/lab/split-pill/"')
      expect(existsSync(join(out, "_/lab/split-pill/index.html"))).toBe(true)
      expect(xml).not.toContain("/play/")
      expect(xml).not.toContain("/lab/")
      expect(home).not.toContain('hreflang="pl"')
      expect(home).not.toContain('data-blob="language"')
      // The testing layer is a lazy chunk, loaded only for a testing address (#170).
      expect(home).not.toContain("data-testing")
      // Selected work is unfinished and not built in production (#182): no section, no
      // heading, no cards, and nothing that points at it.
      expect(home).not.toContain('id="work"')
      expect(home).not.toContain('class="ui-work"')
      expect(home).not.toContain('class="type-micro work-heading')
      expect(home).not.toContain("#work")
      // Nor are the project pages: no directory, no sitemap entry, no link from the home page
      // or the CV.
      expect(existsSync(join(out, "work"))).toBe(false)
      expect(existsSync(join(out, "_/work"))).toBe(false)
      expect(xml).not.toContain("/work/")
      expect(home).not.toContain('href="/work/')
      // The CV's blob in production: no language control (English only), the PDF and the
      // sections, and nothing that leads to the work (#183).
      const cvPage = readFileSync(join(out, "cv/index.html"), "utf8")
      expect(cvPage).not.toContain('data-blob="language"')
      expect(cvPage).not.toContain('href="/work/')
      expect(cvPage).not.toContain("#work")
      expect(cvPage).toContain('data-blob="pdf"')
      expect(cvPage).toContain('data-blob="home"')
      // With the language gone the theme is the CV's one setting: it stands in the menu,
      // with no `settings` row to unfold it (ADR 0012, amended 16 Dec 2026).
      expect(cvPage).toContain('data-blob="theme"')
      expect(cvPage).not.toContain('data-blob="settings"')
      expect(home).not.toContain('data-blob="settings"')
      const redirects = readFileSync(join(out, "_redirects"), "utf8")
      expect(redirects).toContain("/pl / 301")
      expect(redirects).toContain("/pl/* / 301")
      for (const entry of listed) {
        const pathname = new URL(entry.loc).pathname
        expect(emitsNoindex(pathname, true), entry.loc).toBe(false)
        const relative = pathname === "/" ? "index.html" : join(pathname.slice(1), "index.html")
        const html = readFileSync(join(out, relative), "utf8")
        expect(html, entry.loc).not.toContain('name="robots" content="noindex"')
      }
      // The cover that is the home page carries the way back to /t/ (#291); /t/ is the full home
      // page, unlisted: noindex, no canonical, no structured data, out of the sitemap.
      expect(home).toContain("strm.testing.invite")
      expect(home).toContain("#closed")
      const tester = readFileSync(join(out, "t/index.html"), "utf8")
      expect(tester).toContain('name="robots" content="noindex"')
      expect(tester).not.toContain('rel="canonical"')
      expect(tester).not.toContain("application/ld+json")
      expect(tester).toContain("data-track")
      expect(xml).not.toContain("/t/")
      // The design system's catalogue is private on production too (ADR 0025): under /_/ui/,
      // nothing at /ui/, and its links stay inside the prefix.
      expect(existsSync(join(out, "ui"))).toBe(false)
      const catalogue = readFileSync(join(out, "_/ui/index.html"), "utf8")
      expect(catalogue).toContain('name="robots" content="noindex"')
      expect(catalogue).toContain('href="/_/ui/primitives/"')
      expect(readFileSync(join(out, "_/ui/primitives/index.html"), "utf8")).toContain(
        'href="/_/ui/"'
      )
      expect(xml).not.toContain("https://strm.dev/ui/")
      expect(xml).not.toContain("/404")
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })
})
