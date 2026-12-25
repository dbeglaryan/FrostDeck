// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Executions Repository
// ---------------------------------------------------------------------------

import { getDatabase, saveDatabase } from '../database'
import type { WorkflowExecution } from '@shared/index'
import { redactSecrets } from '../../services/log-redactor'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface WorkflowExecutionRow {
  id: string
  workflow_id: string
  workflow_name: string
  status: string
  started_at: string
  duration: number | null
  error: string | null
  node_results: string | null
  created_at: string
}

// ---------------------------------------------------------------------------
// Row <-> Model mapping
// ---------------------------------------------------------------------------

function rowToExecution(row: WorkflowExecutionRow): WorkflowExecution {
  return {
    id: row.id,
    workflowId: row.workflow_id,
    workflowName: row.workflow_name,
    status: row.status as WorkflowExecution['status'],
    startedAt: row.started_at,
    duration: row.duration,
    error: row.error,
    nodeResults: row.node_results,
    createdAt: row.created_at,
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getExecutionsByWorkflow(
  workflowId: string,
  limit = 50,
): WorkflowExecution[] {
  const db = getDatabase()
  const rows = db.prepare(
    'SELECT * FROM workflow_executions WHERE workflow_id = ? ORDER BY started_at DESC LIMIT ?',
  ).all(workflowId, limit) as WorkflowExecutionRow[]
  return rows.map(rowToExecution)
}

export function addExecution(execution: WorkflowExecution): void {
  const db = getDatabase()
  db.prepare(
    `INSERT INTO workflow_executions
       (id, workflow_id, workflow_name, status, started_at, duration, error, node_results, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    execution.id,
    execution.workflowId,
    execution.workflowName,
    execution.status,
    execution.startedAt,
    execution.duration ?? null,
    execution.error ? redactSecrets(execution.error) : null,
    execution.nodeResults ?? null,
    execution.createdAt ?? new Date().toISOString(),
  )
  saveDatabase()
}

export function getExecution(id: string): WorkflowExecution | null {
  const db = getDatabase()
  const row = db.prepare('SELECT * FROM workflow_executions WHERE id = ?').get(id) as WorkflowExecutionRow | undefined
  return row ? rowToExecution(row) : null
}

export function clearExecutionsForWorkflow(workflowId: string): void {
  const db = getDatabase()
  db.prepare('DELETE FROM workflow_executions WHERE workflow_id = ?').run(workflowId)
  saveDatabase()
}

export function getAllExecutions(limit = 100): WorkflowExecution[] {
  const db = getDatabase()
  const rows = db.prepare(
    'SELECT * FROM workflow_executions ORDER BY started_at DESC LIMIT ?',
  ).all(limit) as WorkflowExecutionRow[]
  return rows.map(rowToExecution)
}
