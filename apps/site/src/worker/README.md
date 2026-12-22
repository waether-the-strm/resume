# The Worker's feedback code

The review panel is `/_/feedback/` (`feedback.ts` handler, `feedback-data.ts` reads D1,
`feedback-page.ts` renders, `feedback-environment.ts` turns a session's device and place into the
line under each note). `feedback-fixture.ts` holds fake rows for tests and local screenshots; the
page is rendered from them with `renderPage(buildReport(fixtureRows(), now, fixtureConfig))`.

The panel is drawn inside the private frame (#496, `private-frame.ts`): the rail, the phone's bar
and Menu, the breadcrumb and the frame's own theme switch (the same `fr-theme` key), and the rail's
numbers come from what the page has read (`countsOf` in `private-overview.ts`). The page has three
parts, each its own room: `/_/feedback/` (the notes), `/_/feedback/invites/` and `/_/game/board/`
(the sections that used to be folded at the end of the notes page). `renderPage(report, {room})`
draws one of them; the notes page sends an old `#fr-invites` or `#board-h` hash to its room.

The notes page is one calm page (#338, ADRs 0019 and 0020): the header (the exports), a status block
of five tiles (New, Variants, Flags, Devices, Invitations), the persona filter, the variants (one
row of cards beside a rail of labels; with no note at all, one calm line), the notes (one line
each), the invitations (folded: a grid of cards, a filter that dims, a dialog to create them),
sessions without a note, legacy notes. `feedback-status.ts` counts the status lines as data (the
tiles also keep them as hidden text); `feedback-labels.ts` holds their words. A folded section is a
native `details` (it opens with a click and no script); the script opens one that the address names
and remembers each in `localStorage` (`fr-fold`). "New since the last visit" is script only:
`fr-seen` in `localStorage`, copied to `sessionStorage` (`fr-since`) so a reload in the tab keeps
the marks. Nothing is recorded on the server. Controls that need the script are not drawn without
it.

One kind of information has one code everywhere (ADR 0020): a score is a bar in a tone of the scale,
a flag is a badge, a variant is a letter, a device is an icon, a date is day, month and time (the
year in its title), an invitation's state is a tone (revoked is hatched), danger is its own red
(quiet on a button that opens a confirmation, loud only on the confirming button). Every class of
the panel starts with `fr-`.

## The page's code, by section (#357)

`feedback-page.ts` keeps `renderPage` (the head, the notes section's frame, the confirm dialog),
re-exports `esc`, `formatDate`, `formatDuration` and `inviteHref`, and joins the sections' style and
script. The rest is in `feedback-page/`, one file for each section of the page:

| File             | Holds                                                                                                                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status.ts`      | `renderStatus`: the five tiles; their style; the "new since the last visit" script                                                                                                                                                                    |
| `variants.ts`    | `renderMatrix`: the rail, the cards (folded to strips by the script), the quotes, the key popover; the empty line; its style and script                                                                                                               |
| `notes.ts`       | the view toggle, the pager, `renderNote` (a one-line row and the open note), `deviceCell`; the reader's script                                                                                                                                        |
| `invites.ts`     | `renderInvites`, `inviteHref`; the Active and Revoked views and the state filter (both in the address), the cards, the selection bar and the create dialog; create/copy/revoke/restore/delete, one or many; the deleted list and the link to sessions |
| `board.ts`       | `renderBoard`: the game's shared board (#317, ADR 0021), every time by stage, folded; Hide after the confirm dialog                                                                                                                                   |
| `quiet-lists.ts` | `renderSilent` (sessions without a note), `renderLegacy` (the first form's notes): rows of the notes' grid (`fr-quiet-row`)                                                                                                                           |
| `codes.ts`       | the shared codes, below                                                                                                                                                                                                                               |
| `shared.ts`      | `esc`, `formatDate`, `formatDuration`, the persona filter, `noteId`, `isoAt`; the base style, buttons, folds, confirm dialog, delete, motion, fold and theme scripts                                                                                  |

A section's style and script are exported as constants (`notesStyleCards`, `invitesScript`, ...).
The original sheet and script interleave sections, so a section may have more than one slice; the
order in which `feedback-page.ts` joins them (`STYLE`, `SCRIPT`) is the order of the single string
it replaced, and changing it changes the cascade. The page's snapshot test was removed with #358:
the panel now changes on purpose, section by section.

| `codes.ts` | see below |

`codes.ts` holds the codes every section shares (#358): the colour block (the only hex colours of
the panel), `flagBadge`, `letterMark`, `deviceIcon`, `shortDate`, `shortDay`, `scoreTone`. Sections
apply them; they do not redraw them.

## Sample sessions in the real panel (#330)

`scripts/feedback-samples.sql` inserts six fake sessions (`sample-…`, tester names `Sample · …`)
with and without an environment. The database is the production D1 `strm-telemetry`, so remove them
before testers arrive. From `apps/site`:

```
pnpm exec wrangler d1 execute strm-telemetry --remote --file scripts/feedback-samples-remove.sql
pnpm exec wrangler d1 execute strm-telemetry --remote --file scripts/feedback-samples.sql
```

Run the remove file first: applying the samples twice duplicates the rows. To take them away, run
only the remove file (it deletes every session whose id starts with `sample-`, and their mail rows).
`feedback-samples.test.ts` parses every payload with `readStored`, so the samples cannot drift from
the schema.

## What the site measures about its own use (ADR 0022)

`usage.ts` is `POST /api/usage`: batches of events from the cover and its game, one row per event in
`usage_events` (migration 0005), each with the stage of its host. The list of events and their
fields is `../lib/usage.ts`; the handler keeps what the list allows and drops the rest. The
browser's side is `../scripts/usage.ts`.

Nothing of the request is stored but three things on the `visit` event: the browser's and the
system's family, without versions (an app's own web view is its app, "Facebook", "Instagram", or
`in-app` when it does not name itself), and the country, the two capital letters of
`request.cf.country` (none for an unknown country, Cloudflare's `XX` and `T1`, and on a local
server). Whatever the page sends for these three is dropped. `Sec-GPC: 1` and `DNT: 1` are answered
204 and not stored. The answer is 204 whether or not the batch was kept; a failed write (the table
is missing until the migration is applied) is logged as `store_failed`. Rows older than 180 days are
swept by one request in fifty.

The rows are read in the Usage room, `/_/usage/` (#415), from this stage's rows only, over `?days=7`
(the default), `30` or `all` (180). By default `private-usage.ts` draws what to look at from
`usage-findings.ts`: at most three frictions, the path in five steps and a text to copy for an AI,
each friction against the period before (so twice the period is read), for `?device=phone`,
`desktop` or all devices (with all devices, a card's sketch is the device most of its affected
visits used, and a line under it says the split). `?view=numbers`, the link "Every count", draws
every count of `usage-reading.ts` in four tabs (`?tab=path`, `cover`, `game`, `audience`), for the
same device switch. Each value with a direction is judged by `usage-standard.ts` (good, "look at
this", or too few to judge), with its move since the period before; each tab ends with the
standard's table. They are also read as an export: `GET /_/api/usage.json?stage=production&days=30`,
behind the panel's password. `stage` is `production` (the default), `preview` or `local`; `days` is
1 to 180, 30 by default. The answer is `{ stage, days, rows }` oldest first, at most 20 000. When
migration 0005 is not applied the export answers 503 in JSON. The panel's footer links to it.

Tagged links (#530): the `visit` event carries `source`, `medium` and `campaign` when the visit
arrived by a link with `utm_` tags that the registry (`../lib/campaigns.ts`; what each means is
`../lib/campaign-meanings.ts`, for the room only) knows; any other value is dropped by the tracker
and by the contract. The tracker reads them as it starts, before the page's load; the traffic
sender, after the load, reads the address for its page view and then takes the `utm_` parameters out
of the address bar (`cleanTags`), keeping every other parameter and the hash. The Audience and
health tab counts visits by source and campaign (only when there are any; the text copied for an AI
gains the same lines) and ends with "Make a tagged link", a builder fed from the registry, always on
production's origin.

Reading the rows: a visit may have several `leave` rows (a tab hidden and shown again). `activeMs`
is cumulative, so the last one (the largest `atMs`) is the visit's end; its `atMs` counts the time
away too, which is why it can be hours. Past eight `leave` rows a visit sends no more.

Opening the panel sets `localStorage` `strm-measure` to `off`, so Jan's own browser is not counted.
The tracker already honours that key.

`usage-fixture.ts` is a deterministic set of sample visits for the design of the reading and for
tests. Nothing serves it in production.

Locally (`pnpm dev`, the Playwright server) the rows are held in memory by `preview-telemetry.mjs`.
A browser driven by a program is not measured, so a test that wants to see a batch takes the mark
off first (`tests/specs/usage.spec.ts`).

## Traffic, forwarded to Umami (#528)

`traffic.ts` is `POST /api/page`: a page view, or one of three named events (`game-start`,
`contact`, `cv-download`), forwarded to Umami's hosted panel by the Worker. Umami's script is never
loaded: the page's sender (`../scripts/traffic.ts`, started by `Base.astro`) posts to the site's own
address only, and the shape of a report is `../lib/traffic.ts`, shared by both sides. The sender is
fetched only after the page's `load`, at idle, so a visit that leaves before then reports no page
view; the cover announces the game's start as a window event (`TRAFFIC_SIGNAL`), lost if it comes
before the sender has loaded.

The Worker forwards only from production and only when `UMAMI_WEBSITE` is set (`wrangler.jsonc`; not
a secret). Not for `Sec-GPC: 1` or `DNT: 1` (the same `asksNotToBeTracked` as `/api/usage`; the page
holds back by `measuringOff`), never for a path under `/_` or `/t`. A report carries the path with
only the five `utm_` parameters, the referrer's origin, the title, the language and the screen size;
anything else is refused. The Worker sets `website` and `hostname` itself and sends the visitor's
user agent as a header and their address, shortened (an IPv4 address without its last octet, an IPv6
address to its first 48 bits), as the payload's `ip`: from a Worker, Umami ignores `X-Forwarded-For`
and would see Cloudflare's address instead. The answer is 204 whether or not anything was forwarded
and does not wait for Umami (`waitUntil`); Umami's answer is dropped. The rate limit is
`USAGE_LIMIT`, under keys of its own. Tests use a fake `fetch`; locally nothing is forwarded.

## The private part, `/_/`, and its gate (ADR 0025)

Everything private is under `/_/`: the index, the panel at `/_/feedback/`, its API under `/_/api/`,
the Usage room at `/_/usage/`, and a placeholder page for each room not built yet
(`private-rooms.ts`). The old `/_feedback-review` redirects. `handlePrivate` (`private.ts`) is the
one way in: every request under `/_` asks `authorize` (`feedback-auth.ts`) before its address is
looked at, and every answer, refusals and misses included, carries `private, no-store`,
`noindex, nofollow`, `x-frame-options: DENY` and `no-referrer`. The gate:

- with `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` and `ACCESS_EMAIL` set (production), only a valid
  Cloudflare Access token for that one address opens it (`access.ts`); the password does not;
- with none of them set (previews, local), it is Basic auth on `FEEDBACK_PASSWORD`, as before;
- with only some of them set, nobody gets in.

The private pages (ADR 0025): a production build moves `lab/`, `ui/` and `work/` to `_/lab/`,
`_/ui/` and `_/work/` (`movedUnderPrivate`), so nothing is left at their public paths, and the
Worker serves them from the assets binding only after the gate. `/_/work/` is a private 404 until a
project page is built. Previews and local builds keep them at `/lab/`, `/ui/`, `/work/`, open.

Setting up Access, once (Jan; #424):

1. Zero Trust dashboard, Settings, Authentication, Login methods: add **GitHub**. It asks for a
   GitHub OAuth app: on GitHub, Settings, Developer settings, OAuth Apps, New OAuth App, with the
   homepage `https://<team>.cloudflareaccess.com` and the callback
   `https://<team>.cloudflareaccess.com/cdn-cgi/access/callback`. Paste its Client ID and a new
   client secret into Cloudflare and press Test.
2. Access, Applications, Add an application, **Self-hosted**: the domain `strm.dev` with the path
   `_/*`, and a second destination `strm.dev` with the path `_`. Login methods: GitHub only, with
   instant auth. A policy **Allow** that includes **Emails**: the address GitHub gives Access (the
   Test in step 1 shows it).
3. From the application's overview, copy the **Application Audience (AUD) tag**. Then, from
   `apps/site`: `wrangler secret put ACCESS_TEAM_DOMAIN` (`<team>.cloudflareaccess.com`),
   `wrangler secret put ACCESS_AUD`, `wrangler secret put ACCESS_EMAIL`. In the application's
   settings, check that its cookie is `HttpOnly` and `SameSite=Lax` (or `Strict`): the panel refuses
   a write whose `Origin` is another site, but lets through one with no `Origin`, so the cookie must
   not travel with a cross-site request.
4. Open `https://strm.dev/_/`: GitHub asks once, then the index.

The way back. If the three secrets are set and something in Access is wrong, every request under
`/_/` gets 403, Jan's too. Deleting **all three** (`wrangler secret delete ACCESS_TEAM_DOMAIN`, then
`ACCESS_AUD`, then `ACCESS_EMAIL`) brings the password back. With one or two of them left, nobody
gets in. The team's domain is compared in lower case, with or without `https://`.
