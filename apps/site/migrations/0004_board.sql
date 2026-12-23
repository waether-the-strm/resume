-- The game's shared board (#317, ADR 0021). Two tables:
--   board_runs  one row per game started: the server's own clock for the game, used once when
--               the time is saved. Rows older than a day are swept on the next start.
--   board       one row per saved time. A row is hidden from the panel, never deleted.
-- `stage` keeps the previews' times apart from production's: they share this database.
-- Times are milliseconds since the epoch (runs) or SQLite datetime('now') (board): UTC.

CREATE TABLE IF NOT EXISTS board_runs (
  id TEXT PRIMARY KEY,
  stage TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX IF NOT EXISTS board_runs_started ON board_runs (started_at);

CREATE TABLE IF NOT EXISTS board (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stage TEXT NOT NULL,
  name TEXT NOT NULL,
  ms INTEGER NOT NULL,
  run_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  hidden_at TEXT
);
CREATE INDEX IF NOT EXISTS board_top ON board (stage, hidden_at, ms);
