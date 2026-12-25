// ---------------------------------------------------------------------------
// FrostDeck  -  ExecutionTimelinePanel  (Gantt-chart style execution timeline)
// ---------------------------------------------------------------------------

import { useMemo, useState, useCallback, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Timer,
  Zap,
  Gauge,
  AlertTriangle,
  GanttChart,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { transitions } from '@/design-system/animations'
import { useWorkflowStore } from '@/stores/workflowStore'
import type { ExecutionLogEntry } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TimelineRow {
  entry: ExecutionLogEntry
  /** Row index (parallel nodes share the same horizontal time position but different rows) */
  row: number
  /** Start offset in ms relative to the earliest timestamp */
  offsetMs: number
  /** Duration in ms */
  durationMs: number
}

interface TooltipData {
  entry: ExecutionLogEntry
  x: number
  y: number
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDurationCompact(ms: number): string {
  if (ms <= 0) return '--'
  if (ms < 1000) return `${Math.round(ms)}ms`
  const seconds = ms / 1000
  if (seconds < 60) return `${seconds.toFixed(1)}s`
  const minutes = Math.floor(seconds / 60)
  const remainSec = (seconds % 60).toFixed(0)
  return `${minutes}m ${remainSec}s`
}

function getBarColor(status: ExecutionLogEntry['status']): string {
  switch (status) {
    case 'success':
      return 'color-mix(in srgb, var(--fr-ok) 85%, transparent)'
    case 'error':
      return 'color-mix(in srgb, var(--fr-danger) 85%, transparent)'
    case 'running':
      return 'color-mix(in srgb, var(--fr-text-2) 85%, transparent)'
    case 'skipped':
      return 'color-mix(in srgb, var(--fr-text-3) 50%, transparent)'
    case 'queued':
      return 'color-mix(in srgb, var(--fr-warn) 70%, transparent)'
    case 'paused':
      return 'color-mix(in srgb, var(--fr-warn) 70%, transparent)'
    default:
      return 'color-mix(in srgb, var(--fr-text-3) 50%, transparent)'
  }
}

function getBarBorderColor(status: ExecutionLogEntry['status']): string {
  switch (status) {
    case 'success':
      return 'var(--fr-ok)'
    case 'error':
      return 'var(--fr-danger)'
    case 'running':
      return 'var(--fr-text-2)'
    case 'skipped':
      return 'color-mix(in srgb, var(--fr-text-3) 70%, transparent)'
    case 'queued':
      return 'color-mix(in srgb, var(--fr-warn) 90%, transparent)'
    case 'paused':
      return 'color-mix(in srgb, var(--fr-warn) 90%, transparent)'
    default:
      return 'color-mix(in srgb, var(--fr-text-3) 70%, transparent)'
  }
}

// ---------------------------------------------------------------------------
// Build timeline rows with parallel detection
// ---------------------------------------------------------------------------

function buildTimelineRows(entries: ExecutionLogEntry[]): {
  rows: TimelineRow[]
  totalDurationMs: number
  totalRowCount: number
} {
  // Filter out system entries and entries with no meaningful timestamp
  const nodeEntries = entries.filter(
    (e) => e.nodeId !== '_system' && e.timestamp > 0,
  )

  if (nodeEntries.length === 0) {
    return { rows: [], totalDurationMs: 0, totalRowCount: 0 }
  }

  // Each entry's timestamp is when it was logged (completed). Its start = timestamp - duration.
  const startTimestamp = Math.min(
    ...nodeEntries.map((e) => {
      const dur = e.duration > 0 ? e.duration : 0
      return e.timestamp - dur
    }),
  )

  // Build raw row data without row assignment
  const rawRows = nodeEntries.map((entry) => {
    const dur = entry.duration > 0 ? entry.duration : 50 // minimum bar width for 0-duration
    const entryStart = entry.timestamp - dur
    const offsetMs = entryStart - startTimestamp

    return {
      entry,
      offsetMs: Math.max(0, offsetMs),
      durationMs: dur,
    }
  })

  // Assign rows: use a greedy interval scheduling approach to detect parallelism
  // Each "row" is a lane. We assign each bar to the first lane where it doesn't overlap.
  const lanes: { end: number }[] = []
  const rows: TimelineRow[] = []

  for (const raw of rawRows) {
    const barStart = raw.offsetMs
    const barEnd = raw.offsetMs + raw.durationMs

    let assignedRow = -1
    for (let i = 0; i < lanes.length; i++) {
      if (barStart >= lanes[i].end) {
        assignedRow = i
        lanes[i].end = barEnd
        break
      }
    }

    if (assignedRow === -1) {
      assignedRow = lanes.length
      lanes.push({ end: barEnd })
    }

    rows.push({
      entry: raw.entry,
      row: assignedRow,
      offsetMs: raw.offsetMs,
      durationMs: raw.durationMs,
    })
  }

  // Total duration from earliest start to latest end
  const totalDurationMs = Math.max(
    ...rawRows.map((r) => r.offsetMs + r.durationMs),
    1, // avoid division by zero
  )

  return { rows, totalDurationMs, totalRowCount: lanes.length }
}

// ---------------------------------------------------------------------------
// Time axis tick generation
// ---------------------------------------------------------------------------

function generateTicks(
  totalDurationMs: number,
  containerWidth: number,
): { label: string; pct: number }[] {
  if (totalDurationMs <= 0 || containerWidth <= 0) return []

  // Determine a nice tick interval
  const targetTickCount = Math.max(3, Math.min(12, Math.floor(containerWidth / 80)))
  const rawInterval = totalDurationMs / targetTickCount

  // Snap to nice intervals
  const niceIntervals = [
    10, 25, 50, 100, 250, 500, 1000, 2000, 5000, 10000, 30000, 60000,
  ]
  let interval = niceIntervals.find((n) => n >= rawInterval) ?? rawInterval

  // Handle very large durations
  if (interval < rawInterval) {
    interval = Math.ceil(rawInterval / 10000) * 10000
  }

  const ticks: { label: string; pct: number }[] = []
  for (let t = 0; t <= totalDurationMs; t += interval) {
    const pct = (t / totalDurationMs) * 100
    if (pct > 100) break

    let label: string
    if (t === 0) {
      label = '0s'
    } else if (t < 1000) {
      label = `${t}ms`
    } else {
      const sec = t / 1000
      label = sec % 1 === 0 ? `${sec}s` : `${sec.toFixed(1)}s`
    }

    ticks.push({ label, pct })
  }

  return ticks
}

// ---------------------------------------------------------------------------
// Summary stats computation
// ---------------------------------------------------------------------------

interface SummaryStats {
  totalDurationMs: number
  nodeCount: number
  completedCount: number
  fastest: { label: string; durationMs: number } | null
  slowest: { label: string; durationMs: number } | null
  bottleneck: { label: string; durationMs: number; pct: number } | null
}

function computeSummaryStats(entries: ExecutionLogEntry[]): SummaryStats | null {
  const nodeEntries = entries.filter(
    (e) => e.nodeId !== '_system' && e.duration > 0,
  )
  const allNodeEntries = entries.filter((e) => e.nodeId !== '_system')

  if (nodeEntries.length === 0) return null

  const startTimes = nodeEntries.map((e) => e.timestamp - e.duration)
  const endTimes = nodeEntries.map((e) => e.timestamp)
  const totalDurationMs = Math.max(...endTimes) - Math.min(...startTimes)

  let fastest = nodeEntries[0]
  let slowest = nodeEntries[0]

  for (const entry of nodeEntries) {
    if (entry.duration < fastest.duration) fastest = entry
    if (entry.duration > slowest.duration) slowest = entry
  }

  const bottleneckPct =
    totalDurationMs > 0 ? (slowest.duration / totalDurationMs) * 100 : 0

  return {
    totalDurationMs,
    nodeCount: allNodeEntries.length,
    completedCount: nodeEntries.length,
    fastest: { label: fastest.nodeLabel, durationMs: fastest.duration },
    slowest: { label: slowest.nodeLabel, durationMs: slowest.duration },
    bottleneck:
      bottleneckPct > 30
        ? {
            label: slowest.nodeLabel,
            durationMs: slowest.duration,
            pct: bottleneckPct,
          }
        : null,
  }
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ROW_HEIGHT = 28
const BAR_HEIGHT = 18
const BAR_VERTICAL_PADDING = (ROW_HEIGHT - BAR_HEIGHT) / 2
const LABEL_COLUMN_WIDTH = 120
const MIN_BAR_WIDTH_PCT = 0.8

// ---------------------------------------------------------------------------
// ExecutionTimelinePanel
// ---------------------------------------------------------------------------

export function ExecutionTimelinePanel() {
  const executionLog = useWorkflowStore((s) => s.executionLog)
  const selectNode = useWorkflowStore((s) => s.selectNode)

  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(600)
  const [tooltip, setTooltip] = useState<TooltipData | null>(null)
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)

  // Measure container width for auto-scaling
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const observer = new ResizeObserver((observed) => {
      for (const entry of observed) {
        setContainerWidth(entry.contentRect.width)
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Build timeline data
  const { rows, totalDurationMs, totalRowCount } = useMemo(
    () => buildTimelineRows(executionLog),
    [executionLog],
  )

  // Time axis ticks
  const ticks = useMemo(
    () => generateTicks(totalDurationMs, containerWidth - LABEL_COLUMN_WIDTH),
    [totalDurationMs, containerWidth],
  )

  // Summary stats
  const stats = useMemo(() => computeSummaryStats(executionLog), [executionLog])

  // Handlers
  const handleBarClick = useCallback(
    (nodeId: string) => {
      selectNode(nodeId)
    },
    [selectNode],
  )

  const handleBarMouseEnter = useCallback(
    (entry: ExecutionLogEntry, e: React.MouseEvent) => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      setTooltip({
        entry,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      })
      setHoveredNodeId(entry.nodeId)
    },
    [],
  )

  const handleBarMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!tooltip) return
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      setTooltip((prev) =>
        prev
          ? { ...prev, x: e.clientX - rect.left, y: e.clientY - rect.top }
          : null,
      )
    },
    [tooltip],
  )

  const handleBarMouseLeave = useCallback(() => {
    setTooltip(null)
    setHoveredNodeId(null)
  }, [])

  // Determine which label to render per row (first entry in each row lane)
  const rowLabelEntries = useMemo(() => {
    const seen = new Set<number>()
    const labels: Record<number, ExecutionLogEntry> = {}
    for (const r of rows) {
      if (!seen.has(r.row)) {
        seen.add(r.row)
        labels[r.row] = r.entry
      }
    }
    return labels
  }, [rows])

  const hasEntries = rows.length > 0

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={transitions.fast}
      className="flex flex-col h-full bg-clear"
    >
      {/* Summary stats bar */}
      {stats && (
        <div className="flex items-center gap-4 px-4 py-1.5 border-b border-line text-small shrink-0 flex-wrap">
          <div className="flex items-center gap-1 text-text-3">
            <Timer className="w-3 h-3" />
            <span>Total:</span>
            <span className="text-text-2 font-medium tabular-nums">
              {formatDurationCompact(stats.totalDurationMs)}
            </span>
          </div>

          <div className="flex items-center gap-1 text-text-3">
            <span>Nodes:</span>
            <span className="text-text-2 font-medium tabular-nums">
              {stats.completedCount}/{stats.nodeCount}
            </span>
          </div>

          {stats.fastest && (
            <div className="flex items-center gap-1 text-text-3">
              <Zap className="w-3 h-3 text-text-2" />
              <span>Fastest:</span>
              <span className="text-ok font-medium truncate max-w-[100px]">
                {stats.fastest.label}
              </span>
              <span className="text-text-2 tabular-nums">
                ({formatDurationCompact(stats.fastest.durationMs)})
              </span>
            </div>
          )}

          {stats.slowest && (
            <div className="flex items-center gap-1 text-text-3">
              <Gauge className="w-3 h-3 text-text-2" />
              <span>Slowest:</span>
              <span className="text-warn font-medium truncate max-w-[100px]">
                {stats.slowest.label}
              </span>
              <span className="text-text-2 tabular-nums">
                ({formatDurationCompact(stats.slowest.durationMs)})
              </span>
            </div>
          )}

          {stats.bottleneck && (
            <div className="flex items-center gap-1 text-text-3">
              <AlertTriangle className="w-3 h-3 text-danger" />
              <span className="text-danger">
                Bottleneck: {stats.bottleneck.pct.toFixed(0)}%
              </span>
            </div>
          )}
        </div>
      )}

      {/* Timeline area */}
      <div
        ref={containerRef}
        className="flex-1 overflow-x-auto overflow-y-auto relative"
        onMouseLeave={handleBarMouseLeave}
      >
        {!hasEntries ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center h-full text-center py-8">
            <GanttChart className="w-6 h-6 text-text-3 mb-2" />
            <p className="text-small text-text-3">
              No execution timeline yet
            </p>
            <p className="text-small text-text-3 mt-0.5">
              Run the workflow to visualize execution timing
            </p>
          </div>
        ) : (
          <div className="min-w-full">
            {/* Time axis header */}
            <div
              className="flex border-b border-line sticky top-0 bg-frost z-10"
              style={{ height: 24 }}
            >
              {/* Label column header */}
              <div
                className="shrink-0 border-r border-line flex items-center px-2"
                style={{ width: LABEL_COLUMN_WIDTH }}
              >
                <span className="text-small text-text-3 font-semibold">
                  Node
                </span>
              </div>

              {/* Time axis ticks */}
              <div className="flex-1 relative">
                {ticks.map((tick, i) => (
                  <div
                    key={i}
                    className="absolute top-0 h-full flex items-center"
                    style={{ left: `${tick.pct}%` }}
                  >
                    <span className="text-small text-text-3 tabular-nums font-mono pl-1 whitespace-nowrap">
                      {tick.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Timeline rows */}
            <div
              className="relative"
              style={{ height: totalRowCount * ROW_HEIGHT }}
            >
              {/* Vertical grid lines */}
              {ticks.map((tick, i) => (
                <div
                  key={`grid-${i}`}
                  className="absolute top-0 bottom-0 border-l border-line"
                  style={{
                    left: `calc(${LABEL_COLUMN_WIDTH}px + (100% - ${LABEL_COLUMN_WIDTH}px) * ${tick.pct / 100})`,
                  }}
                />
              ))}

              {/* Row backgrounds (alternating) */}
              {Array.from({ length: totalRowCount }, (_, i) => (
                <div
                  key={`row-bg-${i}`}
                  className={cn(
                    'absolute left-0 right-0',
                    i % 2 === 1 && 'bg-hover',
                  )}
                  style={{
                    top: i * ROW_HEIGHT,
                    height: ROW_HEIGHT,
                  }}
                />
              ))}

              {/* Row labels (one per lane) */}
              {Object.entries(rowLabelEntries).map(([rowIdx, entry]) => {
                const row = Number(rowIdx)
                return (
                  <div
                    key={`label-${row}`}
                    className="absolute border-r border-line flex items-center px-2 z-[2] bg-clear"
                    style={{
                      top: row * ROW_HEIGHT,
                      left: 0,
                      width: LABEL_COLUMN_WIDTH,
                      height: ROW_HEIGHT,
                    }}
                  >
                    <span className="text-small text-text-2 truncate">
                      {entry.nodeLabel}
                    </span>
                  </div>
                )
              })}

              {/* Bars */}
              {rows.map((timelineRow, i) => {
                const leftPct =
                  totalDurationMs > 0
                    ? (timelineRow.offsetMs / totalDurationMs) * 100
                    : 0
                const widthPct =
                  totalDurationMs > 0
                    ? Math.max(
                        (timelineRow.durationMs / totalDurationMs) * 100,
                        MIN_BAR_WIDTH_PCT,
                      )
                    : MIN_BAR_WIDTH_PCT

                const isHovered = hoveredNodeId === timelineRow.entry.nodeId
                const isRunning = timelineRow.entry.status === 'running'

                return (
                  <motion.div
                    key={`${timelineRow.entry.nodeId}-${i}`}
                    initial={{ scaleX: 0, opacity: 0 }}
                    animate={{ scaleX: 1, opacity: 1 }}
                    transition={{
                      ...transitions.fast,
                      delay: i * 0.03,
                    }}
                    className={cn(
                      'absolute cursor-pointer transition-shadow duration-100',
                      'rounded-check',
                      isHovered &&
                        'ring-1 ring-control',
                      isRunning && '',
                    )}
                    style={{
                      top:
                        timelineRow.row * ROW_HEIGHT + BAR_VERTICAL_PADDING,
                      left: `calc(${LABEL_COLUMN_WIDTH}px + (100% - ${LABEL_COLUMN_WIDTH}px) * ${leftPct / 100})`,
                      width: `calc((100% - ${LABEL_COLUMN_WIDTH}px) * ${widthPct / 100})`,
                      height: BAR_HEIGHT,
                      backgroundColor: getBarColor(
                        timelineRow.entry.status,
                      ),
                      borderLeft: `2px solid ${getBarBorderColor(timelineRow.entry.status)}`,
                      transformOrigin: 'left center',
                      zIndex: isHovered ? 5 : 1,
                    }}
                    onClick={() => handleBarClick(timelineRow.entry.nodeId)}
                    onMouseEnter={(e) =>
                      handleBarMouseEnter(timelineRow.entry, e)
                    }
                    onMouseMove={handleBarMouseMove}
                    onMouseLeave={handleBarMouseLeave}
                  >
                    {/* Inline label (only if bar is wide enough) */}
                    <div className="absolute inset-0 flex items-center px-1.5 overflow-hidden">
                      <span className="text-small text-text font-medium truncate drop-shadow-sm">
                        {timelineRow.entry.nodeLabel}
                      </span>
                      <span className="text-small text-text-2 ml-auto shrink-0 tabular-nums pl-1">
                        {formatDurationCompact(timelineRow.durationMs)}
                      </span>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          </div>
        )}

        {/* Tooltip */}
        <AnimatePresence>
          {tooltip && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.1 }}
              className="absolute z-50 pointer-events-none"
              style={{
                left: Math.min(tooltip.x + 12, containerWidth - 220),
                top: tooltip.y - 8,
              }}
            >
              <div className="bg-over border border-edge rounded-small px-3 py-2 min-w-[180px]">
                <div className="text-small font-medium text-text mb-1">
                  {tooltip.entry.nodeLabel}
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-4 text-small">
                    <span className="text-text-3">
                      Status
                    </span>
                    <span
                      className={cn(
                        'font-medium capitalize',
                        tooltip.entry.status === 'success' &&
                          'text-ok',
                        tooltip.entry.status === 'error' && 'text-danger',
                        tooltip.entry.status === 'running' &&
                          'text-text-2',
                        tooltip.entry.status === 'skipped' &&
                          'text-text-2',
                        tooltip.entry.status === 'queued' &&
                          'text-warn',
                      )}
                    >
                      {tooltip.entry.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 text-small">
                    <span className="text-text-3">
                      Duration
                    </span>
                    <span className="text-text-2 tabular-nums font-mono">
                      {formatDurationCompact(tooltip.entry.duration)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 text-small">
                    <span className="text-text-3">
                      Type
                    </span>
                    <span className="text-text-2 font-mono">
                      {tooltip.entry.nodeType}
                    </span>
                  </div>
                  {tooltip.entry.error && (
                    <div className="mt-1 pt-1 border-t border-line">
                      <span className="text-small text-danger line-clamp-2">
                        {tooltip.entry.error}
                      </span>
                    </div>
                  )}
                  {tooltip.entry.output && !tooltip.entry.error && (
                    <div className="mt-1 pt-1 border-t border-line">
                      <span className="text-small text-text-3 line-clamp-2 font-mono">
                        {tooltip.entry.output}
                      </span>
                    </div>
                  )}
                </div>
                <div className="mt-1.5 text-small text-text-3">
                  Click to select node
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

export default ExecutionTimelinePanel
