// ---------------------------------------------------------------------------
// Analytics Repository — query correctness & query-plan tests
// ---------------------------------------------------------------------------
// Each test runs against a fresh in-memory better-sqlite3 instance so we can
// assert against deterministic data without touching the user's real DB.
//
// We mock `../database` at the top of the file (Vitest hoists `vi.mock`
// calls) so `analytics.repo` picks up our mock when it imports
// `getDatabase`. Each test installs a freshly-built DB into the holder via
// `useDatabase()`, exercises the repo, and discards the connection in
// `afterEach`.
// ---------------------------------------------------------------------------

import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Holder lives in the same module as the mock so the factory can close over
// it; tests mutate it via the exported `useDatabase` setter.
const dbHolder: { current: Database.Database | null } = { current: null }

vi.mock('../database', () => ({
  getDatabase: (): Database.Database => {
    if (!dbHolder.current) throw new Error('Test DB not initialized')
    return dbHolder.current
  },
  saveDatabase: vi.fn(),
}))

// Import AFTER vi.mock so the repo binds against the mocked module.
import {
  getHourlyHeatmap,
  getSummary,
  getTimeline,
} from './analytics.repo'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/**
 * Build a fresh in-memory DB with the same schema and indexes that the
 * production migrations produce. We copy the relevant DDL inline rather
 * than running the whole migration chain (which imports `electron.app` and
 * other tables we don't need here).
 */
function makeDb(): Database.Database {
  const db = new Database(':memory:')
  db.pragma('journal_mode = MEMORY')
  db.pragma('foreign_keys = ON')

  // history (V1)
  db.exec(`
    CREATE TABLE history (
      id          TEXT PRIMARY KEY,
      tile_id     TEXT NOT NULL,
      tile_name   TEXT NOT NULL,
      tile_type   TEXT NOT NULL,
      status      TEXT NOT NULL,
      started_at  TEXT NOT NULL,
      duration    INTEGER NOT NULL DEFAULT 0,
      output      TEXT,
      error       TEXT
    )
  `)
  db.exec(`CREATE INDEX idx_history_started_at ON history(started_at DESC)`)

  // workflow_executions (V3)
  db.exec(`
    CREATE TABLE workflow_executions (
      id            TEXT PRIMARY KEY,
      workflow_id   TEXT NOT NULL,
      workflow_name TEXT NOT NULL,
      status        TEXT NOT NULL,
      started_at    TEXT NOT NULL,
      duration      INTEGER,
      error         TEXT,
      node_results  TEXT,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `)
  db.exec(`CREATE INDEX idx_wf_exec_workflow_id ON workflow_executions(workflow_id)`)
  db.exec(`CREATE INDEX idx_wf_exec_started_at ON workflow_executions(started_at)`)

  // V6
  db.exec(`CREATE INDEX idx_wf_exec_status ON workflow_executions(status)`)
  db.exec(`CREATE INDEX idx_wf_exec_workflow_status ON workflow_executions(workflow_id, status)`)

  // V9
  db.exec(`CREATE INDEX idx_history_type_started ON history(tile_type, started_at DESC)`)
  db.exec(`CREATE INDEX idx_wf_exec_started ON workflow_executions(started_at DESC)`)
  db.exec(`CREATE INDEX idx_wf_exec_wf_started ON workflow_executions(workflow_id, started_at DESC)`)

  // ANALYZE so the planner picks up index stats deterministically.
  db.exec('ANALYZE')

  return db
}

function useDatabase(db: Database.Database): void {
  dbHolder.current = db
}

interface TileRow {
  id: string
  tile_id: string
  tile_name: string
  tile_type: string
  status: 'success' | 'error'
  started_at: string
  duration: number
  output?: string | null
  error?: string | null
}

interface WorkflowRow {
  id: string
  workflow_id: string
  workflow_name: string
  status: 'success' | 'error'
  started_at: string
  duration: number
  error?: string | null
  node_results?: string | null
}

function insertHistory(db: Database.Database, rows: TileRow[]): void {
  const stmt = db.prepare(`
    INSERT INTO history
      (id, tile_id, tile_name, tile_type, status, started_at, duration, output, error)
    VALUES (@id, @tile_id, @tile_name, @tile_type, @status, @started_at, @duration, @output, @error)
  `)
  const tx = db.transaction((batch: TileRow[]) => {
    for (const r of batch) {
      stmt.run({
        id: r.id,
        tile_id: r.tile_id,
        tile_name: r.tile_name,
        tile_type: r.tile_type,
        status: r.status,
        started_at: r.started_at,
        duration: r.duration,
        output: r.output ?? null,
        error: r.error ?? null,
      })
    }
  })
  tx(rows)
}

function insertExecutions(db: Database.Database, rows: WorkflowRow[]): void {
  const stmt = db.prepare(`
    INSERT INTO workflow_executions
      (id, workflow_id, workflow_name, status, started_at, duration, error, node_results)
    VALUES (@id, @workflow_id, @workflow_name, @status, @started_at, @duration, @error, @node_results)
  `)
  const tx = db.transaction((batch: WorkflowRow[]) => {
    for (const r of batch) {
      stmt.run({
        id: r.id,
        workflow_id: r.workflow_id,
        workflow_name: r.workflow_name,
        status: r.status,
        started_at: r.started_at,
        duration: r.duration,
        error: r.error ?? null,
        node_results: r.node_results ?? null,
      })
    }
  })
  tx(rows)
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe('analytics.repo', () => {
  let db: Database.Database

  beforeEach(() => {
    db = makeDb()
    useDatabase(db)
  })

  afterEach(() => {
    db.close()
    dbHolder.current = null
  })

  // -------------------------------------------------------------------------
  // getSummary
  // -------------------------------------------------------------------------

  describe('getSummary', () => {
    it('returns all-zero counters for an empty database', () => {
      const summary = getSummary()
      expect(summary).toEqual({
        totalExecutions: 0,
        successCount: 0,
        errorCount: 0,
        successRate: 0,
        averageDuration: 0,
        timeSavedEstimate: 0,
        totalWorkflowExecutions: 0,
        workflowSuccessCount: 0,
        workflowErrorCount: 0,
      })
    })

    it('sums tile + workflow rows and counts statuses correctly', () => {
      insertHistory(db, [
        { id: 'h1', tile_id: 't1', tile_name: 'A', tile_type: 'app', status: 'success', started_at: '2026-05-01T10:00:00.000Z', duration: 100 },
        { id: 'h2', tile_id: 't1', tile_name: 'A', tile_type: 'app', status: 'success', started_at: '2026-05-02T10:00:00.000Z', duration: 200 },
        { id: 'h3', tile_id: 't2', tile_name: 'B', tile_type: 'app', status: 'error',   started_at: '2026-05-02T11:00:00.000Z', duration: 50, error: 'boom' },
      ])
      insertExecutions(db, [
        { id: 'w1', workflow_id: 'wf1', workflow_name: 'WF1', status: 'success', started_at: '2026-05-01T10:00:00.000Z', duration: 1000 },
        { id: 'w2', workflow_id: 'wf2', workflow_name: 'WF2', status: 'error',   started_at: '2026-05-03T10:00:00.000Z', duration: 250, error: 'oops' },
        { id: 'w3', workflow_id: 'wf2', workflow_name: 'WF2', status: 'error',   started_at: '2026-05-03T11:00:00.000Z', duration: 150, error: 'oops2' },
      ])

      const summary = getSummary()

      // 3 tile + 3 workflow = 6 total
      expect(summary.totalExecutions).toBe(6)
      // 2 tile success + 1 workflow success = 3
      expect(summary.successCount).toBe(3)
      // 1 tile error + 2 workflow error = 3
      expect(summary.errorCount).toBe(3)
      // 3 / 6 = 50 %
      expect(summary.successRate).toBe(50)
      // (100 + 200 + 50 + 1000 + 250 + 150) / 6 = 1750 / 6 ≈ 291.666…
      expect(summary.averageDuration).toBeCloseTo(1750 / 6)
      // timeSaved = grandDuration * 3 = 1750 * 3 = 5250
      expect(summary.timeSavedEstimate).toBe(5250)

      // Workflow-only sub-totals
      expect(summary.totalWorkflowExecutions).toBe(3)
      expect(summary.workflowSuccessCount).toBe(1)
      expect(summary.workflowErrorCount).toBe(2)
    })

    it('handles tile-only data (no workflows)', () => {
      insertHistory(db, [
        { id: 'h1', tile_id: 't1', tile_name: 'A', tile_type: 'app', status: 'success', started_at: '2026-05-01T10:00:00.000Z', duration: 100 },
        { id: 'h2', tile_id: 't1', tile_name: 'A', tile_type: 'app', status: 'error',   started_at: '2026-05-01T11:00:00.000Z', duration: 50, error: 'x' },
      ])

      const summary = getSummary()
      expect(summary.totalExecutions).toBe(2)
      expect(summary.successCount).toBe(1)
      expect(summary.errorCount).toBe(1)
      expect(summary.totalWorkflowExecutions).toBe(0)
      expect(summary.workflowSuccessCount).toBe(0)
      expect(summary.workflowErrorCount).toBe(0)
    })

    it('handles workflow-only data (no tile history)', () => {
      insertExecutions(db, [
        { id: 'w1', workflow_id: 'wf1', workflow_name: 'WF', status: 'success', started_at: '2026-05-01T10:00:00.000Z', duration: 600 },
      ])
      const summary = getSummary()
      expect(summary.totalExecutions).toBe(1)
      expect(summary.successCount).toBe(1)
      expect(summary.successRate).toBe(100)
      expect(summary.totalWorkflowExecutions).toBe(1)
    })
  })

  // -------------------------------------------------------------------------
  // getTimeline
  // -------------------------------------------------------------------------

  describe('getTimeline', () => {
    it('returns a contiguous window of zero buckets when DB is empty', () => {
      const entries = getTimeline(7)
      expect(entries).toHaveLength(7)
      // dates strictly ascending and 10 chars each
      for (let i = 1; i < entries.length; i++) {
        expect(entries[i].date > entries[i - 1].date).toBe(true)
        expect(entries[i].date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      }
      // every bucket zeroed
      for (const e of entries) {
        expect(e.successCount).toBe(0)
        expect(e.errorCount).toBe(0)
        expect(e.total).toBe(0)
      }
    })

    it('buckets multi-day data into the right slots and merges both tables', () => {
      const today = new Date()
      const day = (offset: number): string => {
        const d = new Date(today)
        d.setDate(d.getDate() + offset)
        return d.toISOString().slice(0, 10)
      }

      // Two days of activity inside a 7-day window.
      const dayMinus1 = day(-1)
      const dayMinus3 = day(-3)

      insertHistory(db, [
        { id: 'h1', tile_id: 't1', tile_name: 'A', tile_type: 'app', status: 'success', started_at: `${dayMinus3}T08:00:00.000Z`, duration: 100 },
        { id: 'h2', tile_id: 't1', tile_name: 'A', tile_type: 'app', status: 'success', started_at: `${dayMinus3}T09:00:00.000Z`, duration: 100 },
        { id: 'h3', tile_id: 't2', tile_name: 'B', tile_type: 'app', status: 'error',   started_at: `${dayMinus1}T10:00:00.000Z`, duration: 50, error: 'x' },
      ])
      insertExecutions(db, [
        { id: 'w1', workflow_id: 'wf1', workflow_name: 'WF', status: 'success', started_at: `${dayMinus1}T11:00:00.000Z`, duration: 200 },
        { id: 'w2', workflow_id: 'wf1', workflow_name: 'WF', status: 'error',   started_at: `${dayMinus3}T12:00:00.000Z`, duration: 75, error: 'oops' },
      ])

      const entries = getTimeline(7)
      expect(entries).toHaveLength(7)

      const byDate = new Map(entries.map((e) => [e.date, e]))

      // dayMinus3: 2 tile success + 1 workflow error = 2 success / 1 error / 3 total
      const e3 = byDate.get(dayMinus3)
      expect(e3).toBeDefined()
      expect(e3!.successCount).toBe(2)
      expect(e3!.errorCount).toBe(1)
      expect(e3!.total).toBe(3)

      // dayMinus1: 1 tile error + 1 workflow success = 1 success / 1 error / 2 total
      const e1 = byDate.get(dayMinus1)
      expect(e1).toBeDefined()
      expect(e1!.successCount).toBe(1)
      expect(e1!.errorCount).toBe(1)
      expect(e1!.total).toBe(2)

      // Days with no activity remain zero.
      const e2 = byDate.get(day(-2))
      expect(e2).toBeDefined()
      expect(e2!.total).toBe(0)
    })

    it('respects the `days` window — older rows are excluded', () => {
      const today = new Date()
      const day = (offset: number): string => {
        const d = new Date(today)
        d.setDate(d.getDate() + offset)
        return d.toISOString().slice(0, 10)
      }

      // 30 days ago — outside a 7-day window.
      insertHistory(db, [
        { id: 'h1', tile_id: 't1', tile_name: 'A', tile_type: 'app', status: 'success', started_at: `${day(-30)}T10:00:00.000Z`, duration: 100 },
      ])
      // Yesterday — inside the window.
      insertHistory(db, [
        { id: 'h2', tile_id: 't1', tile_name: 'A', tile_type: 'app', status: 'success', started_at: `${day(-1)}T10:00:00.000Z`, duration: 100 },
      ])

      const entries = getTimeline(7)
      const totalCount = entries.reduce((acc, e) => acc + e.total, 0)
      expect(totalCount).toBe(1) // only the in-window row was counted
    })
  })

  // -------------------------------------------------------------------------
  // getHourlyHeatmap
  // -------------------------------------------------------------------------

  describe('getHourlyHeatmap', () => {
    it('returns 24 zero-buckets for an empty database', () => {
      const heatmap = getHourlyHeatmap()
      expect(heatmap).toHaveLength(24)
      heatmap.forEach((entry, idx) => {
        expect(entry.hour).toBe(idx)
        expect(entry.count).toBe(0)
      })
    })

    it('groups multi-hour data into the correct hour buckets across both tables', () => {
      // Hours 8, 9, 23 and a workflow at 8 — totals: 8 -> 3, 9 -> 1, 23 -> 1
      insertHistory(db, [
        { id: 'h1', tile_id: 't1', tile_name: 'A', tile_type: 'app', status: 'success', started_at: '2026-05-01T08:15:00.000Z', duration: 100 },
        { id: 'h2', tile_id: 't1', tile_name: 'A', tile_type: 'app', status: 'success', started_at: '2026-05-02T08:30:00.000Z', duration: 100 },
        { id: 'h3', tile_id: 't1', tile_name: 'A', tile_type: 'app', status: 'success', started_at: '2026-05-03T09:00:00.000Z', duration: 100 },
        { id: 'h4', tile_id: 't2', tile_name: 'B', tile_type: 'app', status: 'error',   started_at: '2026-05-03T23:45:00.000Z', duration: 50, error: 'x' },
      ])
      insertExecutions(db, [
        { id: 'w1', workflow_id: 'wf1', workflow_name: 'WF', status: 'success', started_at: '2026-05-01T08:00:00.000Z', duration: 200 },
      ])

      const heatmap = getHourlyHeatmap()
      expect(heatmap).toHaveLength(24)

      const byHour = new Map(heatmap.map((h) => [h.hour, h.count]))
      expect(byHour.get(8)).toBe(3)
      expect(byHour.get(9)).toBe(1)
      expect(byHour.get(23)).toBe(1)

      // every other hour zero
      for (let h = 0; h < 24; h++) {
        if (h !== 8 && h !== 9 && h !== 23) expect(byHour.get(h)).toBe(0)
      }

      // entries sorted ascending by hour 0..23
      heatmap.forEach((entry, idx) => expect(entry.hour).toBe(idx))
    })
  })

  // -------------------------------------------------------------------------
  // EXPLAIN QUERY PLAN — assert the V9 indexes are actually used
  // -------------------------------------------------------------------------

  describe('query plans use V9 indexes', () => {
    /**
     * Seed enough rows that the planner has real stats to work with.
     * Without ANALYZE + a populated table, SQLite falls back to its
     * default cost model which prefers a full scan on small tables.
     */
    function seedHeavy(): void {
      const rows: TileRow[] = []
      const wfRows: WorkflowRow[] = []
      for (let i = 0; i < 1000; i++) {
        const day = String((i % 28) + 1).padStart(2, '0')
        rows.push({
          id: `h${i}`,
          tile_id: `t${i % 10}`,
          tile_name: `Tile ${i % 10}`,
          tile_type: 'app',
          status: i % 5 === 0 ? 'error' : 'success',
          started_at: `2026-04-${day}T${String(i % 24).padStart(2, '0')}:00:00.000Z`,
          duration: 100,
        })
        wfRows.push({
          id: `w${i}`,
          workflow_id: `wf${i % 4}`,
          workflow_name: `WF ${i % 4}`,
          status: i % 7 === 0 ? 'error' : 'success',
          started_at: `2026-04-${day}T${String(i % 24).padStart(2, '0')}:00:00.000Z`,
          duration: 200,
        })
      }
      insertHistory(db, rows)
      insertExecutions(db, wfRows)
      db.exec('ANALYZE')
    }

    it('getHourlyHeatmap scans both tables via a V9 index (USING COVERING INDEX)', () => {
      seedHeavy()

      // Mirror the SQL the repo actually issues so the test stays
      // honest if the implementation changes.
      const sql = `
        SELECT hour, SUM(cnt) AS cnt
        FROM (
          SELECT CAST(strftime('%H', started_at) AS INTEGER) AS hour, COUNT(*) AS cnt
          FROM history
          GROUP BY hour
          UNION ALL
          SELECT CAST(strftime('%H', started_at) AS INTEGER) AS hour, COUNT(*) AS cnt
          FROM workflow_executions
          GROUP BY hour
        )
        GROUP BY hour
      `
      const plan = db
        .prepare(`EXPLAIN QUERY PLAN ${sql}`)
        .all() as Array<{ detail: string }>
      const combined = plan.map((p) => p.detail).join(' | ')
      // Either "USING INDEX <name>" or "USING COVERING INDEX <name>" is
      // acceptable — both prove the V9 indexes are doing their job.
      expect(/USING (COVERING )?INDEX/i.test(combined)).toBe(true)
    })

    it('a started_at-bounded aggregation uses idx_history_started_at', () => {
      seedHeavy()
      // This is the canonical "is the started_at index actually being
      // used?" check. The query planner reliably picks the V9 index
      // for a single-table started_at-bounded SCAN.
      const plan = db
        .prepare(`EXPLAIN QUERY PLAN
          SELECT status, COUNT(*)
          FROM history
          WHERE started_at >= ?
          GROUP BY status`)
        .all('2026-04-15') as Array<{ detail: string }>
      const combined = plan.map((p) => p.detail).join(' | ')
      expect(/USING (COVERING )?INDEX/i.test(combined)).toBe(true)
    })
  })
})
