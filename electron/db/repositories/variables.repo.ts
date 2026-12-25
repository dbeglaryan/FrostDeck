// ---------------------------------------------------------------------------
// FrostDeck  -  Variables Repository
// ---------------------------------------------------------------------------

import { getDatabase, saveDatabase } from '../database'
import type { Variable } from '@shared/index'

// ---------------------------------------------------------------------------
// Row ↔ Model mapping
// ---------------------------------------------------------------------------

interface VariableRow {
  id: string
  name: string
  type: string
  value: string
  description: string
  created_at: string
  updated_at: string
}

function rowToVariable(row: VariableRow): Variable {
  return {
    id: row.id,
    name: row.name,
    type: row.type as Variable['type'],
    value: row.value,
    description: row.description,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getAllVariables(): Variable[] {
  const db = getDatabase()
  const rows = db.prepare('SELECT * FROM variables ORDER BY created_at DESC').all() as VariableRow[]
  return rows.map(rowToVariable)
}

export function createVariable(variable: Variable): void {
  const db = getDatabase()
  db.prepare(
    `INSERT INTO variables
       (id, name, type, value, description, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    variable.id,
    variable.name,
    variable.type,
    variable.value,
    variable.description,
    variable.createdAt,
    variable.updatedAt,
  )
  saveDatabase()
}

export function updateVariable(id: string, updates: Partial<Variable>): void {
  const db = getDatabase()

  const fields: string[] = []
  const values: unknown[] = []

  if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name) }
  if (updates.type !== undefined) { fields.push('type = ?'); values.push(updates.type) }
  if (updates.value !== undefined) { fields.push('value = ?'); values.push(updates.value) }
  if (updates.description !== undefined) { fields.push('description = ?'); values.push(updates.description) }

  fields.push('updated_at = ?')
  values.push(updates.updatedAt ?? new Date().toISOString())

  if (fields.length === 0) return

  values.push(id)
  db.prepare(`UPDATE variables SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  saveDatabase()
}

export function deleteVariable(id: string): void {
  const db = getDatabase()
  db.prepare('DELETE FROM variables WHERE id = ?').run(id)
  saveDatabase()
}
