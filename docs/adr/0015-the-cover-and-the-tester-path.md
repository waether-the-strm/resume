# 0015. The cover until the premiere, and the tester path with invitation keys

Status: accepted, 16 Dec 2026, by Jan (the shape and the answers below). The points marked _default_
were settled by the lead session and are open to Jan's review on the render. Plan and hand-off:
#291.

## Context

The premiere of v2 is Monday 11 January 2027 (#234). The cutover to v2 (#47) was ready on 16 Dec,
which would have put the full site in front of everyone weeks before it is announced. Jan asked for
a soft start instead: until the premiere strm.dev shows a **cover**, and testers get the full site
with the testing layer through a link that carries a short **invitation key**. Each link is
registered, the panel shows whether it was opened and whether feedback came back, and a visitor who
types `?test` gets nothing. The gate need not be strong, only sensible.

Until now the testing layer opened for any address with `?tester=`, `?test` or `?fl=`, and the link
generator in the panel kept the links it issued only in the browser's localStorage.

The rules that bind the answer: the rendered HTML is the product (ADR 0009), a switch changes what
is built and hides nothing with a script (ADR 0013), and pages are static files served before the
Worker runs (ADR 0002).

## Decision

**The cover is a stage question.** `showsCover(stage)` in `lib/stage.ts` is true for production
only. Where it is true, `/` is the cover and `/cover/` is not shipped. Where it is false (previews,
local), `/` is the home page and the cover is built at `/cover/`, `noindex`, so that it can be
designed and reviewed.

**The cover is a finished page.** One viewport, no scroll: the intro's sky, the title "How to build
a page", one line, the date of the premiere, a button to the CV and a slim blob. All of it is in the
HTML, the stars included: they are drawn at build time by the generator the intro uses
(`lib/sky.ts`). The number of days left and the twinkle are a layer on top. The date lives in one
place (`lib/premiere.ts`).

**The cover is indexed** (Jan). It carries the site's title, description, canonical address and
structured data, as the home page did. A `noindex` would take the front page out of search for the
four weeks before the CV mailing.

**Testers get the full site at `/t/`.** It is the same `Home` component, built on every stage,
`noindex`, outside the sitemap, without a canonical address or structured data. The Worker runs
first on `/t` and `/t/*` and looks the key up in D1: a known key that is not revoked gets the page,
anything else is redirected to `/`. Previews and production run the same gate, because they are one
Worker with one database.

**A link carries the name and the key** (Jan): `https://strm.dev/t/?tester=Ada&k=7KQ2MX`, with
`&copy=<variant>` as before. The key is six characters from an alphabet without lookalikes
(`ABCDEFGHJKMNPQRSTUVWXYZ23456789`), drawn with `crypto.getRandomValues`.

**Invitations live in D1**, table `invites` (migration 0003): key, name, variant, note, created,
first seen, last seen, revoked. The gate writes "seen". The key travels in the `session_start` and
`feedback_submitted` events as an optional field, `inviteKey`, so stored rows stay readable. The
status of an invitation follows by itself: _created_, _opened_ (first seen), _feedback_ (a note
carries its key), _revoked_.

**The panel owns the process.** `/_feedback-review` gets an Invitations view in the place of the
link generator: create, copy the link, the list with status and dates, a filter for "no feedback
yet", revoke. The even split between copy variants stays; it now counts open invitations from D1
instead of links remembered by one browser. The API sits behind the panel's auth: `GET` and
`POST /api/invites`, `DELETE /api/invites/<key>`.

**In production the testing layer needs a key**; on previews it stays open as today, so Jan can work
(_default_). This is a second stage question, `testingNeedsInvite(stage)`, asked where the layer
decides to start.

**The way back** (_default_). The CV's link to the start leads to `/`, which in production is the
cover. A browser that holds an invitation is sent from the cover back to `/t/` by a few inline
lines; a key the gate refuses is forgotten, so there is no loop. A visitor without an invitation is
not affected.

**Defaults for the first version of the cover** (_default_, each to be judged on the render): the
English copy is a working draft; the countdown is a number of days; the blob holds the CV and the
theme, without sound (nothing plays) and without language (the cover is English until #12).

## The premiere day

Delete `showsCover` and let the type checker list the places that asked: `/` becomes the home page
and `/cover/` goes away. `/t/` and the keys stay for as long as testing runs. `testingNeedsInvite`
stays too: after the premiere it is what keeps `?test` on the public page from opening the layer.
The release is `v2.1.0`.

## Options rejected

- **One address, revealed by a script.** Serve the cover and the site from `/` and show the site
  when the address has a key. The full page would sit in the source of the public one, and the
  product would depend on a script: against "HTML is the product".
- **The Worker first on `/`.** It could choose between the cover and the site per request. Every
  visit to the public page would cost a Worker call and a database read, for the sake of a few
  testers.
- **The key alone in the link**, with the name read from the invitation. Shorter, but the static
  page would need a request to learn who the tester is before the layer can greet them. Jan chose
  the name and the key.
- **A `noindex` cover.** See above.
- **Gating the testing layer on previews too.** Previews are where Jan and the agents work; a key
  there is friction without a public to keep out.
- **Refusing telemetry without a valid key at the Worker.** Previews share the Worker and stay
  keyless, so the server cannot tell an uninvited visitor from a preview. The layer not opening is
  the gate; the name of the gate was "sensible", not "strong".
- **A written "feedback" time on the invitation.** The panel already reads every event to build its
  report, so the status is derived there and the telemetry path gets no second write.

## Consequences

- The cutover (#47) ships the cover: strm.dev moves from v1 to the cover, not to the full site. The
  runbook on #47 gains the migration, the checks for `/` and `/t/`, and an invitation in the place
  of `?tester=Jan-test`.
- Migration 0003 is applied by hand to the one database previews and production share. It only adds
  a table.
- Tests run against a local build, where `/` is the home page. What production does (the cover at
  `/`, no `/cover/`, the layer closed without a key) is checked on the production build that
  `seo.spec.ts` already makes.
- The gate is as strong as a six-character key in a link. It keeps the public out and registers the
  testers; it is not access control, and the page's assets are not gated.
