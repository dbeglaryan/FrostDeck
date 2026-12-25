// ---------------------------------------------------------------------------
// FrostDeck  -  Migration 009 — Analytics & history indexes
// ---------------------------------------------------------------------------
// The analytics dashboard runs per-day aggregations over workflow_executions
// and history. Without these indexes, each query is a full-table scan —
// 500ms+ on 10k rows, unusable on bigger installs.
//
// Column names below match the actual schema:
//   history:            started_at  (NOT created_at), tile_type (NOT type)
//   workflow_executions: started_at, workflow_id
//   tiles:              page_id, "order" (reserved word, must be quoted)
// ---------------------------------------------------------------------------

import type Database from 'better-sqlite3'

export function migrateV9(db: Database.Database): void {
  // History — `idx_history_started_at` already exists from migration 001.
  // Add a composite index for filter-by-type queries ("how many failed
  // Web Link runs this week?").
  db.exec(`CREATE INDEX IF NOT EXISTS idx_history_type_started ON history(tile_type, started_at DESC)`)

  // Workflow executions — `idx_wf_exec_workflow_id` and status indexes
  // exist from earlier migrations. Add:
  //   - Global "recent runs" sort (analytics timeline, execution log)
  //   - Composite "per-workflow, most-recent first" covering index
  db.exec(`CREATE INDEX IF NOT EXISTS idx_wf_exec_started ON workflow_executions(started_at DESC)`)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_wf_exec_wf_started ON workflow_executions(workflow_id, started_at DESC)`)

  // Tiles — most renders fetch by page_id ordered by "order" (quoted keyword).
  db.exec(`CREATE INDEX IF NOT EXISTS idx_tiles_page_order ON tiles(page_id, "order")`)

  // Let the SQLite query planner know about the new indexes immediately.
  db.exec('ANALYZE')
}
