# 0022. The site measures its own use, anonymously, in its own database

Status: accepted, 19 Dec 2026, by Jan; amended by Jan the same day, after the first production rows,
on 20 Dec, and on 22 Dec (the last sections). He asked for statistics on the cover and its game
before `v2.0.1`: where a visitor meets friction, whether they manage to start the game and
understand it, which control they pick, on a phone or a desktop, whether they waited for the pill's
hint or pressed before it. Not for him and his friends, who know the page; for a stranger from the
internet. He took the proposed list of signals and the recommended option of each of three questions
(privacy, storage, scope). The points under "Decided by the lead session" are the lead's and are his
to overrule.

This closes the decision half of #49 ("a provider and a consent model") and builds the events seam
of #43.

## Context

Since `v2.0.0` strm.dev serves the cover; `v2.0.1` adds the pill that splits, its hint and a game.
All of it was tuned on Jan's hardware and a few friends'. Nothing says what a stranger does: leaves
without a touch, presses before the hint, tears the pill and picks nothing, starts the game and
never moves the paddle.

The Worker already has a database (D1 `strm-telemetry`), rate-limit bindings and a private panel.
The testing layer writes to that database, but its events carry a tester's name and an invitation:
it is a different thing, with consent given in person.

## Decision

**What is measured is the funnel of one visit**, as answers to questions, not a stream of raw
movement:

| Question                      | Signal                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------ |
| Who came                      | width class, pointer and hover, theme, reduced motion, sound, the kind of place they came from   |
| Did they wait for the hint    | the hint's moment at each press, and how far the hint had got                                    |
| Which animations they played  | the split, the strain (how long, torn or eased back), the merge by itself, how many times        |
| What they chose from the pair | the game, the CV or nothing, and after how long                                                  |
| Did the game start            | the start, its loading time, stones on the GPU or the CSS blocks, and why                        |
| Did they understand it        | time to the first launch and the first move, balls lost, finished or left, and how far they were |
| Which control                 | mouse, touch or keys: the first, the one used most, the changes                                  |
| What then                     | the time saved or not, another game, the menu, settings changed, the way out                     |
| What the page is for          | the CV opened                                                                                    |
| Where it broke                | scripts that failed, a lost WebGL context, a frame-rate class, presses on things that do nothing |
| Was it a person               | the first input of any kind; a visit that ends without one says so                               |

The list of events and their fields is code: `apps/site/src/lib/usage.ts`. It is the contract; the
table above is its summary.

**Anonymous by construction.**

- A visit is one load of a page. Its id is random, made in the page and kept nowhere: no cookie, no
  storage. Two visits by one person cannot be joined, so nobody can be followed, and the site cannot
  tell whether someone came back.
- A field is one of a fixed set of words, a whole number within bounds, or yes/no. The two
  exceptions are the fields of a script error (its first 120 characters and the file's name), which
  name our own code. A unit test fails when another free-text field appears.
- Not collected: the address (it is read for the rate limit and not stored), the user agent, the
  referring address (only its kind: direct, search, social, internal, other), the exact size of the
  window, pointer paths, recordings, anything typed. The name on the game's board stays where it is
  (ADR 0021) and is not joined to a visit.
- A visitor who asks not to be tracked is not measured: Global Privacy Control and Do Not Track are
  honoured in the page (nothing is sent) and again in the Worker (nothing is stored). A browser can
  also turn it off for itself: `localStorage` key `strm-measure` set to `off`, which is what the
  note's switch will write (#152) and what Jan's own browsers use.
- No consent banner: nothing is stored on the visitor's device and nothing identifies them. This is
  the lead's reading, not legal advice. What the site owes instead is the plain note of #152: what
  is measured, why, and how to turn it off.

**In the site's own database, behind its own endpoint.** `POST /api/usage` on the same Worker writes
one row per event to a table of its own, `usage_events` (migration 0005). No outside provider: the
events are specific to this page, and the place they are read is Jan's panel.

**This release ships the collecting.** The reading (a tab in the panel, which becomes Jan's
dashboard) follows, on real rows. Until then the rows are exported.

## Decided by the lead session

- **A table and a route of their own**, not the testing layer's `events` and `/api/telemetry`: the
  panel reads every row of `events` as a tester's session, and a tester's rows are deleted by
  session. Anonymous visits would show up there as silent sessions.
- **The browser's and the system's family, without versions** ("Safari", "iOS"), written by the
  Worker onto the `visit` event from the user agent, which is then dropped. Without it an error
  cannot be placed. The page cannot set these two fields.
- **Rows are kept 180 days**, then deleted by the Worker (one request in fifty sweeps).
- **Every row carries the stage of its host** (`production`, `preview`, `local`), as on the board:
  previews share production's database.
- **Not measured at all:** a browser driven by a program (`navigator.webdriver`), the game's bot
  (`?play=bot`), the tester path and the labs. Nothing is sent before the first sign of a person,
  except one batch on leaving: a machine that loads the page writes one batch at most.
- **The pill and the game do not know the tracker.** They are handed a `report` function and call
  it; the cover wires it. A page that does not start the measuring measures nothing.
- **The page is never in the way of itself:** the endpoint answers 204 whether or not it stored
  anything, the page never retries, and a failed send is silent.

## Options rejected

- **An outside provider** (Plausible, Fathom, Cloudflare Web Analytics): good at page views, which
  is not the question; the events here would be custom ones in someone else's table, and the
  dashboard is to be Jan's panel.
- **A visitor id in storage or a cookie**, to see returns: it is what makes a consent banner
  necessary and a person followable. Returning visits are not worth that.
- **Recordings, heat maps, pointer paths:** far more data than the questions need, and not something
  this site would do to a visitor.
- **One summary row per visit, sent on leaving:** the last message of a page is the one most often
  lost, on phones above all. Events go in small batches as they happen.
- **The testing layer's table:** see above.

## Consequences

- Jan applies migration 0005 to the remote database before rows are stored:
  `pnpm --filter @strm/site exec wrangler d1 migrations apply strm-telemetry --remote`. Until then
  the endpoint answers 204 and logs a failed write.
- The cover loads the tracker with its first script: about 2 KB gzip. The list of events stays in
  the Worker.
- A new event or field is added in `lib/usage.ts` first. A field that is a word, a bounded number or
  yes/no is an edit; free text, or anything that could name a person, a device or a place, is a
  decision for Jan.
- The note of #152 is owed before or soon after the first rows from strangers; whether it holds
  `v2.0.1` is Jan's.
- Numbers from this table are for improving the page. None of them is a claim about Jan, and none
  goes into copy ("Facts only").

## Amended, 19 Dec 2026: a country code, and telling visitors where a thing is recorded

After the first production rows (20 visits, the link shared among friends) Jan decided two things.

**A visit carries a country code.** The Worker writes `visit.country`: the two letters Cloudflare
gives with the request (`request.cf.country`), nothing finer. The page never sends it, and a value
sent by the page is dropped, as with `browser` and `os`. No region, no city, no address: the IP is
still used only for the rate limit and still never stored. An unknown country, or one of
Cloudflare's special values, is stored as no country.

Why: his own visits came from one country and his friends' from another, and nothing in the rows
could tell them apart; later it says where strangers come from. It is recorded without asking: a
country does not identify a person, and a visit stays what it was, one load of a page with an id
kept nowhere. This is the "anything that could name a place is a decision for Jan" of the
consequences above, decided.

**Visitors are told what is recorded at the place where it is recorded**, one thing at a time, when
the site starts needing it, and not in one page of everything up front. The first place is the
game's board, where a visitor types a name: there the site says what saving does, and a visitor who
does not want their name shown is not shown by name. The rows gave a reason of their own: a time on
the board equals that game's `scoreMs` to the millisecond, so a name on the board can be joined to
one visit. The first decision of this record ("nobody can be followed") holds for a visitor who
saves nothing; for one who signs a time, the site says so or stops carrying what makes the join
exact. The wording, what a visitor who declines sees, and the note that gathers these places (#152)
are Jan's and are decided as each is built.

Not changed: no cookie, no storage, Global Privacy Control and Do Not Track honoured, 180 days.

## Amended, 20 Dec 2026: a name is not joined to a visit

Jan, on a render of the game's end card with three variants of the name field, and after asking
whether a name a visitor typed may be joined to what the site measured of their visit.

**The name on the board.** The end card says in one line what saving does: the name and the time are
shown to everyone. Under it a box, off by default: show only my first letter. Ticked, the time is
saved under the first letter and three marks, and that form is made in the page, so the name never
leaves the browser. Typing a name and saving it, with that line beside the field, is the visitor's
own act; nothing more is asked. Rejected: the line alone (no way between a full name and no entry),
and a box that must be ticked to show the name (most of the board would be initials).

**A name is never joined to a visit.** Putting a name on a board agrees to a name on a board, not to
having a visit read under that name, and among people Jan knows a first name is enough to know who
it is. So the measuring stops carrying what made the join exact: a game's times in the usage rows
are rounded to the second. The analyses use no names: counts and times only. The first decision of
this record stands for every visitor: nobody is followed.

**Testers are the one exception, and it is theirs to grant.** A tester is invited by name. In the
welcome Jan asks whether what the site measures of their session may be joined to their name, and
says why: the whole picture of a session, and a way to ask them about a difficulty they met. Without
that consent nothing is joined. This is recorded here and built later (#452).

## Amended, 22 Dec 2026: page views also go to Umami, reduced, through the site's own Worker

Jan chose a panel for traffic beside the site's own rows (#516): where visits come from, by address
and by campaign, and which pages they open. The rows stay the source for what a visit did. The
option rejected above ("an outside provider") was rejected for behaviour, and still is: no event of
the cover or the game leaves the site, except three named moments (a game started, a contact link
followed, the CV's file downloaded).

**How (#528, the lead's design).** Umami's script is never loaded and the browser never talks to
Umami. The page posts a small report to the site's own Worker, and the Worker builds what Umami
gets. A third party's code running first-party on every page was the alternative, and was not taken.

**What leaves, and what never does.**

- The path, with only the five `utm_` parameters; no other parameter, no hash.
- The referrer as an origin only; the page's title, the browser's language, the screen's size.
- The visitor's address, shortened first (an IPv4 address without its last part, an IPv6 address to
  its first 48 bits), and the user agent: Umami needs them to tell countries and sessions apart.
- Nothing from the private part or the tester path: an invitation's key is in that address.
- Nothing for a visitor who is not measured: the same rule as the rows, in the page and again in the
  Worker (Global Privacy Control, Do Not Track, the stored switch).
- Nothing from a preview or a local server.
- No cookie, no storage, no identifier of the site's; what Umami answers is thrown away.

**It costs the page nothing before its load.** The first build delayed the finished paint on the
phone profile by about half a second, and CI's budget caught it. The sender is now fetched at idle
after the page's `load`. The price, accepted: a visit that leaves before the load reports no page
view to Umami (the rows still see it), and a contact link pressed in the first moments is not
counted.

**A link's tags are kept with a visit (#530).** A `visit` row gains a source, a medium and a
campaign, read from the address the visit arrived with and held to a written list
(`apps/site/src/lib/campaigns.ts`): a word that is not on the list is not kept. A tag names a
channel or a campaign, never a person or one recipient; whether a link may name a company is a
separate decision (#540). Once read, the tags leave the address bar, so a link copied from it does
not carry someone else's tag. Umami gets whatever tags a link carried, cut short.

**For the note to visitors (#152):** the site now tells one outside service which page was opened
and from which site the visitor came. The words are Jan's.

Options rejected: Google Analytics (cookies, so a consent banner, #516); Umami's own script served
from the site's address (a third party's code, run as the site's); sending the whole address of the
visitor (Umami needs a country, not a person).
