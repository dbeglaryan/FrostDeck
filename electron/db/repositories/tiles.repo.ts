// ---------------------------------------------------------------------------
// FrostDeck  -  Tiles Repository
// ---------------------------------------------------------------------------

import { getDatabase, saveDatabase } from '../database'
import type { Tile, IconConfig, TileType, TileSize } from '@shared/index'
import { safeJsonParse } from '../../utils/safe-json'

// ---------------------------------------------------------------------------
// Row ↔ Model mapping
// ---------------------------------------------------------------------------

interface TileRow {
  id: string
  page_id: string
  type: string
  name: string
  description: string
  icon: string
  size: string
  color: string
  order: number
  config: string
  tags: string
  favorite: number
  confirm_before_run: number
  disabled: number
  created_at: string
  updated_at: string
}

function rowToTile(row: TileRow): Tile {
  return {
    id: row.id,
    pageId: row.page_id,
    type: row.type as TileType,
    name: row.name,
    description: row.description,
    icon: safeJsonParse<IconConfig>(row.icon, { type: 'lucide', value: 'Square' }),
    size: row.size as TileSize,
    color: row.color,
    order: row.order,
    config: safeJsonParse<Record<string, unknown>>(row.config, {}),
    tags: safeJsonParse<string[]>(row.tags, []),
    favorite: row.favorite === 1,
    confirmBeforeRun: row.confirm_before_run === 1,
    disabled: row.disabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getTilesByPage(pageId: string): Tile[] {
  const db = getDatabase()
  const rows = db.prepare(
    'SELECT * FROM tiles WHERE page_id = ? ORDER BY "order" ASC'
  ).all(pageId) as TileRow[]
  return rows.map(rowToTile)
}

export function getAllTiles(): Record<string, Tile[]> {
  const db = getDatabase()
  const rows = db.prepare('SELECT * FROM tiles ORDER BY "order" ASC').all() as TileRow[]

  const grouped: Record<string, Tile[]> = {}
  for (const row of rows) {
    const tile = rowToTile(row)
    if (!grouped[tile.pageId]) grouped[tile.pageId] = []
    grouped[tile.pageId].push(tile)
  }
  return grouped
}

export function createTile(tile: Tile): void {
  const db = getDatabase()
  db.prepare(
    `INSERT INTO tiles
       (id, page_id, type, name, description, icon, size, color, "order",
        config, tags, favorite, confirm_before_run, disabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    tile.id,
    tile.pageId,
    tile.type,
    tile.name,
    tile.description,
    JSON.stringify(tile.icon),
    tile.size,
    tile.color,
    tile.order,
    JSON.stringify(tile.config),
    JSON.stringify(tile.tags),
    tile.favorite ? 1 : 0,
    tile.confirmBeforeRun ? 1 : 0,
    tile.disabled ? 1 : 0,
    tile.createdAt,
    tile.updatedAt
  )
  saveDatabase()
}

export function updateTile(id: string, updates: Partial<Tile>): void {
  const db = getDatabase()

  const fields: string[] = []
  const values: unknown[] = []

  if (updates.pageId !== undefined) {
    fields.push('page_id = ?')
    values.push(updates.pageId)
  }
  if (updates.type !== undefined) {
    fields.push('type = ?')
    values.push(updates.type)
  }
  if (updates.name !== undefined) {
    fields.push('name = ?')
    values.push(updates.name)
  }
  if (updates.description !== undefined) {
    fields.push('description = ?')
    values.push(updates.description)
  }
  if (updates.icon !== undefined) {
    fields.push('icon = ?')
    values.push(JSON.stringify(updates.icon))
  }
  if (updates.size !== undefined) {
    fields.push('size = ?')
    values.push(updates.size)
  }
  if (updates.color !== undefined) {
    fields.push('color = ?')
    values.push(updates.color)
  }
  if (updates.order !== undefined) {
    fields.push('"order" = ?')
    values.push(updates.order)
  }
  if (updates.config !== undefined) {
    fields.push('config = ?')
    values.push(JSON.stringify(updates.config))
  }
  if (updates.tags !== undefined) {
    fields.push('tags = ?')
    values.push(JSON.stringify(updates.tags))
  }
  if (updates.favorite !== undefined) {
    fields.push('favorite = ?')
    values.push(updates.favorite ? 1 : 0)
  }
  if (updates.confirmBeforeRun !== undefined) {
    fields.push('confirm_before_run = ?')
    values.push(updates.confirmBeforeRun ? 1 : 0)
  }
  if (updates.disabled !== undefined) {
    fields.push('disabled = ?')
    values.push(updates.disabled ? 1 : 0)
  }

  // Always touch updated_at
  fields.push('updated_at = ?')
  values.push(updates.updatedAt ?? new Date().toISOString())

  if (fields.length === 0) return

  values.push(id)
  db.prepare(`UPDATE tiles SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  saveDatabase()
}

export function deleteTile(id: string): void {
  const db = getDatabase()
  db.prepare('DELETE FROM tiles WHERE id = ?').run(id)
  saveDatabase()
}

export function reorderTiles(pageId: string, orderedIds: string[]): void {
  const db = getDatabase()
  const now = new Date().toISOString()

  const stmt = db.prepare(
    'UPDATE tiles SET "order" = ?, updated_at = ? WHERE id = ? AND page_id = ?'
  )
  for (let i = 0; i < orderedIds.length; i++) {
    stmt.run(i, now, orderedIds[i], pageId)
  }
  saveDatabase()
}
