-- Temporary testing notes and reading events (#165). Applied to the D1 database
-- bound as TELEMETRY_DB in wrangler.jsonc. The data is used only to improve the site.

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  event TEXT NOT NULL,
  session_id TEXT NOT NULL,
  payload TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS events_session ON events (session_id, received_at);
