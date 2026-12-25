// ---------------------------------------------------------------------------
// FrostDeck  -  Migration 001 — Initial Schema
// ---------------------------------------------------------------------------

import type Database from 'better-sqlite3'
import { migrateV2 } from './002-tools'
import { migrateV3 } from './003-workflow-executions'
import { migrateV4 } from './004-workflow-versions'
import { migrateV5 } from './005-macros'
import { migrateV6 } from './006-add-indexes'
import { migrateV7 } from './007-macros-indexes'
import { migrateV8 } from './008-macros-hotkey'
import { migrateV9 } from './009-analytics-indexes'
import { migrateV10 } from './010-macros-rebuild'

/**
 * Run all schema migrations.
 * Uses a simple `schema_version` pragma to track which migrations have run.
 */
export function runMigrations(db: Database.Database): void {
  const version = getSchemaVersion(db)

  if (version < 1) {
    migrateV1(db)
    setSchemaVersion(db, 1)
  }

  if (version < 2) {
    migrateV2(db)
    setSchemaVersion(db, 2)
  }

  if (version < 3) {
    migrateV3(db)
    setSchemaVersion(db, 3)
  }

  if (version < 4) {
    migrateV4(db)
    setSchemaVersion(db, 4)
  }

  if (version < 5) {
    migrateV5(db)
    setSchemaVersion(db, 5)
  }

  if (version < 6) {
    migrateV6(db)
    setSchemaVersion(db, 6)
  }

  if (version < 7) {
    migrateV7(db)
    setSchemaVersion(db, 7)
  }

  if (version < 8) {
    migrateV8(db)
    setSchemaVersion(db, 8)
  }

  if (version < 9) {
    migrateV9(db)
    setSchemaVersion(db, 9)
  }

  if (version < 10) {
    migrateV10(db)
    setSchemaVersion(db, 10)
  }
}

// ---------------------------------------------------------------------------
// V1 — Initial tables
// ---------------------------------------------------------------------------

function migrateV1(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pages (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      icon        TEXT NOT NULL DEFAULT '{}',
      "order"     INTEGER NOT NULL DEFAULT 0,
      locked      INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS tiles (
      id                  TEXT PRIMARY KEY,
      page_id             TEXT NOT NULL,
      type                TEXT NOT NULL,
      name                TEXT NOT NULL,
      description         TEXT NOT NULL DEFAULT '',
      icon                TEXT NOT NULL DEFAULT '{}',
      size                TEXT NOT NULL DEFAULT '1x1',
      color               TEXT NOT NULL DEFAULT '#7c3aed',
      "order"             INTEGER NOT NULL DEFAULT 0,
      config              TEXT NOT NULL DEFAULT '{}',
      tags                TEXT NOT NULL DEFAULT '[]',
      favorite            INTEGER NOT NULL DEFAULT 0,
      confirm_before_run  INTEGER NOT NULL DEFAULT 0,
      disabled            INTEGER NOT NULL DEFAULT 0,
      created_at          TEXT NOT NULL,
      updated_at          TEXT NOT NULL,
      FOREIGN KEY (page_id) REFERENCES pages(id) ON DELETE CASCADE
    )
  `)

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_tiles_page_id ON tiles(page_id)
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS workflows (
      id              TEXT PRIMARY KEY,
      name            TEXT NOT NULL,
      description     TEXT NOT NULL DEFAULT '',
      icon            TEXT NOT NULL DEFAULT '{}',
      tags            TEXT NOT NULL DEFAULT '[]',
      nodes           TEXT NOT NULL DEFAULT '[]',
      edges           TEXT NOT NULL DEFAULT '[]',
      variables       TEXT NOT NULL DEFAULT '[]',
      viewport        TEXT NOT NULL DEFAULT '{"x":0,"y":0,"zoom":1}',
      default_view    TEXT NOT NULL DEFAULT 'list',
      error_handling  TEXT NOT NULL DEFAULT 'stop',
      max_retries     INTEGER NOT NULL DEFAULT 0,
      timeout_ms      INTEGER,
      created_at      TEXT NOT NULL,
      updated_at      TEXT NOT NULL,
      last_run_at     TEXT,
      last_run_status TEXT,
      run_count       INTEGER NOT NULL DEFAULT 0
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS history (
      id          TEXT PRIMARY KEY,
      tile_id     TEXT NOT NULL,
      tile_name   TEXT NOT NULL,
      tile_type   TEXT NOT NULL,
      status      TEXT NOT NULL,
      started_at  TEXT NOT NULL,
      duration    INTEGER NOT NULL DEFAULT 0,
      output      TEXT,
      error       TEXT
    )
  `)

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_history_started_at ON history(started_at DESC)
  `)
}

// ---------------------------------------------------------------------------
// Version helpers
// ---------------------------------------------------------------------------

function getSchemaVersion(db: Database.Database): number {
  const row = db.pragma('user_version', { simple: true })
  return Number(row) || 0
}

function setSchemaVersion(db: Database.Database, version: number): void {
  db.pragma(`user_version = ${version}`)
}
