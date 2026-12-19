# The Worker's feedback code

The review panel is `/_/feedback/` (`feedback.ts` handler, `feedback-data.ts` reads D1,
`feedback-page.ts` renders, `feedback-environment.ts` turns a session's device and place into the
line under each note). `feedback-fixture.ts` holds fake rows for tests and local screenshots; the
page is rendered from them with `renderPage(buildReport(fixtureRows(), now, fixtureConfig))`.

The page is one calm page (#338, ADRs 0019 and 0020): the header (a theme switch and the exports), a
status block of five tiles (New, Variants, Flags, Devices, Invitations), the persona filter, the
variants (one row of cards beside a rail of labels; with no note at all, one calm line), the notes
(one line each), the invitations (folded: a grid of cards, a filter that dims, a dialog to create
them), sessions without a note, legacy notes. `feedback-status.ts` counts the status lines as data
(the tiles also keep them as hidden text); `feedback-labels.ts` holds their words. A folded section
is a native `details` (it opens with a click and no script); the script opens one that the address
names and remembers each in `localStorage` (`fr-fold`). "New since the last visit" is script only:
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

| File             | Holds                                                                                                                                                                |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status.ts`      | `renderStatus`: the five tiles; their style; the "new since the last visit" script                                                                                   |
| `variants.ts`    | `renderMatrix`: the rail, the cards (folded to strips by the script), the quotes, the key popover; the empty line; its style and script                              |
| `notes.ts`       | the view toggle, the pager, `renderNote` (a one-line row and the open note), `deviceCell`; the reader's script                                                       |
| `invites.ts`     | `renderInvites`, `inviteHref`; the cards, the filter and the create dialog (a footer that stays in view); create/copy/revoke                                         |
| `board.ts`       | `renderBoard`: the game's shared board (#317, ADR 0021), every time by stage, folded; Hide after the confirm dialog                                                  |
| `quiet-lists.ts` | `renderSilent` (sessions without a note), `renderLegacy` (the first form's notes): rows of the notes' grid (`fr-quiet-row`)                                          |
| `codes.ts`       | the shared codes, below                                                                                                                                              |
| `shared.ts`      | `esc`, `formatDate`, `formatDuration`, the persona filter, `noteId`, `isoAt`; the base style, buttons, folds, confirm dialog, delete, motion, fold and theme scripts |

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

## The private part, `/_/`, and its gate (ADR 0022)

Everything private is under `/_/`: the index (`private.ts`), the panel at `/_/feedback/`, its API
under `/_/api/`. The old `/_feedback-review` redirects. Every request under `/_/` goes through
`authorize` (`feedback-auth.ts`) first:

- with `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` and `ACCESS_EMAIL` set (production), only a valid
  Cloudflare Access token for that one address opens it (`access.ts`); the password does not;
- with none of them set (previews, local), it is Basic auth on `FEEDBACK_PASSWORD`, as before;
- with only some of them set, nobody gets in.

Setting up Access, once (Jan):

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
   `wrangler secret put ACCESS_AUD`, `wrangler secret put ACCESS_EMAIL`.
4. Open `https://strm.dev/_/`: GitHub asks once, then the index.
