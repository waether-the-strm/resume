# The Worker's feedback code

The review panel is `/_feedback-review` (`feedback.ts` handler, `feedback-data.ts` reads D1,
`feedback-page.ts` renders, `feedback-environment.ts` turns a session's device and place into the
line under each note). `feedback-fixture.ts` holds fake rows for tests and local screenshots; the
page is rendered from them with `renderPage(buildReport(fixtureRows(), now, fixtureConfig))`.

The page is one calm page (#338, ADR 0019): header, a status block, the persona filter, the variants
(folded), the notes, the invitations (folded), sessions without a note, legacy notes.
`feedback-status.ts` counts the status lines as data; `feedback-labels.ts` holds their words. A
folded section is a native `details` (it opens with a click and no script); the script opens one
that the address names and remembers each in `localStorage` (`fr-fold`). "New since the last visit"
is script only: `fr-seen` in `localStorage`, copied to `sessionStorage` (`fr-since`) so a reload in
the tab keeps the marks. Nothing is recorded on the server.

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
