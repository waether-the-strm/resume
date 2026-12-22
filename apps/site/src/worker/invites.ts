// Invitations for testers (#291): the key in a tester link, the store behind it and the status
// the panel shows. Pure of HTTP. The D1 store is the one the Worker uses; the memory store is
// for unit tests and the local preview server.

import { KEY_ALPHABET, KEY_LENGTH, readKey } from "../lib/invite-key.ts"

export interface Invite {
  key: string
  name: string
  variant: string
  note: string
  createdAt: string
  firstSeenAt: string | null
  lastSeenAt: string | null
  revokedAt: string | null
}

export interface InviteStore {
  create(input: { name: string; variant: string; note: string }): Promise<Invite>
  /** Newest first. */
  list(): Promise<Invite[]>
  find(key: string): Promise<Invite | null>
  /** Sets `first_seen_at` if it is still null, and `last_seen_at` to now. */
  seen(key: string): Promise<void>
  /** Sets `revoked_at` once. False when the key is unknown. */
  revoke(key: string): Promise<boolean>
  /** Clears `revoked_at`, so the link works again. False when the key is unknown. */
  restore(key: string): Promise<boolean>
}

// The key's shape is shared with the browser (the tester's link carries it), so it lives in
// lib/invite-key.ts; these names stay importable from here.
export { KEY_ALPHABET, KEY_LENGTH, readKey }

const MAX_ROUNDS = 64
const CREATE_ATTEMPTS = 5

/** A random key. Bytes at or above the largest multiple of the alphabet size are redrawn, so no letter is likelier. */
export function newKey(fill: (bytes: Uint8Array) => Uint8Array = fillRandom): string {
  const size = KEY_ALPHABET.length
  const limit = 256 - (256 % size)
  let key = ""
  for (let round = 0; round < MAX_ROUNDS; round++) {
    for (const byte of fill(new Uint8Array(KEY_LENGTH * 2))) {
      if (byte >= limit) continue
      key += KEY_ALPHABET[byte % size]
      if (key.length === KEY_LENGTH) return key
    }
  }
  throw new Error("no usable random bytes")
}

function fillRandom(bytes: Uint8Array): Uint8Array {
  return crypto.getRandomValues(bytes as Uint8Array<ArrayBuffer>)
}

export type InviteStatus = "created" | "opened" | "feedback" | "revoked"

/** Revoked beats feedback beats opened beats created. `feedbackAt` is the time of the newest note under this key. */
export function inviteStatus(invite: Invite, feedbackAt: string | null): InviteStatus {
  if (invite.revokedAt !== null) return "revoked"
  if (feedbackAt !== null) return "feedback"
  if (invite.firstSeenAt !== null) return "opened"
  return "created"
}

/** The part of D1's API this file uses. Real D1 satisfies it; so does a fake in a test. */
export interface InviteStatement {
  run(): Promise<{ meta?: { changes?: number } }>
  all<T = unknown>(): Promise<{ results: T[] }>
  first<T = unknown>(): Promise<T | null>
}

export interface InviteDb {
  prepare(sql: string): InviteStatement & { bind(...values: unknown[]): InviteStatement }
}

const COLUMNS = `key, name, variant, note, created_at AS createdAt, first_seen_at AS firstSeenAt,
  last_seen_at AS lastSeenAt, revoked_at AS revokedAt`

export const SQL = {
  create:
    "INSERT INTO invites (key, name, variant, note) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO NOTHING",
  find: `SELECT ${COLUMNS} FROM invites WHERE key = ?`,
  list: `SELECT ${COLUMNS} FROM invites ORDER BY created_at DESC, rowid DESC`,
  seen: `UPDATE invites SET first_seen_at = COALESCE(first_seen_at, datetime('now')),
  last_seen_at = datetime('now') WHERE key = ?`,
  revoke: "UPDATE invites SET revoked_at = COALESCE(revoked_at, datetime('now')) WHERE key = ?",
  restore: "UPDATE invites SET revoked_at = NULL WHERE key = ?",
} as const

export function d1Invites(db: InviteDb): InviteStore {
  const find = (key: string): Promise<Invite | null> =>
    db.prepare(SQL.find).bind(key).first<Invite>()
  return {
    async create({ name, variant, note }) {
      for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt++) {
        const key = newKey()
        const result = await db.prepare(SQL.create).bind(key, name, variant, note).run()
        if ((result.meta?.changes ?? 0) === 0) continue // the key exists; draw another
        const invite = await find(key)
        if (invite) return invite
      }
      throw new Error("no free invite key")
    },
    async list() {
      return (await db.prepare(SQL.list).all<Invite>()).results
    },
    find,
    async seen(key) {
      await db.prepare(SQL.seen).bind(key).run()
    },
    async revoke(key) {
      const result = await db.prepare(SQL.revoke).bind(key).run()
      return (result.meta?.changes ?? 0) > 0
    },
    async restore(key) {
      const result = await db.prepare(SQL.restore).bind(key).run()
      return (result.meta?.changes ?? 0) > 0
    },
  }
}

/** The same behaviour in memory. Not for the Worker's own routes: tests and the local preview only. */
export function memoryInvites(
  seed: Invite[] = [],
  now: () => Date = () => new Date(),
  draw: () => string = newKey
): InviteStore {
  const rows: Invite[] = seed.map((invite) => ({ ...invite }))
  const stamp = (): string => now().toISOString().slice(0, 19).replace("T", " ")
  const copy = (invite: Invite): Invite => ({ ...invite })
  return {
    async create({ name, variant, note }) {
      for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt++) {
        const key = draw()
        if (rows.some((row) => row.key === key)) continue
        const invite: Invite = {
          key,
          name,
          variant,
          note,
          createdAt: stamp(),
          firstSeenAt: null,
          lastSeenAt: null,
          revokedAt: null,
        }
        rows.push(invite)
        return copy(invite)
      }
      throw new Error("no free invite key")
    },
    async list() {
      // Newest first; rows made in the same second keep the later one on top.
      return rows
        .map((row, index) => ({ row, index }))
        .sort((a, b) => b.row.createdAt.localeCompare(a.row.createdAt) || b.index - a.index)
        .map(({ row }) => copy(row))
    },
    async find(key) {
      const row = rows.find((r) => r.key === key)
      return row ? copy(row) : null
    },
    async seen(key) {
      const row = rows.find((r) => r.key === key)
      if (!row) return
      const at = stamp()
      row.firstSeenAt ??= at
      row.lastSeenAt = at
    },
    async revoke(key) {
      const row = rows.find((r) => r.key === key)
      if (!row) return false
      row.revokedAt ??= stamp()
      return true
    },
    async restore(key) {
      const row = rows.find((r) => r.key === key)
      if (!row) return false
      row.revokedAt = null
      return true
    },
  }
}
