-- Invitations for testers (#291). One row per tester link: https://strm.dev/t/?tester=Ada&k=KEY.
-- The key is the secret in the link; a row is revoked, never deleted, so a used key stays on
-- record. Dates are SQLite datetime('now'): UTC, without a zone. Applied with the other
-- migrations; do not put a secret in this file.

CREATE TABLE IF NOT EXISTS invites (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  variant TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  first_seen_at TEXT,
  last_seen_at TEXT,
  revoked_at TEXT
);
