# The Worker's feedback code

The review panel is `/_feedback-review` (`feedback.ts` handler, `feedback-data.ts` reads D1,
`feedback-page.ts` renders, `feedback-environment.ts` turns a session's device and place into the
line under each note). `feedback-fixture.ts` holds fake rows for tests and local screenshots; the
page is rendered from them with `renderPage(buildReport(fixtureRows(), now, fixtureConfig))`.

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
