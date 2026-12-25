// ---------------------------------------------------------------------------
// FrostDeck  -  Workflows Repository
// ---------------------------------------------------------------------------

import { getDatabase, saveDatabase } from '../database'
import type { Workflow } from '@shared/workflow.types'
import {
  normalizeWorkflowForStorage,
  parseWorkflowRow,
  type WorkflowRow,
} from './workflow-storage'
import { saveVersion } from './workflow-versions.repo'

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getAllWorkflows(): Workflow[] {
  const db = getDatabase()
  const rows = db.prepare('SELECT * FROM workflows ORDER BY updated_at DESC').all() as WorkflowRow[]
  return rows.map(parseWorkflowRow)
}

function getWorkflowRowById(id: string): WorkflowRow | null {
  const db = getDatabase()
  const row = db.prepare('SELECT * FROM workflows WHERE id = ?').get(id) as WorkflowRow | undefined
  return row ?? null
}

export function getWorkflowById(id: string): Workflow | null {
  const row = getWorkflowRowById(id) ?? undefined
  return row ? parseWorkflowRow(row) : null
}

export function createWorkflow(workflow: Workflow): void {
  const db = getDatabase()
  const now = new Date().toISOString()
  const normalized = normalizeWorkflowForStorage(workflow, now)
  const existingRow = getWorkflowRowById(normalized.id)

  db.prepare(
    `INSERT OR REPLACE INTO workflows
       (id, name, description, icon, tags, nodes, edges, variables, viewport,
        default_view, error_handling, max_retries, timeout_ms,
        created_at, updated_at, last_run_at, last_run_status, run_count)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    normalized.id,
    normalized.name,
    normalized.description,
    JSON.stringify(normalized.icon),
    JSON.stringify(normalized.tags),
    JSON.stringify(normalized.nodes),
    JSON.stringify(normalized.edges),
    JSON.stringify(normalized.variables),
    JSON.stringify(normalized.viewport),
    normalized.defaultView,
    normalized.errorHandling,
    normalized.maxRetries,
    normalized.timeoutMs ?? null,
    normalized.createdAt,
    normalized.updatedAt,
    normalized.lastRunAt ?? null,
    normalized.lastRunStatus ?? null,
    normalized.runCount,
  )
  saveDatabase()
  if (!existingRow) {
    saveVersion(
      normalized.id,
      JSON.stringify(normalized.nodes),
      JSON.stringify(normalized.edges),
      JSON.stringify(normalized.variables),
      'Initial version',
    )
  }
  console.log('[FrostDeck] Workflow saved to DB:', normalized.id, normalized.name)
}

export function updateWorkflow(id: string, updates: Partial<Workflow>): void {
  const db = getDatabase()
  const existingRow = getWorkflowRowById(id)
  if (!existingRow) return
  const existing = parseWorkflowRow(existingRow)

  const updatedAt = updates.updatedAt ?? new Date().toISOString()
  const normalized = normalizeWorkflowForStorage({
    ...existing,
    ...updates,
    id,
    updatedAt,
  }, updatedAt)

  const fields: string[] = []
  const values: unknown[] = []

  if (updates.name !== undefined) {
    fields.push('name = ?')
    values.push(normalized.name)
  }
  if (updates.description !== undefined) {
    fields.push('description = ?')
    values.push(normalized.description)
  }
  if (updates.icon !== undefined) {
    fields.push('icon = ?')
    values.push(JSON.stringify(normalized.icon))
  }
  if (updates.tags !== undefined) {
    fields.push('tags = ?')
    values.push(JSON.stringify(normalized.tags))
  }
  if (updates.nodes !== undefined) {
    fields.push('nodes = ?')
    values.push(JSON.stringify(normalized.nodes))
  }
  if (updates.edges !== undefined) {
    fields.push('edges = ?')
    values.push(JSON.stringify(normalized.edges))
  }
  if (updates.variables !== undefined) {
    fields.push('variables = ?')
    values.push(JSON.stringify(normalized.variables))
  }
  if (updates.viewport !== undefined) {
    fields.push('viewport = ?')
    values.push(JSON.stringify(normalized.viewport))
  }
  if (updates.defaultView !== undefined) {
    fields.push('default_view = ?')
    values.push(normalized.defaultView)
  }
  if (updates.errorHandling !== undefined) {
    fields.push('error_handling = ?')
    values.push(normalized.errorHandling)
  }
  if (updates.maxRetries !== undefined) {
    fields.push('max_retries = ?')
    values.push(normalized.maxRetries)
  }
  if (updates.timeoutMs !== undefined) {
    fields.push('timeout_ms = ?')
    values.push(normalized.timeoutMs ?? null)
  }
  if (updates.lastRunAt !== undefined) {
    fields.push('last_run_at = ?')
    values.push(normalized.lastRunAt ?? null)
  }
  if (updates.lastRunStatus !== undefined) {
    fields.push('last_run_status = ?')
    values.push(normalized.lastRunStatus ?? null)
  }
  if (updates.runCount !== undefined) {
    fields.push('run_count = ?')
    values.push(normalized.runCount)
  }

  fields.push('updated_at = ?')
  values.push(normalized.updatedAt)

  values.push(id)
  db.prepare(`UPDATE workflows SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  const nextNodes = JSON.stringify(normalized.nodes)
  const nextEdges = JSON.stringify(normalized.edges)
  const nextVariables = JSON.stringify(normalized.variables)
  const structureChanged =
    existingRow.nodes !== nextNodes ||
    existingRow.edges !== nextEdges ||
    existingRow.variables !== nextVariables

  if (structureChanged) {
    saveVersion(
      id,
      nextNodes,
      nextEdges,
      nextVariables,
      'Workflow structure updated',
    )
  }
  saveDatabase()
}

export function deleteWorkflow(id: string): void {
  const db = getDatabase()
  db.prepare('DELETE FROM workflow_versions WHERE workflow_id = ?').run(id)
  db.prepare('DELETE FROM workflows WHERE id = ?').run(id)
  saveDatabase()
}
