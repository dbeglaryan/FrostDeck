// ---------------------------------------------------------------------------
// FrostDeck  -  Settings Repository  (key-value store)
// ---------------------------------------------------------------------------

import { getDatabase, saveDatabase } from '../database'

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getSetting(key: string): unknown {
  const db = getDatabase()
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined

  if (!row) return undefined
  try {
    return JSON.parse(row.value)
  } catch {
    return row.value
  }
}

export function setSetting(key: string, value: unknown): void {
  const db = getDatabase()
  const serialized = JSON.stringify(value)

  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(key, serialized)
  saveDatabase()
}

export function getAllSettings(): Record<string, unknown> {
  const db = getDatabase()
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]

  const settings: Record<string, unknown> = {}
  for (const row of rows) {
    try {
      settings[row.key] = JSON.parse(row.value)
    } catch {
      settings[row.key] = row.value
    }
  }
  return settings
}
