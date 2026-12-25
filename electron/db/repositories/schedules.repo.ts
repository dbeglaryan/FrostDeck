// ---------------------------------------------------------------------------
// FrostDeck  -  Scheduled Tasks Repository
// ---------------------------------------------------------------------------

import { getDatabase, saveDatabase } from '../database'
import type { ScheduledTask } from '@shared/index'

// ---------------------------------------------------------------------------
// Row ↔ Model mapping
// ---------------------------------------------------------------------------

interface ScheduledTaskRow {
  id: string
  name: string
  cron_expression: string
  tile_id: string | null
  workflow_id: string | null
  enabled: number
  last_run_at: string | null
  next_run_at: string | null
  created_at: string
  updated_at: string
}

function rowToTask(row: ScheduledTaskRow): ScheduledTask {
  return {
    id: row.id,
    name: row.name,
    cronExpression: row.cron_expression,
    tileId: row.tile_id ?? undefined,
    workflowId: row.workflow_id ?? undefined,
    enabled: row.enabled === 1,
    lastRunAt: row.last_run_at ?? undefined,
    nextRunAt: row.next_run_at ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getAllScheduledTasks(): ScheduledTask[] {
  const db = getDatabase()
  const rows = db.prepare('SELECT * FROM scheduled_tasks ORDER BY created_at DESC').all() as ScheduledTaskRow[]
  return rows.map(rowToTask)
}

export function createScheduledTask(task: ScheduledTask): void {
  const db = getDatabase()
  db.prepare(
    `INSERT INTO scheduled_tasks
       (id, name, cron_expression, tile_id, workflow_id, enabled,
        last_run_at, next_run_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    task.id,
    task.name,
    task.cronExpression,
    task.tileId ?? null,
    task.workflowId ?? null,
    task.enabled ? 1 : 0,
    task.lastRunAt ?? null,
    task.nextRunAt ?? null,
    task.createdAt,
    task.updatedAt,
  )
  saveDatabase()
}

export function updateScheduledTask(id: string, updates: Partial<ScheduledTask>): void {
  const db = getDatabase()

  const fields: string[] = []
  const values: unknown[] = []

  if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name) }
  if (updates.cronExpression !== undefined) { fields.push('cron_expression = ?'); values.push(updates.cronExpression) }
  if (updates.tileId !== undefined) { fields.push('tile_id = ?'); values.push(updates.tileId ?? null) }
  if (updates.workflowId !== undefined) { fields.push('workflow_id = ?'); values.push(updates.workflowId ?? null) }
  if (updates.enabled !== undefined) { fields.push('enabled = ?'); values.push(updates.enabled ? 1 : 0) }
  if (updates.lastRunAt !== undefined) { fields.push('last_run_at = ?'); values.push(updates.lastRunAt ?? null) }
  if (updates.nextRunAt !== undefined) { fields.push('next_run_at = ?'); values.push(updates.nextRunAt ?? null) }

  fields.push('updated_at = ?')
  values.push(updates.updatedAt ?? new Date().toISOString())

  if (fields.length === 0) return

  values.push(id)
  db.prepare(`UPDATE scheduled_tasks SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  saveDatabase()
}

export function deleteScheduledTask(id: string): void {
  const db = getDatabase()
  db.prepare('DELETE FROM scheduled_tasks WHERE id = ?').run(id)
  saveDatabase()
}
