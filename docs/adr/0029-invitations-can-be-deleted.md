# 0029. Invitations can be deleted from the panel, and their rows are kept

Status: accepted, 22 Dec 2026. Decided by Jan on #532, after using the Invitations room.

## Context

An invitation was revoked, never deleted (`0003_invites.sql`): the key stays on record, so a link
that was handed out can always be traced. The room then only grows: test links and mistakes stay in
view for good, and Jan asked to get rid of them.

The D1 database is shared by production and the previews, and migrations are applied by hand.

## Decision

- **Delete exists only for a revoked invitation**, one or many, after one confirmation that names
  the count.
- **The row is kept.** Migration `0007` adds `deleted_at`; deleting sets it. `revoked_at` stays, so
  the link stays closed.
- **A deleted invitation leaves both views and cannot be restored.** It is listed under Deleted with
  its name, last state, and the dates it was created and deleted.
- **Notes and sessions stay**, still carrying the key.
- **The code works before the migration is applied.** Reads fall back to the query without the
  column and treat nothing as deleted; the delete route answers 503. The tester path never reads the
  column.

## Consequences

A deployment built before this one does not know `deleted_at`: it shows a deleted invitation as
revoked. It could not restore one unless it has Restore, which shipped together with Delete.

## Options rejected

- **A hard `DELETE`.** The key would leave the record, the notes and sessions that carry it would
  point at nothing, and nothing would say the invitation had existed.
- **A separate `invites_deleted` table.** Moving a row takes two writes that must both succeed, and
  every place that looks a key up would have to know about the second table.
