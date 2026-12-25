// ---------------------------------------------------------------------------
// FrostDeck  -  Analytics Repository
// ---------------------------------------------------------------------------
//
// Each analytics function below issues a SINGLE SQL statement that pulls
// stats from both `history` (tile executions) and `workflow_executions`:
//
//   getSummary       — scalar sub-queries with conditional aggregates
//                      (`SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END)`)
//                      so all per-source totals come back in one row.
//   getTimeline      — UNION ALL of two GROUP BY day/status sub-queries,
//                      pre-summed in SQL; the JS only pre-fills empty days.
//   getHourlyHeatmap — UNION ALL of two GROUP BY hour sub-queries; the JS
//                      only pre-fills the 0–23 hour buckets.
//
// All three rely on the V9 analytics indexes (`idx_history_started_at`,
// `idx_wf_exec_started`, etc.) for covering-index scans rather than full
// table scans. EXPLAIN-QUERY-PLAN regressions are guarded in
// `analytics.repo.test.ts`.
//
// Public function signatures and return shapes are unchanged — the renderer
// (`src/pages/AnalyticsPage.tsx`, `src/components/analytics/types.ts`) and
// the IPC handlers (`electron/ipc/index.ts`) consume specific shapes.
// ---------------------------------------------------------------------------

import { getDatabase } from '../database'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AnalyticsSummary {
  totalExecutions: number
  successCount: number
  errorCount: number
  successRate: number
  averageDuration: number
  timeSavedEstimate: number
  totalWorkflowExecutions: number
  workflowSuccessCount: number
  workflowErrorCount: number
}

export interface TimelineEntry {
  date: string
  successCount: number
  errorCount: number
  total: number
}

export interface TopTile {
  tileId: string
  tileName: string
  tileType: string
  executionCount: number
  successCount: number
  errorCount: number
  avgDuration: number
}

export interface TopWorkflow {
  workflowId: string
  workflowName: string
  executionCount: number
  successCount: number
  errorCount: number
  avgDuration: number
}

export interface RecentError {
  id: string
  name: string
  type: 'tile' | 'workflow'
  error: string
  startedAt: string
  duration: number
}

export interface HourlyHeatmap {
  hour: number
  count: number
}

// ---------------------------------------------------------------------------
// Internal row shapes
// ---------------------------------------------------------------------------

interface SummaryRow {
  h_total: number | null
  h_success: number | null
  h_error: number | null
  h_duration: number | null
  w_total: number | null
  w_success: number | null
  w_error: number | null
  w_duration: number | null
}

interface TimelineRow {
  day: string
  status: string
  cnt: number
}

interface HeatmapRow {
  hour: number
  cnt: number
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

/**
 * Per-source totals (tile vs. workflow) collected in a single SQL statement
 * using scalar sub-queries with conditional aggregates. Each sub-query is
 * a one-row aggregation against an indexed table, so SQLite can answer it
 * with a covering-index scan (V9: `idx_history_started_at`,
 * `idx_wf_exec_started`). One prepared statement, one round-trip, all
 * counters in one row — the previous shape did two round-trips and merged
 * in JS.
 *
 * Why scalar sub-queries instead of UNION ALL? An outer UNION ALL forces
 * SQLite to materialise both legs into a temp B-tree before grouping,
 * which on 100k rows is meaningfully slower than running each aggregation
 * directly against its own index.
 */
export function getSummary(): AnalyticsSummary {
  const db = getDatabase()

  let tileTotal = 0
  let tileSuccess = 0
  let tileError = 0
  let tileDuration = 0

  let workflowTotal = 0
  let workflowSuccess = 0
  let workflowError = 0
  let workflowDuration = 0

  try {
    const row = db.prepare(`
      SELECT
        (SELECT COUNT(*)                                                FROM history)             AS h_total,
        (SELECT SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END)     FROM history)             AS h_success,
        (SELECT SUM(CASE WHEN status = 'error'   THEN 1 ELSE 0 END)     FROM history)             AS h_error,
        (SELECT COALESCE(SUM(duration), 0)                              FROM history)             AS h_duration,
        (SELECT COUNT(*)                                                FROM workflow_executions) AS w_total,
        (SELECT SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END)     FROM workflow_executions) AS w_success,
        (SELECT SUM(CASE WHEN status = 'error'   THEN 1 ELSE 0 END)     FROM workflow_executions) AS w_error,
        (SELECT COALESCE(SUM(duration), 0)                              FROM workflow_executions) AS w_duration
    `).get() as SummaryRow | undefined

    if (row) {
      tileTotal = Number(row.h_total) || 0
      tileSuccess = Number(row.h_success) || 0
      tileError = Number(row.h_error) || 0
      tileDuration = Number(row.h_duration) || 0
      workflowTotal = Number(row.w_total) || 0
      workflowSuccess = Number(row.w_success) || 0
      workflowError = Number(row.w_error) || 0
      workflowDuration = Number(row.w_duration) || 0
    }
  } catch {
    // One of the tables doesn't exist yet (fresh install before any
    // migration ran, or a test DB that only seeds one of the two
    // tables). Fall back to all-zero counters — the renderer renders
    // an empty dashboard rather than crashing.
  }

  const grandTotal = tileTotal + workflowTotal
  const grandSuccess = tileSuccess + workflowSuccess
  const grandDuration = tileDuration + workflowDuration

  return {
    totalExecutions: grandTotal,
    successCount: grandSuccess,
    errorCount: tileError + workflowError,
    successRate: grandTotal > 0 ? (grandSuccess / grandTotal) * 100 : 0,
    averageDuration: grandTotal > 0 ? grandDuration / grandTotal : 0,
    timeSavedEstimate: grandDuration * 3, // rough heuristic: 3x manual time
    totalWorkflowExecutions: workflowTotal,
    workflowSuccessCount: workflowSuccess,
    workflowErrorCount: workflowError,
  }
}

/**
 * Per-day success / error / total buckets for the last `days` calendar days.
 * Uses one UNION-ALL query grouped by `(strftime('%Y-%m-%d', started_at), status)`.
 * The renderer expects every day in the range to be present (even with zero
 * counts) so the chart axis stays contiguous, so we pre-fill an entry for
 * each day in JS and merge the SQL rows in.
 */
export function getTimeline(days: number = 7): TimelineEntry[] {
  const db = getDatabase()

  // Pre-fill contiguous date range so the chart axis is dense even on
  // empty days — the SQL query alone would only return rows for days
  // that have at least one execution.
  const entries: TimelineEntry[] = []
  const byDate = new Map<string, TimelineEntry>()
  const now = new Date()
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const dateStr = d.toISOString().slice(0, 10)
    const entry: TimelineEntry = { date: dateStr, successCount: 0, errorCount: 0, total: 0 }
    entries.push(entry)
    byDate.set(dateStr, entry)
  }

  if (entries.length === 0) return entries

  try {
    const startDate = entries[0].date
    const rows = db.prepare(`
      SELECT day, status, SUM(cnt) AS cnt
      FROM (
        SELECT strftime('%Y-%m-%d', started_at) AS day, status, COUNT(*) AS cnt
        FROM history
        WHERE started_at >= ?
        GROUP BY day, status
        UNION ALL
        SELECT strftime('%Y-%m-%d', started_at) AS day, status, COUNT(*) AS cnt
        FROM workflow_executions
        WHERE started_at >= ?
        GROUP BY day, status
      )
      GROUP BY day, status
    `).all(startDate, startDate) as TimelineRow[]

    for (const row of rows) {
      const entry = byDate.get(row.day)
      if (!entry) continue
      const cnt = Number(row.cnt) || 0
      if (row.status === 'success') entry.successCount += cnt
      else if (row.status === 'error') entry.errorCount += cnt
      entry.total += cnt
    }
  } catch {
    // Either table missing — return the zero-filled entries.
  }

  return entries
}

export function getTopTiles(limit: number = 10): TopTile[] {
  const db = getDatabase()

  try {
    const rows = db.prepare(`
      SELECT
        tile_id,
        tile_name,
        tile_type,
        COUNT(*) as execution_count,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success_count,
        SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as error_count,
        AVG(duration) as avg_duration
      FROM history
      GROUP BY tile_id
      ORDER BY execution_count DESC
      LIMIT ?
    `).all(limit) as Array<{
      tile_id: string
      tile_name: string
      tile_type: string
      execution_count: number
      success_count: number
      error_count: number
      avg_duration: number | null
    }>
    return rows.map((row) => ({
      tileId: row.tile_id,
      tileName: row.tile_name,
      tileType: row.tile_type,
      executionCount: Number(row.execution_count),
      successCount: Number(row.success_count),
      errorCount: Number(row.error_count),
      avgDuration: Number(row.avg_duration) || 0,
    }))
  } catch {
    return []
  }
}

export function getTopWorkflows(limit: number = 10): TopWorkflow[] {
  const db = getDatabase()

  try {
    const rows = db.prepare(`
      SELECT
        workflow_id,
        workflow_name,
        COUNT(*) as execution_count,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success_count,
        SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as error_count,
        AVG(duration) as avg_duration
      FROM workflow_executions
      GROUP BY workflow_id
      ORDER BY execution_count DESC
      LIMIT ?
    `).all(limit) as Array<{
      workflow_id: string
      workflow_name: string
      execution_count: number
      success_count: number
      error_count: number
      avg_duration: number | null
    }>
    return rows.map((row) => ({
      workflowId: row.workflow_id,
      workflowName: row.workflow_name,
      executionCount: Number(row.execution_count),
      successCount: Number(row.success_count),
      errorCount: Number(row.error_count),
      avgDuration: Number(row.avg_duration) || 0,
    }))
  } catch {
    return []
  }
}

export function getRecentErrors(limit: number = 10): RecentError[] {
  const db = getDatabase()
  const errors: RecentError[] = []

  // Tile errors
  try {
    const rows = db.prepare(`
      SELECT id, tile_name as name, 'tile' as type, error, started_at, duration
      FROM history
      WHERE status = 'error' AND error IS NOT NULL
      ORDER BY started_at DESC
      LIMIT ?
    `).all(limit) as Array<{
      id: string
      name: string
      type: string
      error: string | null
      started_at: string
      duration: number | null
    }>
    for (const row of rows) {
      errors.push({
        id: row.id,
        name: row.name,
        type: 'tile',
        error: row.error || '',
        startedAt: row.started_at,
        duration: Number(row.duration) || 0,
      })
    }
  } catch {
    // ignore
  }

  // Workflow errors
  try {
    const rows = db.prepare(`
      SELECT id, workflow_name as name, 'workflow' as type, error, started_at, duration
      FROM workflow_executions
      WHERE status = 'error' AND error IS NOT NULL
      ORDER BY started_at DESC
      LIMIT ?
    `).all(limit) as Array<{
      id: string
      name: string
      type: string
      error: string | null
      started_at: string
      duration: number | null
    }>
    for (const row of rows) {
      errors.push({
        id: row.id,
        name: row.name,
        type: 'workflow',
        error: row.error || '',
        startedAt: row.started_at,
        duration: Number(row.duration) || 0,
      })
    }
  } catch {
    // ignore
  }

  // Sort by date, take top N
  errors.sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  return errors.slice(0, limit)
}

/**
 * Per-hour-of-day execution counts (24 buckets, 0–23). Single UNION-ALL
 * query groups by hour across both tables. Pre-fill all 24 hours in JS so
 * the heatmap is always 24 entries — sparse data shouldn't leave gaps in
 * the renderer.
 */
export function getHourlyHeatmap(): HourlyHeatmap[] {
  const db = getDatabase()
  const hourMap: number[] = new Array(24).fill(0)

  try {
    const rows = db.prepare(`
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
    `).all() as HeatmapRow[]

    for (const row of rows) {
      const hour = Number(row.hour)
      if (hour >= 0 && hour < 24) {
        hourMap[hour] += Number(row.cnt) || 0
      }
    }
  } catch {
    // ignore — return the zero-filled 24-element array
  }

  return hourMap.map((count, hour) => ({ hour, count }))
}
