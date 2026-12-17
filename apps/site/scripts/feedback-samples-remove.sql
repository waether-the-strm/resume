-- Removes the sample sessions added by feedback-samples.sql (#330). Safe to run at any time.
DELETE FROM feedback_mail WHERE session_id LIKE 'sample-%';
DELETE FROM events WHERE session_id LIKE 'sample-%';
