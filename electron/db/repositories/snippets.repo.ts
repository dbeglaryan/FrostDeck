// ---------------------------------------------------------------------------
// FrostDeck  -  Snippets Repository
// ---------------------------------------------------------------------------

import { getDatabase, saveDatabase } from '../database'
import type { Snippet } from '@shared/index'
import { safeJsonParse } from '../../utils/safe-json'

// ---------------------------------------------------------------------------
// Row ↔ Model mapping
// ---------------------------------------------------------------------------

interface SnippetRow {
  id: string
  name: string
  language: string
  content: string
  category: string
  tags: string
  hotkey: string | null
  created_at: string
  updated_at: string
}

function rowToSnippet(row: SnippetRow): Snippet {
  return {
    id: row.id,
    name: row.name,
    language: row.language as Snippet['language'],
    content: row.content,
    category: row.category,
    tags: safeJsonParse<string[]>(row.tags, []),
    hotkey: row.hotkey ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getAllSnippets(): Snippet[] {
  const db = getDatabase()
  const rows = db.prepare('SELECT * FROM snippets ORDER BY created_at DESC').all() as SnippetRow[]
  return rows.map(rowToSnippet)
}

export function createSnippet(snippet: Snippet): void {
  const db = getDatabase()
  db.prepare(
    `INSERT INTO snippets
       (id, name, language, content, category, tags, hotkey, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    snippet.id,
    snippet.name,
    snippet.language,
    snippet.content,
    snippet.category,
    JSON.stringify(snippet.tags),
    snippet.hotkey ?? null,
    snippet.createdAt,
    snippet.updatedAt,
  )
  saveDatabase()
}

export function updateSnippet(id: string, updates: Partial<Snippet>): void {
  const db = getDatabase()

  const fields: string[] = []
  const values: unknown[] = []

  if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name) }
  if (updates.language !== undefined) { fields.push('language = ?'); values.push(updates.language) }
  if (updates.content !== undefined) { fields.push('content = ?'); values.push(updates.content) }
  if (updates.category !== undefined) { fields.push('category = ?'); values.push(updates.category) }
  if (updates.tags !== undefined) { fields.push('tags = ?'); values.push(JSON.stringify(updates.tags)) }
  if (updates.hotkey !== undefined) { fields.push('hotkey = ?'); values.push(updates.hotkey ?? null) }

  fields.push('updated_at = ?')
  values.push(updates.updatedAt ?? new Date().toISOString())

  if (fields.length === 0) return

  values.push(id)
  db.prepare(`UPDATE snippets SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  saveDatabase()
}

export function deleteSnippet(id: string): void {
  const db = getDatabase()
  db.prepare('DELETE FROM snippets WHERE id = ?').run(id)
  saveDatabase()
}
