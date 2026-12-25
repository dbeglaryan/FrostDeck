// ---------------------------------------------------------------------------
// FrostDeck  -  Migration 008 — Macro per-row hotkey + dangerousConfirmed
// ---------------------------------------------------------------------------

import type Database from 'better-sqlite3'

export function migrateV8(db: Database.Database): void {
  // Add hotkey column (nullable — only macros with a set hotkey get one)
  const cols = db.prepare("PRAGMA table_info(macros)").all() as Array<{ name: string }>
  const names = new Set(cols.map((c) => c.name))

  if (!names.has('hotkey')) {
    db.exec(`ALTER TABLE macros ADD COLUMN hotkey TEXT`)
  }
  if (!names.has('use_window_anchors')) {
    db.exec(`ALTER TABLE macros ADD COLUMN use_window_anchors INTEGER NOT NULL DEFAULT 1`)
  }
  if (!names.has('dangerous_confirmed')) {
    db.exec(`ALTER TABLE macros ADD COLUMN dangerous_confirmed INTEGER NOT NULL DEFAULT 0`)
  }

  db.exec(`CREATE INDEX IF NOT EXISTS idx_macros_hotkey ON macros(hotkey) WHERE hotkey IS NOT NULL`)
}
