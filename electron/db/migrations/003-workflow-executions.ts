// ---------------------------------------------------------------------------
// FrostDeck  -  Migration 003 — Workflow Executions
// ---------------------------------------------------------------------------

import type Database from 'better-sqlite3'

export function migrateV3(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workflow_executions (
      id            TEXT PRIMARY KEY,
      workflow_id   TEXT NOT NULL,
      workflow_name TEXT NOT NULL,
      status        TEXT NOT NULL,
      started_at    TEXT NOT NULL,
      duration      INTEGER,
      error         TEXT,
      node_results  TEXT,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `)

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_wf_exec_workflow_id ON workflow_executions(workflow_id)
  `)

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_wf_exec_started_at ON workflow_executions(started_at)
  `)
}
