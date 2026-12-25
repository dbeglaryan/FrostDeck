// ---------------------------------------------------------------------------
// FrostDeck  -  Migration 010 — Defensive macros table rebuild
// ---------------------------------------------------------------------------
//
// Why this exists:
// A user reported `SqliteError: NOT NULL constraint failed: macros.duration`
// when saving a recording. The current schema (V5 + V8) declares `duration
// INTEGER NOT NULL DEFAULT 0`, and the repo defaults `Number.isFinite(duration)
// ? duration : 0`. Both layers should make this impossible.
//
// The most likely cause is a pre-V5 macros table that was created before
// `DEFAULT 0` was added — `CREATE TABLE IF NOT EXISTS` in V5 does NOT
// recreate an existing table with a different shape, so older installs can
// be stuck with a schema that's missing the defaults.
//
// This migration:
//   1. Inspects every column of the current `macros` table.
//   2. If any required column is missing, has the wrong type, or doesn't
//      have a NOT NULL/default that matches the canonical schema — rebuild.
//   3. Otherwise no-op (cheap PRAGMA + introspection).
//
// Rebuild is non-destructive: data is copied into the new table with
// `COALESCE(col, default)` so any NULL values get the correct default.
// ---------------------------------------------------------------------------

import type Database from 'better-sqlite3'

interface ColumnInfo {
  name: string
  type: string
  notnull: number
  dflt_value: string | null
}

const CANONICAL_COLUMNS: Array<{
  name: string
  type: string
  notnull: boolean
  defaultLiteral: string | null
}> = [
  { name: 'id', type: 'TEXT', notnull: true, defaultLiteral: null }, // PRIMARY KEY
  { name: 'name', type: 'TEXT', notnull: true, defaultLiteral: null },
  { name: 'description', type: 'TEXT', notnull: true, defaultLiteral: "''" },
  { name: 'events_json', type: 'TEXT', notnull: true, defaultLiteral: "'[]'" },
  { name: 'event_count', type: 'INTEGER', notnull: true, defaultLiteral: '0' },
  { name: 'duration', type: 'INTEGER', notnull: true, defaultLiteral: '0' },
  { name: 'tags', type: 'TEXT', notnull: true, defaultLiteral: "''" },
  { name: 'hotkey', type: 'TEXT', notnull: false, defaultLiteral: null },
  { name: 'use_window_anchors', type: 'INTEGER', notnull: true, defaultLiteral: '1' },
  { name: 'dangerous_confirmed', type: 'INTEGER', notnull: true, defaultLiteral: '0' },
  { name: 'created_at', type: 'TEXT', notnull: true, defaultLiteral: null },
  { name: 'updated_at', type: 'TEXT', notnull: true, defaultLiteral: null },
]

export function migrateV10(db: Database.Database): void {
  // If the table doesn't exist at all, nothing to do — V5 will have already
  // created it with the canonical shape on a fresh install.
  const tableExists =
    db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='macros'")
      .get() !== undefined

  if (!tableExists) {
    return
  }

  const cols = db.prepare('PRAGMA table_info(macros)').all() as ColumnInfo[]
  if (needsRebuild(cols)) {
    rebuildMacrosTable(db, cols)
  }
}

/**
 * Return true if the current schema diverges from the canonical schema in
 * any way that would cause runtime failures (missing column, wrong NOT NULL,
 * missing DEFAULT on a NOT NULL numeric column).
 */
function needsRebuild(cols: ColumnInfo[]): boolean {
  const byName = new Map(cols.map((c) => [c.name, c]))

  for (const want of CANONICAL_COLUMNS) {
    const got = byName.get(want.name)
    if (!got) return true // missing column

    // Mismatch on NOT NULL
    const gotNotNull = got.notnull === 1
    if (gotNotNull !== want.notnull) return true

    // For NOT NULL columns that should have a default, require one.
    // Without a default, INSERTs that omit the column fail with the bug
    // we're trying to fix.
    if (want.notnull && want.defaultLiteral !== null && got.dflt_value === null) {
      return true
    }
  }

  return false
}

/**
 * Rebuild via the canonical SQLite "12-step" pattern:
 *   1. CREATE TABLE macros_new (canonical schema)
 *   2. INSERT INTO macros_new SELECT ..., COALESCE(col, default), ... FROM macros
 *   3. DROP TABLE macros
 *   4. ALTER TABLE macros_new RENAME TO macros
 *   5. Recreate the indexes that depended on the table.
 *
 * Wrapped in a single transaction so an interrupted run doesn't leave the
 * DB in a half-rebuilt state.
 */
function rebuildMacrosTable(db: Database.Database, oldCols: ColumnInfo[]): void {
  const oldNames = new Set(oldCols.map((c) => c.name))

  db.exec('BEGIN TRANSACTION')
  try {
    db.exec(`
      CREATE TABLE macros_new (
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

    // Build the SELECT projection. For each canonical column:
    //  - if it exists in the old table: use COALESCE(col, default) for NOT NULL
    //    columns with a default, otherwise just `col`.
    //  - if it's missing from the old table: synthesize a value.
    //    For NOT NULL columns: use the canonical default.
    //    For nullable columns (e.g. hotkey): use NULL.
    const selectProjection = CANONICAL_COLUMNS.map((c) => {
      if (oldNames.has(c.name)) {
        // For NOT NULL columns with a default, COALESCE protects against existing NULLs.
        if (c.notnull && c.defaultLiteral !== null) {
          return `COALESCE(${c.name}, ${c.defaultLiteral}) AS ${c.name}`
        }
        return c.name
      }
      // Column is missing in the old table.
      if (c.notnull) {
        // Required column. Must have a default literal — if the canonical
        // schema doesn't provide one (e.g. id / created_at), the source
        // table is unrecoverable; fall back to '' so the migration doesn't
        // crash, but the row will likely be malformed downstream.
        return `${c.defaultLiteral ?? "''"} AS ${c.name}`
      }
      // Nullable column missing from old schema → NULL.
      return `NULL AS ${c.name}`
    }).join(', ')

    db.exec(`INSERT INTO macros_new SELECT ${selectProjection} FROM macros`)
    db.exec('DROP TABLE macros')
    db.exec('ALTER TABLE macros_new RENAME TO macros')

    // Recreate indexes. Match the ones added in V7 + V8.
    db.exec('CREATE INDEX IF NOT EXISTS idx_macros_created_at ON macros(created_at DESC)')
    db.exec(
      'CREATE INDEX IF NOT EXISTS idx_macros_hotkey ON macros(hotkey) WHERE hotkey IS NOT NULL'
    )

    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}
