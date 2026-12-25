// ---------------------------------------------------------------------------
// FrostDeck  -  Migration 004 — Workflow Versions
// ---------------------------------------------------------------------------

import type Database from 'better-sqlite3'

export function migrateV4(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workflow_versions (
      id TEXT PRIMARY KEY,
      workflow_id TEXT NOT NULL,
      version_number INTEGER NOT NULL,
      nodes TEXT NOT NULL,
      edges TEXT NOT NULL,
      variables TEXT NOT NULL,
      saved_at TEXT NOT NULL,
      description TEXT DEFAULT '',
      FOREIGN KEY (workflow_id) REFERENCES workflows(id)
    )
  `)

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_wf_versions ON workflow_versions(workflow_id, version_number)
  `)
}
