-- Invitations deleted from the panel (#532, ADR 0029). As 0003 says, a row is never removed, so
-- a used key stays on record: deleting only marks it. A deleted invitation was revoked first and
-- keeps `revoked_at`, so its link stays closed; the panel hides it from its two views, lists it
-- under Deleted and cannot restore it. UTC without a zone, as the other dates.

ALTER TABLE invites ADD COLUMN deleted_at TEXT;
