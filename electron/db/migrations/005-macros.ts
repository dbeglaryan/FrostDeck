// ---------------------------------------------------------------------------
// FrostDeck  -  Migration 005 — Macros
// ---------------------------------------------------------------------------

import type Database from 'better-sqlite3'

export function migrateV5(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS macros (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      events_json TEXT NOT NULL DEFAULT '[]',
      event_count INTEGER NOT NULL DEFAULT 0,
      duration    INTEGER NOT NULL DEFAULT 0,
      tags        TEXT NOT NULL DEFAULT '',
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL
    )
  `)
}
