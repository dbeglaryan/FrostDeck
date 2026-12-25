// ---------------------------------------------------------------------------
// FrostDeck  -  Migration 002 — Snippets, Variables, Webhooks, Scheduled Tasks
// ---------------------------------------------------------------------------

import type Database from 'better-sqlite3'

export function migrateV2(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS snippets (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      language    TEXT NOT NULL DEFAULT 'text',
      content     TEXT NOT NULL DEFAULT '',
      category    TEXT NOT NULL DEFAULT '',
      tags        TEXT NOT NULL DEFAULT '[]',
      hotkey      TEXT,
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS variables (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      type        TEXT NOT NULL DEFAULT 'string',
      value       TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      created_at  TEXT NOT NULL,
      updated_at  TEXT NOT NULL
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS webhooks (
      id              TEXT PRIMARY KEY,
      name            TEXT NOT NULL,
      method          TEXT NOT NULL DEFAULT 'GET',
      url             TEXT NOT NULL DEFAULT '',
      headers         TEXT NOT NULL DEFAULT '{}',
      body            TEXT,
      auth_type       TEXT NOT NULL DEFAULT 'none',
      auth_config     TEXT NOT NULL DEFAULT '{}',
      last_tested_at  TEXT,
      last_status     INTEGER,
      created_at      TEXT NOT NULL,
      updated_at      TEXT NOT NULL
    )
  `)

  db.exec(`
    CREATE TABLE IF NOT EXISTS scheduled_tasks (
      id              TEXT PRIMARY KEY,
      name            TEXT NOT NULL,
      cron_expression TEXT NOT NULL DEFAULT '',
      tile_id         TEXT,
      workflow_id     TEXT,
      enabled         INTEGER NOT NULL DEFAULT 1,
      last_run_at     TEXT,
      next_run_at     TEXT,
      created_at      TEXT NOT NULL,
      updated_at      TEXT NOT NULL
    )
  `)
}
