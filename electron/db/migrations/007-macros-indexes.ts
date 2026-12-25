// ---------------------------------------------------------------------------
// FrostDeck  -  Migration 007 — Macros indexes
// ---------------------------------------------------------------------------

import type Database from 'better-sqlite3'

export function migrateV7(db: Database.Database): void {
  db.exec(`CREATE INDEX IF NOT EXISTS idx_macros_created_at ON macros(created_at DESC)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_macros_name ON macros(name)`)
}
