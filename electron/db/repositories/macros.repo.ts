// ---------------------------------------------------------------------------
// FrostDeck  -  Macros Repository
// ---------------------------------------------------------------------------

import { getDatabase, saveDatabase } from '../database'

// ---------------------------------------------------------------------------
// Row / Model mapping
// ---------------------------------------------------------------------------

interface MacroRow {
  id: string
  name: string
  description: string
  events_json: string
  event_count: number
  duration: number
  tags: string
  hotkey: string | null
  use_window_anchors: number
  dangerous_confirmed: number
  created_at: string
  updated_at: string
}

export interface Macro {
  id: string
  name: string
  description: string
  eventsJson: string
  eventCount: number
  duration: number
  tags: string
  hotkey?: string | null
  useWindowAnchors?: boolean
  dangerousConfirmed?: boolean
  createdAt: string
  updatedAt: string
}

function rowToMacro(row: MacroRow): Macro {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    eventsJson: row.events_json,
    eventCount: row.event_count,
    duration: row.duration,
    tags: row.tags,
    hotkey: row.hotkey ?? null,
    useWindowAnchors: (row.use_window_anchors ?? 1) === 1,
    dangerousConfirmed: (row.dangerous_confirmed ?? 0) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getAllMacros(): Macro[] {
  const db = getDatabase()
  const rows = db.prepare('SELECT * FROM macros ORDER BY created_at DESC').all() as MacroRow[]
  return rows.map(rowToMacro)
}

export function getMacroById(id: string): Macro | null {
  const db = getDatabase()
  const row = db.prepare('SELECT * FROM macros WHERE id = ?').get(id) as MacroRow | undefined
  return row ? rowToMacro(row) : null
}

export function createMacro(macro: Macro): void {
  const db = getDatabase()
  const safeDuration = Number.isFinite(macro.duration) ? macro.duration : 0
  db.prepare(
    `INSERT INTO macros
       (id, name, description, events_json, event_count, duration, tags,
        hotkey, use_window_anchors, dangerous_confirmed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    macro.id,
    macro.name,
    macro.description,
    macro.eventsJson,
    macro.eventCount,
    safeDuration,
    macro.tags,
    macro.hotkey ?? null,
    macro.useWindowAnchors === false ? 0 : 1,
    macro.dangerousConfirmed ? 1 : 0,
    macro.createdAt,
    macro.updatedAt,
  )
  saveDatabase()
}

export function updateMacro(id: string, updates: Partial<Macro>): void {
  const db = getDatabase()

  const fields: string[] = []
  const values: unknown[] = []

  if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name) }
  if (updates.description !== undefined) { fields.push('description = ?'); values.push(updates.description) }
  if (updates.eventsJson !== undefined) { fields.push('events_json = ?'); values.push(updates.eventsJson) }
  if (updates.eventCount !== undefined) { fields.push('event_count = ?'); values.push(updates.eventCount) }
  if (updates.duration !== undefined) { fields.push('duration = ?'); values.push(Number.isFinite(updates.duration) ? updates.duration : 0) }
  if (updates.tags !== undefined) { fields.push('tags = ?'); values.push(updates.tags) }
  if (updates.hotkey !== undefined) { fields.push('hotkey = ?'); values.push(updates.hotkey ?? null) }
  if (updates.useWindowAnchors !== undefined) { fields.push('use_window_anchors = ?'); values.push(updates.useWindowAnchors ? 1 : 0) }
  if (updates.dangerousConfirmed !== undefined) { fields.push('dangerous_confirmed = ?'); values.push(updates.dangerousConfirmed ? 1 : 0) }

  fields.push('updated_at = ?')
  values.push(updates.updatedAt ?? new Date().toISOString())

  if (fields.length === 0) return

  values.push(id)
  db.prepare(`UPDATE macros SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  saveDatabase()
}

export function deleteMacro(id: string): void {
  const db = getDatabase()
  db.prepare('DELETE FROM macros WHERE id = ?').run(id)
  saveDatabase()
}
