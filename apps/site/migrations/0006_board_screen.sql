-- The game's two boards (#317): narrow screens and wide ones (src/lib/board-screen.ts).
--   screen  "narrow" or "wide": which board the time is on. The times saved before the split go
--           on the narrow board (Jan, 19 Dec 2026); their size is unknown.
--   w, h    the board's size when the time was set, in CSS pixels (the narrowest width the game
--           was played at), kept for a third board or a fair conversion later. NULL for the times
--           saved before the split.
-- Adding columns leaves the code before it working, so this is applied before the release.

ALTER TABLE board ADD COLUMN screen TEXT;
ALTER TABLE board ADD COLUMN w INTEGER;
ALTER TABLE board ADD COLUMN h INTEGER;
UPDATE board SET screen = 'narrow' WHERE screen IS NULL;
CREATE INDEX IF NOT EXISTS board_screen_top ON board (stage, screen, hidden_at, ms);
