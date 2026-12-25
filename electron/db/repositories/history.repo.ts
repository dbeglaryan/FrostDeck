// ---------------------------------------------------------------------------
// FrostDeck  -  History Repository
// ---------------------------------------------------------------------------

import { getDatabase, saveDatabase } from '../database'
import type { HistoryEntry, TileType } from '@shared/index'

// ---------------------------------------------------------------------------
// Row ↔ Model mapping
// ---------------------------------------------------------------------------

interface HistoryRow {
  id: string
  tile_id: string
  tile_name: string
  tile_type: string
  status: string
  started_at: string
  duration: number
  output: string | null
  error: string | null
}

function rowToEntry(row: HistoryRow): HistoryEntry {
  return {
    id: row.id,
    tileId: row.tile_id,
    tileName: row.tile_name,
    tileType: row.tile_type as TileType,
    status: row.status as HistoryEntry['status'],
    startedAt: row.started_at,
    duration: row.duration,
    output: row.output ?? undefined,
    error: row.error ?? undefined
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getHistory(filters?: { limit?: number }): HistoryEntry[] {
  const db = getDatabase()
  const limit = filters?.limit ?? 500

  const rows = db.prepare(
    'SELECT * FROM history ORDER BY started_at DESC LIMIT ?'
  ).all(limit) as HistoryRow[]
  return rows.map(rowToEntry)
}

export function addHistoryEntry(entry: HistoryEntry): void {
  const db = getDatabase()
  db.prepare(
    `INSERT INTO history (id, tile_id, tile_name, tile_type, status, started_at, duration, output, error)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    entry.id,
    entry.tileId,
    entry.tileName,
    entry.tileType,
    entry.status,
    entry.startedAt,
    entry.duration,
    entry.output ?? null,
    entry.error ?? null
  )
  saveDatabase()
}

export function clearHistory(): void {
  const db = getDatabase()
  db.prepare('DELETE FROM history').run()
  saveDatabase()
}
