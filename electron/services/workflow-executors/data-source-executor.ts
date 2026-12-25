import { readFile } from 'fs/promises'
import { assertSafeWorkflowPath } from '../workflow-execution-guards'
import type { WorkflowExecutorResult } from './types'

function createResult(output: unknown): WorkflowExecutorResult {
  return { output, activeHandle: undefined }
}

function parseCsvLine(line: string, delimiter: string): string[] {
  if (!delimiter) {
    throw new Error('CSV Read failed: delimiter cannot be empty')
  }

  const values: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const char = line[i]

    if (char === '"') {
      const next = line[i + 1]
      if (inQuotes && next === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
      continue
    }

    if (!inQuotes && line.startsWith(delimiter, i)) {
      values.push(current.trim())
      current = ''
      i += delimiter.length - 1
      continue
    }

    current += char
  }

  values.push(current.trim())
  return values
}

export async function executeSqlQuery(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const filePath = String(config.filePath ?? '')
  const query = String(config.query ?? '')

  if (!filePath) throw new Error('SQL Query failed: no database file path configured')
  if (!query) throw new Error('SQL Query failed: no query configured')

  const safeFilePath = assertSafeWorkflowPath(filePath, 'SQL database path')
  const Database = (await import('better-sqlite3')).default
  const db = new Database(safeFilePath, { readonly: config.readOnly === true, fileMustExist: config.readOnly === true })

  try {
    const trimmed = query.trim().toUpperCase()
    if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH') || trimmed.startsWith('PRAGMA')) {
      const rows = db.prepare(query).all()
      return createResult({ rows, rowCount: rows.length })
    }

    const result = db.prepare(query).run()
    return createResult({ changes: result.changes })
  } catch (err) {
    throw new Error(
      `SQL Query failed for ${safeFilePath}: ${err instanceof Error ? err.message : String(err)}`,
    )
  } finally {
    db.close()
  }
}

export async function executeCsvRead(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const filePath = String(config.filePath ?? '')
  if (!filePath) throw new Error('CSV Read failed: no file path configured')

  const safeFilePath = assertSafeWorkflowPath(filePath, 'CSV read path')
  const content = await readFile(safeFilePath, 'utf-8')
  const delimiter = String(config.delimiter ?? ',')
  const maxRows = Number(config.maxRows) || Infinity
  const lines = content.split(/\r?\n/).filter((line) => line.trim())

  if (config.hasHeaders !== false && lines.length > 0) {
    const headers = parseCsvLine(lines[0].replace(/^\uFEFF/, ''), delimiter)
    const rows = lines.slice(1, maxRows + 1).map((line) => {
      const values = parseCsvLine(line, delimiter)
      return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? '']))
    })
    return createResult({ rows, rowCount: rows.length, headers })
  }

  const rows = lines.slice(0, maxRows).map((line) => parseCsvLine(line.replace(/^\uFEFF/, ''), delimiter))
  return createResult({ rows, rowCount: rows.length })
}
