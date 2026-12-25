// ---------------------------------------------------------------------------
// Migration V10 (defensive macros rebuild) — regression tests
// ---------------------------------------------------------------------------

import { describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import { migrateV10 } from './010-macros-rebuild'

interface Pragma {
  name: string
  notnull: number
  dflt_value: string | null
}

function getColumns(db: Database.Database): Pragma[] {
  return db.prepare('PRAGMA table_info(macros)').all() as Pragma[]
}

describe('migration 010 — defensive macros rebuild', () => {
  it('is a no-op when the table does not exist', () => {
    const db = new Database(':memory:')
    expect(() => migrateV10(db)).not.toThrow()
    const exists = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='macros'")
      .get()
    expect(exists).toBeUndefined()
  })

  it('is a no-op when the table is already canonical', () => {
    const db = new Database(':memory:')
    db.exec(`
      CREATE TABLE macros (
        id                  TEXT PRIMARY KEY,
        name                TEXT NOT NULL,
        description         TEXT NOT NULL DEFAULT '',
        events_json         TEXT NOT NULL DEFAULT '[]',
        event_count         INTEGER NOT NULL DEFAULT 0,
        duration            INTEGER NOT NULL DEFAULT 0,
        tags                TEXT NOT NULL DEFAULT '',
        hotkey              TEXT,
        use_window_anchors  INTEGER NOT NULL DEFAULT 1,
        dangerous_confirmed INTEGER NOT NULL DEFAULT 0,
        created_at          TEXT NOT NULL,
        updated_at          TEXT NOT NULL
      )
    `)
    const before = getColumns(db)
    migrateV10(db)
    const after = getColumns(db)
    expect(after).toEqual(before)
  })

  it('rebuilds when duration is missing the DEFAULT 0', () => {
    const db = new Database(':memory:')
    // Simulate the buggy on-disk schema: duration is NOT NULL but no default.
    db.exec(`
      CREATE TABLE macros (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        events_json TEXT NOT NULL DEFAULT '[]',
        event_count INTEGER NOT NULL DEFAULT 0,
        duration    INTEGER NOT NULL,
        tags        TEXT NOT NULL DEFAULT '',
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
      )
    `)

    // Verify the bug repros first: an INSERT that omits duration fails.
    expect(() => {
      db.prepare(
        `INSERT INTO macros (id, name, description, events_json, event_count, tags, created_at, updated_at)
         VALUES (?, ?, '', '[]', 0, '', ?, ?)`
      ).run('m1', 'pre', '2026-01-01', '2026-01-01')
    }).toThrow(/NOT NULL/)

    migrateV10(db)

    // After rebuild: the same INSERT (omitting duration) succeeds because duration now has DEFAULT 0.
    db.prepare(
      `INSERT INTO macros (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`
    ).run('m2', 'post', '2026-01-01', '2026-01-01')

    const row = db.prepare('SELECT duration FROM macros WHERE id = ?').get('m2') as {
      duration: number
    }
    expect(row.duration).toBe(0)
  })

  it('preserves data and adds missing V8 columns when rebuilding', () => {
    const db = new Database(':memory:')
    // Pre-V8 schema: hotkey / use_window_anchors / dangerous_confirmed do not exist.
    db.exec(`
      CREATE TABLE macros (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        events_json TEXT NOT NULL DEFAULT '[]',
        event_count INTEGER NOT NULL DEFAULT 0,
        duration    INTEGER NOT NULL,
        tags        TEXT NOT NULL DEFAULT '',
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
      )
    `)
    db.prepare(
      `INSERT INTO macros (id, name, description, events_json, event_count, duration, tags, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run('keep-me', 'Existing macro', 'desc', '[{"t":1}]', 1, 1234, 'a,b', '2026-01-01', '2026-01-02')

    migrateV10(db)

    const row = db.prepare('SELECT * FROM macros WHERE id = ?').get('keep-me') as {
      name: string
      description: string
      events_json: string
      event_count: number
      duration: number
      tags: string
      hotkey: string | null
      use_window_anchors: number
      dangerous_confirmed: number
    }

    expect(row.name).toBe('Existing macro')
    expect(row.description).toBe('desc')
    expect(row.events_json).toBe('[{"t":1}]')
    expect(row.event_count).toBe(1)
    expect(row.duration).toBe(1234)
    expect(row.tags).toBe('a,b')
    // Newly added columns get the canonical defaults.
    expect(row.hotkey).toBeNull()
    expect(row.use_window_anchors).toBe(1)
    expect(row.dangerous_confirmed).toBe(0)
  })

  it('coalesces existing NULL durations to 0 during rebuild', () => {
    const db = new Database(':memory:')
    // Hypothetical: even more legacy schema where duration was nullable.
    db.exec(`
      CREATE TABLE macros (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        events_json TEXT NOT NULL DEFAULT '[]',
        event_count INTEGER NOT NULL DEFAULT 0,
        duration    INTEGER,
        tags        TEXT NOT NULL DEFAULT '',
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
      )
    `)
    db.prepare(
      `INSERT INTO macros (id, name, duration, created_at, updated_at) VALUES (?, ?, NULL, ?, ?)`
    ).run('null-dur', 'No duration', '2026-01-01', '2026-01-01')

    migrateV10(db)

    const row = db.prepare('SELECT duration FROM macros WHERE id = ?').get('null-dur') as {
      duration: number
    }
    expect(row.duration).toBe(0)
  })

  it('recreates the V7 + V8 indexes after rebuild', () => {
    const db = new Database(':memory:')
    db.exec(`
      CREATE TABLE macros (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        events_json TEXT NOT NULL DEFAULT '[]',
        event_count INTEGER NOT NULL DEFAULT 0,
        duration    INTEGER NOT NULL,
        tags        TEXT NOT NULL DEFAULT '',
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL
      )
    `)

    migrateV10(db)

    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='macros'")
      .all() as Array<{ name: string }>
    const names = indexes.map((i) => i.name)
    expect(names).toContain('idx_macros_created_at')
    expect(names).toContain('idx_macros_hotkey')
  })
})
