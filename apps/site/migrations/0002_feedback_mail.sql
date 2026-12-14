-- One row per session that has been mailed a feedback note (#175).
-- The daily cap is a count of rows since midnight UTC. It lives in D1 so every
-- isolate sees the same count. Applied with the other migrations; do not put a
-- secret in this file.

CREATE TABLE IF NOT EXISTS feedback_mail (
  session_id TEXT PRIMARY KEY,
  sent_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS feedback_mail_sent ON feedback_mail (sent_at);
