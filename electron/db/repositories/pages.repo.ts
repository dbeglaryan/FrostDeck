// ---------------------------------------------------------------------------
// FrostDeck  -  Pages Repository
// ---------------------------------------------------------------------------

import { getDatabase, saveDatabase } from '../database'
import type { Page, IconConfig } from '@shared/index'
import { nanoid } from 'nanoid'
import { safeJsonParse } from '../../utils/safe-json'

// ---------------------------------------------------------------------------
// Row ↔ Model mapping
// ---------------------------------------------------------------------------

interface PageRow {
  id: string
  name: string
  icon: string
  order: number
  locked: number
  created_at: string
  updated_at: string
}

function rowToPage(row: PageRow): Page {
  return {
    id: row.id,
    name: row.name,
    icon: safeJsonParse<IconConfig>(row.icon, { type: 'lucide', value: 'Square' }),
    order: row.order,
    locked: row.locked === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getAllPages(): Page[] {
  const db = getDatabase()
  const rows = db.prepare('SELECT * FROM pages ORDER BY "order" ASC').all() as PageRow[]

  const pages = rows.map(rowToPage)

  // Seed a default "Home" page if the table is empty
  if (pages.length === 0) {
    const home = createDefaultHomePage()
    pages.push(home)
  }

  return pages
}

export function createPage(page: Page): void {
  const db = getDatabase()
  db.prepare(
    `INSERT INTO pages (id, name, icon, "order", locked, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    page.id,
    page.name,
    JSON.stringify(page.icon),
    page.order,
    page.locked ? 1 : 0,
    page.createdAt,
    page.updatedAt
  )
  saveDatabase()
}

export function updatePage(id: string, updates: Partial<Page>): void {
  const db = getDatabase()

  const fields: string[] = []
  const values: unknown[] = []

  if (updates.name !== undefined) {
    fields.push('name = ?')
    values.push(updates.name)
  }
  if (updates.icon !== undefined) {
    fields.push('icon = ?')
    values.push(JSON.stringify(updates.icon))
  }
  if (updates.order !== undefined) {
    fields.push('"order" = ?')
    values.push(updates.order)
  }
  if (updates.locked !== undefined) {
    fields.push('locked = ?')
    values.push(updates.locked ? 1 : 0)
  }

  // Always touch updated_at
  fields.push('updated_at = ?')
  values.push(updates.updatedAt ?? new Date().toISOString())

  if (fields.length === 0) return

  values.push(id)
  db.prepare(`UPDATE pages SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  saveDatabase()
}

export function deletePage(id: string): void {
  const db = getDatabase()
  db.prepare('DELETE FROM pages WHERE id = ?').run(id)
  // Cascade: delete tiles belonging to this page
  db.prepare('DELETE FROM tiles WHERE page_id = ?').run(id)
  saveDatabase()
}

export function reorderPages(orderedIds: string[]): void {
  const db = getDatabase()
  const now = new Date().toISOString()

  const stmt = db.prepare('UPDATE pages SET "order" = ?, updated_at = ? WHERE id = ?')
  for (let i = 0; i < orderedIds.length; i++) {
    stmt.run(i, now, orderedIds[i])
  }
  saveDatabase()
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createDefaultHomePage(): Page {
  const now = new Date().toISOString()
  const page: Page = {
    id: nanoid(12),
    name: 'Home',
    icon: { type: 'lucide', value: 'Home' },
    order: 0,
    locked: false,
    createdAt: now,
    updatedAt: now
  }
  createPage(page)
  return page
}
