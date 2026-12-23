// For unit tests only: a D1-shaped database in memory, on Node's own SQLite, with the site's
// migrations applied. It runs the stores' real SQL, so a count can be checked against a
// `COUNT(*)` of the same rows (#508). Not imported by the Worker, so it never ships.

import { readFileSync, readdirSync } from "node:fs"
import { DatabaseSync, type SQLInputValue } from "node:sqlite"

const MIGRATIONS = new URL("../../migrations/", import.meta.url)

export interface SqliteD1 {
  prepare(sql: string): SqliteStatement & { bind(...values: unknown[]): SqliteStatement }
  /** Runs SQL straight on the database: seeding rows, and the counts a test checks against. */
  raw: DatabaseSync
}

interface SqliteStatement {
  run(): Promise<{ meta: { changes: number; last_row_id: number } }>
  all<T = unknown>(): Promise<{ results: T[] }>
  first<T = unknown>(): Promise<T | null>
}

/** A fresh database with every migration applied, in their order. */
export function sqliteD1(): SqliteD1 {
  const raw = new DatabaseSync(":memory:")
  for (const file of readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    raw.exec(readFileSync(new URL(file, MIGRATIONS), "utf8"))
  }
  const statement = (sql: string, values: unknown[]): SqliteStatement => {
    const args = values as SQLInputValue[]
    return {
      async run() {
        const result = raw.prepare(sql).run(...args)
        return {
          meta: {
            changes: Number(result.changes),
            last_row_id: Number(result.lastInsertRowid),
          },
        }
      },
      async all<T>() {
        return { results: raw.prepare(sql).all(...args) as T[] }
      },
      async first<T>() {
        return (raw.prepare(sql).get(...args) as T | undefined) ?? null
      },
    }
  }
  return {
    prepare: (sql) => ({ ...statement(sql, []), bind: (...values) => statement(sql, values) }),
    raw,
  }
}
