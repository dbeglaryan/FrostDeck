import { mkdtemp, rm, writeFile } from 'fs/promises'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { executeCsvRead, executeSqlQuery } from './data-source-executor'

let tempDir: string | undefined
const mockDatabases = new Map<string, Array<{ id: number; status: string }>>()

class MockDatabase {
  constructor(private readonly filePath: string) {}

  prepare(query: string): { all: () => Array<{ status: string }>; run: () => { changes: number } } {
    const rows = mockDatabases.get(this.filePath) ?? []
    const normalized = query.trim().replace(/\s+/g, ' ')

    return {
      all: () => {
        if (normalized === 'SELECT status FROM runs ORDER BY id') {
          return rows
            .slice()
            .sort((a, b) => a.id - b.id)
            .map(({ status }) => ({ status }))
        }
        throw new Error(`Unsupported mock SELECT query: ${query}`)
      },
      run: () => {
        const updateMatch = normalized.match(
          /^UPDATE runs SET status = '([^']+)' WHERE id = (\d+)$/i,
        )
        if (!updateMatch) {
          throw new Error(`Unsupported mock write query: ${query}`)
        }

        const [, nextStatus, rawId] = updateMatch
        const id = Number(rawId)
        let changes = 0
        const updated = rows.map((row) => {
          if (row.id !== id) return row
          changes++
          return { ...row, status: nextStatus }
        })
        mockDatabases.set(this.filePath, updated)
        return { changes }
      },
    }
  }

  close(): void {
    // No-op for the in-memory mock database.
  }
}

vi.mock('better-sqlite3', () => ({ default: MockDatabase }))

async function makeTempDir(): Promise<string> {
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'frostdeck-data-source-executor-'))
  return tempDir
}

beforeEach(() => {
  mockDatabases.clear()
})

afterEach(async () => {
  if (tempDir) {
    await rm(tempDir, { recursive: true, force: true })
    tempDir = undefined
  }
})

describe('data source executor', () => {
  it('runs select and write sqlite queries against guarded paths', async () => {
    const dir = await makeTempDir()
    const dbPath = path.join(dir, 'workflow.db')
    mockDatabases.set(dbPath, [
      { id: 1, status: 'queued' },
      { id: 2, status: 'done' },
    ])

    const selectResult = await executeSqlQuery({
      filePath: dbPath,
      query: 'SELECT status FROM runs ORDER BY id',
    })

    expect(selectResult.output).toEqual({
      rows: [{ status: 'queued' }, { status: 'done' }],
      rowCount: 2,
    })

    const updateResult = await executeSqlQuery({
      filePath: dbPath,
      query: "UPDATE runs SET status = 'running' WHERE id = 1",
    })

    expect(updateResult.output).toEqual({ changes: 1 })

    const updatedSelect = await executeSqlQuery({
      filePath: dbPath,
      query: 'SELECT status FROM runs ORDER BY id',
    })

    expect(updatedSelect.output).toEqual({
      rows: [{ status: 'running' }, { status: 'done' }],
      rowCount: 2,
    })
  })

  it('reads CSV rows with quoted delimiters', async () => {
    const dir = await makeTempDir()
    const csvPath = path.join(dir, 'rows.csv')
    await writeFile(csvPath, 'name,value\n"beta, quoted",2\nalpha,1\n', 'utf-8')

    const result = await executeCsvRead({
      filePath: csvPath,
      delimiter: ',',
    })

    expect(result.output).toEqual({
      rows: [
        { name: 'beta, quoted', value: '2' },
        { name: 'alpha', value: '1' },
      ],
      rowCount: 2,
      headers: ['name', 'value'],
    })
  })
})
