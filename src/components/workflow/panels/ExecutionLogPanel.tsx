// ---------------------------------------------------------------------------
// FrostDeck  -  ExecutionLogPanel  (bottom collapsible panel)
// ---------------------------------------------------------------------------

import { useCallback, useRef, useEffect, useState, useMemo } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ChevronUp,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Loader2,
  MinusCircle,
  Clock,
  ScrollText,
  Trash2,
  Search,
  Download,
  AlertTriangle,
  Info,
  Filter,
  ArrowDownToLine,
  ChevronRight,
  Copy,
  Timer,
  Zap,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { transitions } from '@/design-system/animations'
import { useWorkflowStore } from '@/stores/workflowStore'
import type { ExecutionLogEntry } from '@/types/workflow.types'
import type { WorkflowNodeStatus } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// Filter types
// ---------------------------------------------------------------------------

type LogFilter = 'all' | 'error' | 'warning' | 'info'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatTimestamp(ts: number): string {
  const d = new Date(ts)
  const h = String(d.getHours()).padStart(2, '0')
  const m = String(d.getMinutes()).padStart(2, '0')
  const s = String(d.getSeconds()).padStart(2, '0')
  return `${h}:${m}:${s}`
}

function formatRelativeTime(ts: number, startTs: number): string {
  const diff = ts - startTs
  if (diff < 0) return '+0.0s'
  if (diff < 1000) return `+${diff}ms`
  const seconds = diff / 1000
  if (seconds < 60) return `+${seconds.toFixed(1)}s`
  const minutes = Math.floor(seconds / 60)
  const remainSec = (seconds % 60).toFixed(0)
  return `+${minutes}m${remainSec}s`
}

function formatDurationCompact(ms: number): string {
  if (ms <= 0) return '--'
  if (ms < 1000) return `${ms}ms`
  const seconds = ms / 1000
  if (seconds < 60) return `${seconds.toFixed(1)}s`
  const minutes = Math.floor(seconds / 60)
  const remainSec = (seconds % 60).toFixed(0)
  return `${minutes}m ${remainSec}s`
}

function getFilterCategory(entry: ExecutionLogEntry): LogFilter {
  if (entry.status === 'error') return 'error'
  if (entry.status === 'skipped' || entry.status === 'paused') return 'warning'
  return 'info'
}

function tryPrettyPrintJSON(value: string): { isJson: boolean; formatted: string } {
  try {
    const parsed = JSON.parse(value)
    return { isJson: true, formatted: JSON.stringify(parsed, null, 2) }
  } catch {
    return { isJson: false, formatted: value }
  }
}

// ---------------------------------------------------------------------------
// Status icons
// ---------------------------------------------------------------------------

const statusConfig: Record<
  WorkflowNodeStatus,
  { icon: React.ElementType; color: string; label: string }
> = {
  idle: { icon: Clock, color: 'text-text-3', label: 'Idle' },
  queued: { icon: Clock, color: 'text-warn', label: 'Waiting' },
  running: { icon: Loader2, color: 'text-text-2', label: 'Running' },
  success: { icon: CheckCircle2, color: 'text-ok', label: 'Done' },
  error: { icon: XCircle, color: 'text-danger', label: 'Problem' },
  skipped: { icon: MinusCircle, color: 'text-text-3', label: 'Skipped' },
  paused: { icon: Clock, color: 'text-warn', label: 'Paused' },
}

// ---------------------------------------------------------------------------
// Duration Stats Bar
// ---------------------------------------------------------------------------

interface DurationStatsProps {
  entries: ExecutionLogEntry[]
}

function DurationStats({ entries }: DurationStatsProps) {
  const stats = useMemo(() => {
    const completed = entries.filter((e) => e.duration > 0)
    if (completed.length === 0) return null

    const totalDuration = completed.reduce((sum, e) => sum + e.duration, 0)
    const avgDuration = totalDuration / completed.length
    const slowest = completed.reduce((max, e) => (e.duration > max.duration ? e : max), completed[0])

    return { totalDuration, avgDuration, slowest }
  }, [entries])

  if (!stats) return null

  return (
    <div className="flex items-center gap-4 px-4 py-1 border-b border-line text-small">
      <div className="flex items-center gap-1 text-text-3">
        <Timer className="w-3 h-3" />
        <span>Total:</span>
        <span className="text-text-2 font-medium tabular-nums">
          {formatDurationCompact(stats.totalDuration)}
        </span>
      </div>
      <div className="flex items-center gap-1 text-text-3">
        <span>Avg:</span>
        <span className="text-text-2 font-medium tabular-nums">
          {formatDurationCompact(Math.round(stats.avgDuration))}
        </span>
      </div>
      <div className="flex items-center gap-1 text-text-3">
        <Zap className="w-3 h-3 text-warn" />
        <span>Slowest:</span>
        <span className="text-warn font-medium truncate max-w-[100px]">
          {stats.slowest.nodeLabel}
        </span>
        <span className="text-text-2 tabular-nums">
          ({formatDurationCompact(stats.slowest.duration)})
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Execution Timeline Bar
// ---------------------------------------------------------------------------

interface ExecutionTimelineProps {
  entries: ExecutionLogEntry[]
}

function ExecutionTimeline({ entries }: ExecutionTimelineProps) {
  const segments = useMemo(() => {
    const completed = entries.filter((e) => e.duration > 0)
    if (completed.length === 0) return []

    const totalDuration = completed.reduce((sum, e) => sum + e.duration, 0)
    if (totalDuration === 0) return []

    return completed.map((entry) => ({
      nodeId: entry.nodeId,
      label: entry.nodeLabel,
      duration: entry.duration,
      pct: (entry.duration / totalDuration) * 100,
      status: entry.status,
    }))
  }, [entries])

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  if (segments.length === 0) return null

  return (
    <div className="px-4 py-1.5 border-b border-line">
      <div className="relative flex h-[6px] rounded-full overflow-hidden bg-rest">
        {segments.map((seg, i) => (
          <div
            key={`${seg.nodeId}-${i}`}
            className="relative h-full transition-opacity duration-100"
            style={{
              width: `${Math.max(seg.pct, 0.5)}%`,
              backgroundColor:
                seg.status === 'error'
                  ? 'color-mix(in srgb, var(--fr-danger) 80%, transparent)'
                  : seg.status === 'running'
                    ? 'color-mix(in srgb, var(--fr-text-2) 80%, transparent)'
                    : 'color-mix(in srgb, var(--fr-ok) 80%, transparent)',
              opacity: hoveredIdx !== null && hoveredIdx !== i ? 0.4 : 1,
            }}
            onMouseEnter={() => setHoveredIdx(i)}
            onMouseLeave={() => setHoveredIdx(null)}
          />
        ))}
      </div>

      {/* Tooltip */}
      {hoveredIdx !== null && segments[hoveredIdx] && (
        <div className="mt-1 text-small text-text-2">
          <span className="text-text font-medium">
            {segments[hoveredIdx].label}
          </span>
          {' '}
          <span className="tabular-nums">
            {formatDurationCompact(segments[hoveredIdx].duration)}
          </span>
          <span className="text-text-3">
            {' '}({segments[hoveredIdx].pct.toFixed(1)}%)
          </span>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Node Output Viewer (expanded detail)
// ---------------------------------------------------------------------------

interface NodeOutputViewerProps {
  entry: ExecutionLogEntry
}

function NodeOutputViewer({ entry }: NodeOutputViewerProps) {
  const [showFullOutput, setShowFullOutput] = useState(false)
  const MAX_PREVIEW_LENGTH = 200

  const outputData = entry.output ?? entry.error ?? null
  if (!outputData) return null

  const { isJson, formatted } = tryPrettyPrintJSON(outputData)
  const isLong = formatted.length > MAX_PREVIEW_LENGTH
  const displayText = showFullOutput ? formatted : formatted.slice(0, MAX_PREVIEW_LENGTH)

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={transitions.fast}
      className="overflow-hidden"
    >
      <div className="mx-4 mb-1.5 rounded-check bg-frost border border-edge">
        {/* Output header */}
        <div className="flex items-center justify-between px-2 py-1 border-b border-line">
          <span className="text-small text-text-3 font-semibold">
            {entry.error ? 'Error' : 'Output'}
            {isJson && (
              <span className="ml-1 text-text-2">JSON</span>
            )}
          </span>
          <button
            className="text-small text-text-3 hover:text-text-2 transition-colors flex items-center gap-0.5"
            onClick={(e) => {
              e.stopPropagation()
              navigator.clipboard.writeText(formatted)
            }}
          >
            <Copy className="w-2.5 h-2.5" />
            Copy
          </button>
        </div>
        {/* Output body */}
        <pre
          className={cn(
            'px-2 py-1.5 text-small font-mono leading-relaxed whitespace-pre-wrap break-all max-h-[120px] overflow-y-auto',
            entry.error ? 'text-danger' : 'text-text-2',
          )}
        >
          {displayText}
          {isLong && !showFullOutput && '...'}
        </pre>
        {isLong && (
          <button
            className="w-full px-2 py-0.5 text-small text-text-2 hover:text-text-2 transition-colors text-center border-t border-line"
            onClick={(e) => {
              e.stopPropagation()
              setShowFullOutput(!showFullOutput)
            }}
          >
            {showFullOutput ? 'Show less' : `Show more (${formatted.length} chars)`}
          </button>
        )}
      </div>
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
// Log Row
// ---------------------------------------------------------------------------

interface LogRowProps {
  entry: ExecutionLogEntry
  startTimestamp: number
  isExpanded: boolean
  onClick: (nodeId: string) => void
  onToggleExpand: () => void
}

function LogRow({ entry, startTimestamp, isExpanded, onClick, onToggleExpand }: LogRowProps) {
  const config = statusConfig[entry.status]
  const StatusIcon = config.icon

  return (
    <>
      <button
        onClick={() => {
          onClick(entry.nodeId)
          onToggleExpand()
        }}
        className={cn(
          'flex items-center gap-3 w-full px-4 py-1.5 text-left',
          'hover:bg-hover transition-colors duration-100',
          'text-small',
          isExpanded && 'bg-hover',
        )}
      >
        {/* Expand chevron */}
        {(entry.output || entry.error) ? (
          <ChevronRight
            className={cn(
              'w-2.5 h-2.5 shrink-0 text-text-3 transition-transform duration-100',
              isExpanded && 'rotate-90',
            )}
          />
        ) : (
          <span className="w-2.5 shrink-0" />
        )}

        {/* Status icon */}
        <StatusIcon
          className={cn(
            'w-3.5 h-3.5 shrink-0',
            config.color,
            entry.status === 'running' && 'animate-spin'
          )}
        />

        {/* Timestamps: relative + absolute */}
        <span className="text-text-3 w-[60px] shrink-0 tabular-nums font-mono text-small">
          {entry.timestamp ? formatRelativeTime(entry.timestamp, startTimestamp) : '--'}
        </span>
        <span className="text-text-3 w-[60px] shrink-0 tabular-nums font-mono text-small">
          {entry.timestamp ? formatTimestamp(entry.timestamp) : '--:--:--'}
        </span>

        {/* Node name */}
        <span className="text-text font-medium w-[140px] truncate shrink-0">
          {entry.nodeLabel}
        </span>

        {/* Status label */}
        <span className={cn('w-[70px] shrink-0', config.color)}>
          {config.label}
        </span>

        {/* Duration */}
        <span className="text-text-3 w-[80px] shrink-0 tabular-nums">
          {entry.duration > 0 ? formatDurationCompact(entry.duration) : '--'}
        </span>

        {/* Output / Error preview */}
        <span className="text-text-3 truncate flex-1 font-mono text-small">
          {entry.error ?? entry.output ?? ''}
        </span>
      </button>

      {/* Expanded output viewer */}
      <AnimatePresence initial={false}>
        {isExpanded && (entry.output || entry.error) && (
          <NodeOutputViewer entry={entry} />
        )}
      </AnimatePresence>
    </>
  )
}

// ---------------------------------------------------------------------------
// Filter Button
// ---------------------------------------------------------------------------

interface FilterBtnProps {
  label: string
  icon: React.ElementType
  count: number
  active: boolean
  onClick: () => void
  color?: string
}

function FilterBtn({ label, icon: Icon, count, active, onClick, color }: FilterBtnProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center gap-1 px-2 py-0.5 rounded-check text-small transition-colors duration-100',
        active
          ? 'bg-hover text-text'
          : 'text-text-3 hover:text-text-2 hover:bg-hover',
      )}
    >
      <Icon className={cn('w-3 h-3', color && active ? color : '')} />
      <span>{label}</span>
      {count > 0 && (
        <span className={cn(
          'ml-0.5 px-1 py-px rounded-full text-small tabular-nums',
          active ? 'bg-press' : 'bg-hover',
        )}>
          {count}
        </span>
      )}
    </button>
  )
}

// ---------------------------------------------------------------------------
// ExecutionLogPanel
// ---------------------------------------------------------------------------

export function ExecutionLogPanel() {
  const isLogPanelOpen = useWorkflowStore((s) => s.isLogPanelOpen)
  const toggleLogPanel = useWorkflowStore((s) => s.toggleLogPanel)
  const executionLog = useWorkflowStore((s) => s.executionLog)
  const executionState = useWorkflowStore((s) => s.executionState)
  const selectNode = useWorkflowStore((s) => s.selectNode)
  const clearExecutionLog = useWorkflowStore((s) => s.clearExecutionLog)

  const logScrollRef = useRef<HTMLDivElement>(null)

  // Auto-scroll toggle
  const [autoScroll, setAutoScroll] = useState(true)

  // Clear on run option
  const [clearOnRun, setClearOnRun] = useState(false)

  // Filter state
  const [activeFilter, setActiveFilter] = useState<LogFilter>('all')

  // Search state
  const [searchQuery, setSearchQuery] = useState('')

  // Expanded entry index
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null)

  // Previous execution state (to detect run start)
  const prevExecState = useRef(executionState)

  // Filter counts
  const filterCounts = useMemo(() => {
    const counts = { all: executionLog.length, error: 0, warning: 0, info: 0 }
    for (const entry of executionLog) {
      const cat = getFilterCategory(entry)
      counts[cat]++
    }
    return counts
  }, [executionLog])

  // Filtered + searched entries
  const filteredEntries = useMemo(() => {
    let result = executionLog
    // Apply filter
    if (activeFilter !== 'all') {
      result = result.filter((e) => getFilterCategory(e) === activeFilter)
    }
    // Apply search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      result = result.filter(
        (e) =>
          e.nodeLabel.toLowerCase().includes(q) ||
          (e.output ?? '').toLowerCase().includes(q) ||
          (e.error ?? '').toLowerCase().includes(q) ||
          e.nodeType.toLowerCase().includes(q),
      )
    }
    return result
  }, [executionLog, activeFilter, searchQuery])

  // Start timestamp (first entry)
  const startTimestamp = useMemo(() => {
    return executionLog.length > 0 ? executionLog[0].timestamp : Date.now()
  }, [executionLog])

  // Virtualizer for log entries (declared after filteredEntries so count is available)
  const logVirtualizer = useVirtualizer({
    count: filteredEntries.length,
    getScrollElement: () => logScrollRef.current,
    estimateSize: () => 36,
    overscan: 5,
  })

  // Auto-scroll to bottom when new log entries arrive
  useEffect(() => {
    if (autoScroll && filteredEntries.length > 0) {
      logVirtualizer.scrollToIndex(filteredEntries.length - 1, { behavior: 'smooth' })
    }
  }, [filteredEntries.length, autoScroll, logVirtualizer])

  // Auto-open the log panel when execution starts
  useEffect(() => {
    if (executionState === 'running' && !isLogPanelOpen) {
      toggleLogPanel()
    }
  }, [executionState, isLogPanelOpen, toggleLogPanel])

  // Clear on run: detect transition to running
  useEffect(() => {
    if (clearOnRun && executionState === 'running' && prevExecState.current !== 'running') {
      clearExecutionLog()
    }
    prevExecState.current = executionState
  }, [executionState, clearOnRun, clearExecutionLog])

  const handleRowClick = useCallback(
    (nodeId: string) => {
      selectNode(nodeId)
    },
    [selectNode]
  )

  // Export log as JSON to clipboard
  const handleExportJSON = useCallback(() => {
    const data = filteredEntries.map((e) => ({
      nodeId: e.nodeId,
      nodeLabel: e.nodeLabel,
      nodeType: e.nodeType,
      status: e.status,
      duration: e.duration,
      timestamp: e.timestamp,
      startedAt: e.startedAt,
      output: e.output ?? null,
      error: e.error ?? null,
    }))
    navigator.clipboard.writeText(JSON.stringify(data, null, 2))
  }, [filteredEntries])

  // Export log as CSV to clipboard
  const handleExportCSV = useCallback(() => {
    const header = 'nodeId,nodeLabel,nodeType,status,duration,timestamp,output,error'
    const rows = filteredEntries.map((e) =>
      [
        e.nodeId,
        `"${e.nodeLabel.replace(/"/g, '""')}"`,
        e.nodeType,
        e.status,
        e.duration,
        e.timestamp,
        `"${(e.output ?? '').replace(/"/g, '""')}"`,
        `"${(e.error ?? '').replace(/"/g, '""')}"`,
      ].join(','),
    )
    navigator.clipboard.writeText([header, ...rows].join('\n'))
  }, [filteredEntries])

  return (
    <div className="shrink-0 border-t border-line">
      {/* Toggle bar */}
      <button
        onClick={toggleLogPanel}
        className={cn(
          'flex items-center gap-2 w-full px-4 py-1.5',
          'bg-frost',
          'hover:bg-hover transition-colors duration-100',
          'text-left'
        )}
      >
        <ScrollText className="w-3.5 h-3.5 text-text-3" />
        <span className="text-small font-semibold text-text-2 flex-1">
          Execution log
        </span>
        {/* Entry count badge */}
        {executionLog.length > 0 && (
          <span className="text-small text-text-3 mr-2 tabular-nums">
            {executionLog.length} {executionLog.length === 1 ? 'entry' : 'entries'}
          </span>
        )}
        {executionLog.length > 0 && (
          <span
            role="button"
            className="text-small text-text-3 hover:text-text-2 mr-2 flex items-center gap-1 transition-colors"
            onClick={(e) => {
              e.stopPropagation()
              clearExecutionLog()
            }}
          >
            <Trash2 className="w-3 h-3" />
            Clear
          </span>
        )}
        {isLogPanelOpen ? (
          <ChevronDown className="w-3.5 h-3.5 text-text-3" />
        ) : (
          <ChevronUp className="w-3.5 h-3.5 text-text-3" />
        )}
      </button>

      {/* Collapsible content */}
      <AnimatePresence initial={false}>
        {isLogPanelOpen && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: 280 }}
            exit={{ height: 0 }}
            transition={transitions.fast}
            className="overflow-hidden bg-clear"
          >
            {/* Toolbar: filters + search + export + toggles */}
            <div className="flex items-center gap-1 px-4 py-1 border-b border-line">
              {/* Filter buttons */}
              <Filter className="w-3 h-3 text-text-3 mr-1 shrink-0" />
              <FilterBtn
                label="All"
                icon={ScrollText}
                count={filterCounts.all}
                active={activeFilter === 'all'}
                onClick={() => setActiveFilter('all')}
              />
              <FilterBtn
                label="Errors"
                icon={XCircle}
                count={filterCounts.error}
                active={activeFilter === 'error'}
                onClick={() => setActiveFilter('error')}
                color="text-danger"
              />
              <FilterBtn
                label="Warnings"
                icon={AlertTriangle}
                count={filterCounts.warning}
                active={activeFilter === 'warning'}
                onClick={() => setActiveFilter('warning')}
                color="text-warn"
              />
              <FilterBtn
                label="Info"
                icon={Info}
                count={filterCounts.info}
                active={activeFilter === 'info'}
                onClick={() => setActiveFilter('info')}
                color="text-text-2"
              />

              {/* Spacer */}
              <div className="flex-1" />

              {/* Search */}
              <div className="relative flex items-center">
                <Search className="w-3 h-3 absolute left-1.5 text-text-3 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search logs..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  className={cn(
                    'w-[140px] h-[22px] pl-5 pr-2 rounded-check text-small',
                    'bg-frost border border-edge',
                    'text-text-2 placeholder:text-text-3',
                    'focus:border-edge',
                    'transition-colors duration-100',
                  )}
                />
              </div>

              {/* Auto-scroll toggle */}
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setAutoScroll(!autoScroll)
                }}
                className={cn(
                  'flex items-center gap-1 px-1.5 py-0.5 rounded-check text-small transition-colors duration-100',
                  autoScroll
                    ? 'text-text-2'
                    : 'text-text-3 hover:text-text-2',
                )}
                title={autoScroll ? 'Auto-scroll on' : 'Auto-scroll off'}
              >
                <ArrowDownToLine className="w-3 h-3" />
              </button>

              {/* Clear on run toggle */}
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setClearOnRun(!clearOnRun)
                }}
                className={cn(
                  'flex items-center gap-1 px-1.5 py-0.5 rounded-check text-small transition-colors duration-100',
                  clearOnRun
                    ? 'text-warn'
                    : 'text-text-3 hover:text-text-2',
                )}
                title={clearOnRun ? 'Clear on run: on' : 'Clear on run: off'}
              >
                <Trash2 className="w-2.5 h-2.5" />
              </button>

              {/* Export dropdown */}
              <div className="relative group">
                <button
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded-check text-small text-text-3 hover:text-text-2 hover:bg-hover transition-colors duration-100"
                  title="Export logs"
                >
                  <Download className="w-3 h-3" />
                </button>
                <div className="absolute right-0 top-full mt-1 hidden group-hover:block z-10">
                  <div className="bg-over border border-edge rounded-check p-1 min-w-[100px]">
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleExportJSON()
                      }}
                      className="w-full px-2 py-1 text-left text-small text-text-2 hover:bg-hover rounded-check transition-colors"
                    >
                      Copy as JSON
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleExportCSV()
                      }}
                      className="w-full px-2 py-1 text-left text-small text-text-2 hover:bg-hover rounded-check transition-colors"
                    >
                      Copy as CSV
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Duration stats */}
            <DurationStats entries={executionLog} />

            {/* Execution timeline bar */}
            <ExecutionTimeline entries={executionLog} />

            {/* Column headers */}
            <div className="flex items-center gap-3 px-4 py-1 border-b border-line text-small text-text-3 font-semibold">
              <span className="w-2.5 shrink-0" /> {/* expand col */}
              <span className="w-3.5 shrink-0" /> {/* icon col */}
              <span className="w-[60px] shrink-0">Relative</span>
              <span className="w-[60px] shrink-0">Time</span>
              <span className="w-[140px] shrink-0">Node</span>
              <span className="w-[70px] shrink-0">Status</span>
              <span className="w-[80px] shrink-0">Duration</span>
              <span className="flex-1">Output</span>
            </div>

            {/* Log entries */}
            <div
              ref={logScrollRef}
              className="overflow-y-auto"
              style={{ height: 280 - 28 - 28 - 28 - 28 }}
            >
              {filteredEntries.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center">
                  <ScrollText className="w-6 h-6 text-text-3 mb-2" />
                  <p className="text-small text-text-3">
                    {executionLog.length === 0
                      ? 'No execution logs yet'
                      : 'No matching log entries'}
                  </p>
                  <p className="text-small text-text-3 mt-0.5">
                    {executionLog.length === 0
                      ? 'Run the workflow to see execution details here'
                      : 'Try adjusting filters or search query'}
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    height: logVirtualizer.getTotalSize(),
                    position: 'relative',
                  }}
                >
                  {logVirtualizer.getVirtualItems().map((virtualItem) => {
                    const entry = filteredEntries[virtualItem.index]
                    const i = virtualItem.index
                    return (
                      <div
                        key={virtualItem.key}
                        ref={logVirtualizer.measureElement}
                        data-index={i}
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          transform: `translateY(${virtualItem.start}px)`,
                        }}
                      >
                        <LogRow
                          entry={entry}
                          startTimestamp={startTimestamp}
                          isExpanded={expandedIdx === i}
                          onClick={handleRowClick}
                          onToggleExpand={() => setExpandedIdx(expandedIdx === i ? null : i)}
                        />
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
