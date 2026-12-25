// ---------------------------------------------------------------------------
// FrostDeck  -  Migration 006 — Add missing indexes for frequent queries
// ---------------------------------------------------------------------------

import type Database from 'better-sqlite3'

export function migrateV6(db: Database.Database): void {
  db.exec(`CREATE INDEX IF NOT EXISTS idx_wf_exec_status ON workflow_executions(status)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_wf_exec_workflow_status ON workflow_executions(workflow_id, status)`)
}
