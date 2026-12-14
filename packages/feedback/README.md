# @strm/feedback

The feedback model for a site: one typed config, versioned event schemas with validators, and a sink
contract for sending events. No UI, no copy and no project ids live here; a project supplies all of
that.

Status: F0 of the feedback v2 epic (#254). The widget, the follow-up and the review page are later
issues; this package is what they will build on.

## What is in it

- **Config** (`defineFeedbackConfig`): questions and scales with anchors, personas, variant ids,
  scroll milestones, both feedback languages, feature switches. Plain data, checked once for
  duplicate ids and broken references (`configProblems`).
- **Schema v1** (no `schemaVersion`): the events the first testing layer sends.
- **Schema v2** (`schemaVersion: 2`): `session_start` (rated variant, persona), `feedback_submitted`
  (rated variant, persona, scores `{clarity, level, conviction}`, favourite and reasons, friction,
  signature, submission id) and `followup_answered` (submission id, question id, chips, text).
- **Validators**: `parseEvent(input, config)` for a request body, `readStored(json, config)` for a
  stored row. Both return a tagged union, `{ version: 1, event } | { version: 2, event }`, or
  `null`. Ids are checked against the config, so a project's variants and milestones are never
  hard-coded here.
- **Sinks**: `EventSink { send(event): void | Promise<void> }`, `createHttpSink(path)` for the
  Worker endpoint, and `createEventBus(sessionId, sinks)` so every sink gets the same session id.

## Using it in another project

1. Write a config: `defineFeedbackConfig({ ... })`, in the project, next to its copy.
2. In the browser, make one session id, build a bus with the sinks you want
   (`createEventBus(id, [createHttpSink("/api/telemetry")])`), and `emit` events.
3. In the Worker, validate the request body with `parseEvent(JSON.parse(body), config)`; store
   `result.event` and reject `null`. Keep the body limit (`bodyWithinLimit`) and the rate limit in
   the handler. `apps/site/src/worker/telemetry.ts` is the reference handler.
4. Reading: `readStored(row.payload, config)` keeps old rows readable as v1.
5. The review reads through the same `readStored`. The rules it reads a note by are pure functions
   here, so a project's review and its follow-up (F3) share them: `flagsFor` (understands but not
   convinced, feels junior, quick scan; `FLAG_RULES` holds the numbers), `summariseVariants` (per
   variant: testers, favourite votes with reasons, each decision scale as counts, an average only
   from `MIN_FOR_AVERAGE` notes), `filterByPersona` and `nextVariant` (the balanced rotation of the
   link generator). The page itself, with its words, is the project's.

Another analytics provider is another `EventSink`; nothing here depends on one.

## Tests

`pnpm --filter @strm/feedback test` (node:test, next to the code).
