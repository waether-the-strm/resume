-- What the site measures about its own use (ADR 0022): one row per event of a visit.
--   visit    a random id made in the page for one load of it, kept nowhere else. It joins the
--            events of that load and nothing more: no address, no user agent, no cookie.
--   page     the page that reported (cover, play).
--   type     the event; the list is in apps/site/src/lib/usage.ts.
--   at_ms    milliseconds since the page started.
--   payload  the event's fields as JSON: words from fixed sets, whole numbers, yes or no.
-- `stage` keeps the previews' visits apart from production's: they share this database.
-- Rows older than 180 days are swept by the Worker.

CREATE TABLE IF NOT EXISTS usage_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  stage TEXT NOT NULL,
  visit TEXT NOT NULL,
  page TEXT NOT NULL,
  type TEXT NOT NULL,
  at_ms INTEGER NOT NULL,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS usage_events_time ON usage_events (stage, received_at);
CREATE INDEX IF NOT EXISTS usage_events_visit ON usage_events (visit, at_ms);
