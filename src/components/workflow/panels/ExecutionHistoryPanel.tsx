// ---------------------------------------------------------------------------
// FrostDeck  -  ExecutionHistoryPanel  (past execution history from DB)
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ChevronUp,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Clock,
  History,
  Trash2,
  Play,
  ChevronRight,
  Ban,
  Search,
  Filter,
  BarChart3,
  GitCompareArrows,
  Calendar,
  Keyboard,
  MousePointer2,
  ChevronLeft,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { transitions } from '@/design-system/animations'
import { useWorkflowStore } from '@/stores/workflowStore'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface NodeResult {
  nodeId: string
  label: string
  status: string
  duration: number
  output?: string
  error?: string
  variables?: Record<string, unknown>
}

interface ExecutionRecord {
  id: string
  workflowId: string
  workflowName: string
  status: 'success' | 'error' | 'cancelled'
  startedAt: string
  duration: number | null
  error: string | null
  nodeResults: string | null
  triggerType?: string
  createdAt?: string
}

type StatusFilter = 'all' | 'success' | 'error' | 'cancelled'

type ViewMode = 'list' | 'detail' | 'compare' | 'stats'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatTimestamp(dateStr: string): string {
  const d = new Date(dateStr)
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function formatDuration(ms: number | null): string {
  if (ms == null) return '--'
  if (ms < 1000) return `${ms}ms`
  const seconds = Math.floor(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const remainSec = seconds % 60
  return `${minutes}m ${remainSec}s`
}

function relativeTime(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const seconds = Math.floor(diff / 1000)
  if (seconds < 60) return 'Just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return formatTimestamp(dateStr)
}

function parseNodeResults(raw: string | null): NodeResult[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (Array.isArray(parsed)) return parsed as NodeResult[]
  } catch {
    // ignore parse errors
  }
  return []
}

function getTriggerIcon(type?: string): React.ElementType {
  if (type === 'hotkey') return Keyboard
  if (type === 'schedule') return Clock
  return MousePointer2
}

function getTriggerLabel(type?: string): string {
  if (type === 'hotkey') return 'Hotkey'
  if (type === 'schedule') return 'Schedule'
  return 'Manual'
}

// ---------------------------------------------------------------------------
// Status Badge
// ---------------------------------------------------------------------------

interface StatusBadgeProps {
  status: 'success' | 'error' | 'cancelled'
}

function StatusBadge({ status }: StatusBadgeProps) {
  const configs = {
    success: { icon: CheckCircle2, color: 'text-ok', bg: '', label: 'Done' },
    error: { icon: XCircle, color: 'text-danger', bg: '', label: 'Problem' },
    cancelled: { icon: Ban, color: 'text-text-2', bg: 'bg-press', label: 'Cancelled' },
  }
  const cfg = configs[status]
  const Icon = cfg.icon

  return (
    <span className={cn('inline-flex items-center gap-1 px-1.5 py-0.5 rounded-check text-small font-medium', cfg.bg, cfg.color)}>
      <Icon className="w-3 h-3" />
      {cfg.label}
    </span>
  )
}

// ---------------------------------------------------------------------------
// Execution Row (list item)
// ---------------------------------------------------------------------------

interface ExecutionRowProps {
  execution: ExecutionRecord
  isExpanded: boolean
  isSelected: boolean
  onToggle: () => void
  onSelect: () => void
  onRerun: () => void
}

function ExecutionRow({ execution, isExpanded, isSelected, onToggle, onSelect, onRerun }: ExecutionRowProps) {
  const nodeResults = useMemo(() => parseNodeResults(execution.nodeResults), [execution.nodeResults])
  const TriggerIcon = getTriggerIcon(execution.triggerType)

  return (
    <div className={cn(
      'border-b border-line last:border-b-0',
      isSelected && '',
    )}>
      {/* Summary row */}
      <button
        onClick={onToggle}
        className={cn(
          'flex items-center gap-2 w-full px-4 py-2 text-left',
          'hover:bg-hover transition-colors duration-100',
          'text-small',
        )}
      >
        {/* Selection checkbox */}
        <span
          role="button"
          className={cn(
            'w-3.5 h-3.5 shrink-0 rounded-check border transition-colors',
            isSelected
              ? 'border-edge'
              : 'border-edge hover:border-control',
          )}
          onClick={(e) => {
            e.stopPropagation()
            onSelect()
          }}
        >
          {isSelected && (
            <CheckCircle2 className="w-full h-full text-text-2" />
          )}
        </span>

        {/* Expand icon */}
        <ChevronRight
          className={cn(
            'w-3 h-3 shrink-0 text-text-3 transition-transform duration-150',
            isExpanded && 'rotate-90',
          )}
        />

        {/* Status badge */}
        <StatusBadge status={execution.status} />

        {/* Timestamp */}
        <span className="text-text-2 w-[80px] shrink-0 text-small">
          {relativeTime(execution.startedAt)}
        </span>

        {/* Duration */}
        <span className="text-text-3 w-[60px] shrink-0 tabular-nums text-small">
          {formatDuration(execution.duration)}
        </span>

        {/* Node count */}
        <span className="text-text-3 w-[50px] shrink-0 text-small">
          {nodeResults.length} node{nodeResults.length !== 1 ? 's' : ''}
        </span>

        {/* Trigger type */}
        <span className="flex items-center gap-1 text-text-3 text-small">
          <TriggerIcon className="w-3 h-3" />
          {getTriggerLabel(execution.triggerType)}
        </span>

        <div className="flex-1" />

        {/* Re-run button */}
        <span
          role="button"
          className="text-text-3 hover:text-ok transition-colors p-0.5"
          onClick={(e) => {
            e.stopPropagation()
            onRerun()
          }}
        >
          <Play className="w-3 h-3" />
        </span>
      </button>

      {/* Expanded details */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={transitions.fast}
            className="overflow-hidden"
          >
            <ExecutionDetailView execution={execution} nodeResults={nodeResults} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Execution Detail View
// ---------------------------------------------------------------------------

interface ExecutionDetailViewProps {
  execution: ExecutionRecord
  nodeResults: NodeResult[]
}

function ExecutionDetailView({ execution, nodeResults }: ExecutionDetailViewProps) {
  const totalDuration = nodeResults.reduce((sum, nr) => sum + nr.duration, 0)

  return (
    <div className="px-4 py-2 ml-6 space-y-2">
      {/* Execution timestamp + duration */}
      <div className="flex items-center gap-3 text-small text-text-3">
        <span>Started: {formatTimestamp(execution.startedAt)}</span>
        <span>Duration: {formatDuration(execution.duration)}</span>
      </div>

      {/* Error message with stack trace */}
      {execution.error && (
        <div className="text-small text-danger rounded-check px-2 py-1.5 font-mono border border-danger">
          <div className="font-medium text-danger mb-0.5">Error</div>
          <pre className="whitespace-pre-wrap break-all text-small text-danger max-h-[80px] overflow-y-auto">
            {execution.error}
          </pre>
        </div>
      )}

      {/* Node timeline */}
      {nodeResults.length > 0 && totalDuration > 0 && (
        <div className="space-y-1">
          <div className="text-small text-text-3 font-semibold">
            Timeline
          </div>
          <div className="flex h-[5px] rounded-full overflow-hidden bg-rest">
            {nodeResults.map((nr, idx) => {
              const pct = (nr.duration / totalDuration) * 100
              return (
                <div
                  key={`${nr.nodeId}-${idx}`}
                  className="h-full"
                  style={{
                    width: `${Math.max(pct, 0.5)}%`,
                    backgroundColor:
                      nr.status === 'error'
                        ? 'color-mix(in srgb, var(--fr-danger) 70%, transparent)'
                        : 'color-mix(in srgb, var(--fr-ok) 70%, transparent)',
                  }}
                  title={`${nr.label}: ${nr.duration}ms`}
                />
              )
            })}
          </div>
        </div>
      )}

      {/* Node results */}
      {nodeResults.length > 0 && (
        <div className="space-y-0.5">
          <div className="text-small text-text-3 font-semibold mb-1">
            Node results
          </div>
          {nodeResults.map((nr, idx) => {
            const nrIsSuccess = nr.status === 'success'
            const NrIcon = nrIsSuccess ? CheckCircle2 : XCircle
            const nrColor = nrIsSuccess ? 'text-ok' : 'text-danger'

            return (
              <div
                key={`${nr.nodeId}-${idx}`}
                className="flex items-center gap-2 text-small py-0.5"
              >
                <NrIcon className={cn('w-3 h-3 shrink-0', nrColor)} />
                <span className="text-text font-medium w-[120px] truncate shrink-0">
                  {nr.label}
                </span>
                <span className="text-text-3 tabular-nums w-[60px] shrink-0">
                  {nr.duration > 0 ? `${nr.duration}ms` : '--'}
                </span>
                {nr.error && (
                  <span className="text-danger truncate text-small font-mono flex-1">
                    {nr.error}
                  </span>
                )}
                {!nr.error && nr.output && (
                  <span className="text-text-3 truncate text-small font-mono flex-1">
                    {nr.output}
                  </span>
                )}
                {nr.variables && Object.keys(nr.variables).length > 0 && (
                  <span className="text-text-2 text-small">
                    {Object.keys(nr.variables).length} var{Object.keys(nr.variables).length !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Variable values */}
      {nodeResults.some((nr) => nr.variables && Object.keys(nr.variables).length > 0) && (
        <div className="space-y-0.5">
          <div className="text-small text-text-3 font-semibold mb-1">
            Final variable values
          </div>
          <div className="bg-frost rounded-check px-2 py-1 border border-edge">
            {nodeResults
              .filter((nr) => nr.variables && Object.keys(nr.variables).length > 0)
              .flatMap((nr) => Object.entries(nr.variables ?? {}))
              .map(([key, value], idx) => (
                <div key={`${key}-${idx}`} className="flex items-center gap-2 text-small py-0.5">
                  <span className="text-text-2 font-mono">{key}</span>
                  <span className="text-text-3">=</span>
                  <span className="text-text-3 font-mono truncate">
                    {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Compare View
// ---------------------------------------------------------------------------

interface CompareViewProps {
  execA: ExecutionRecord
  execB: ExecutionRecord
  onBack: () => void
}

function CompareView({ execA, execB, onBack }: CompareViewProps) {
  const nodesA = useMemo(() => parseNodeResults(execA.nodeResults), [execA.nodeResults])
  const nodesB = useMemo(() => parseNodeResults(execB.nodeResults), [execB.nodeResults])

  // Build a merged list of node labels
  const allLabels = useMemo(() => {
    const labels = new Set<string>()
    nodesA.forEach((n) => labels.add(n.label))
    nodesB.forEach((n) => labels.add(n.label))
    return Array.from(labels)
  }, [nodesA, nodesB])

  return (
    <div className="h-full overflow-y-auto">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-1.5 border-b border-line">
        <button
          onClick={onBack}
          className="text-text-3 hover:text-text transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <GitCompareArrows className="w-3.5 h-3.5 text-text-2" />
        <span className="text-small font-semibold text-text-2">
          Comparing executions
        </span>
      </div>

      {/* Two-column header */}
      <div className="grid grid-cols-3 px-4 py-1 text-small text-text-3 border-b border-line">
        <span className="font-semibold">Node</span>
        <div className="text-center">
          <StatusBadge status={execA.status} />
          <span className="ml-1">{relativeTime(execA.startedAt)}</span>
        </div>
        <div className="text-center">
          <StatusBadge status={execB.status} />
          <span className="ml-1">{relativeTime(execB.startedAt)}</span>
        </div>
      </div>

      {/* Overall stats */}
      <div className="grid grid-cols-3 px-4 py-1.5 text-small border-b border-line bg-hover">
        <span className="text-text-3 font-medium">Total duration</span>
        <span className="text-center text-text-2 tabular-nums">{formatDuration(execA.duration)}</span>
        <span className="text-center text-text-2 tabular-nums">{formatDuration(execB.duration)}</span>
      </div>

      {/* Node-by-node comparison */}
      {allLabels.map((label) => {
        const nodeA = nodesA.find((n) => n.label === label)
        const nodeB = nodesB.find((n) => n.label === label)
        const durationDiff = (nodeA?.duration ?? 0) - (nodeB?.duration ?? 0)

        return (
          <div
            key={label}
            className="grid grid-cols-3 px-4 py-1 text-small border-b border-line hover:bg-hover"
          >
            <span className="text-text font-medium truncate">{label}</span>
            <div className="flex items-center justify-center gap-1">
              {nodeA ? (
                <>
                  <span className={nodeA.status === 'success' ? 'text-ok' : 'text-danger'}>
                    {nodeA.status === 'success' ? '✓' : '✗'}
                  </span>
                  <span className="text-text-3 tabular-nums">{nodeA.duration}ms</span>
                </>
              ) : (
                <span className="text-text-3">--</span>
              )}
            </div>
            <div className="flex items-center justify-center gap-1">
              {nodeB ? (
                <>
                  <span className={nodeB.status === 'success' ? 'text-ok' : 'text-danger'}>
                    {nodeB.status === 'success' ? '✓' : '✗'}
                  </span>
                  <span className="text-text-3 tabular-nums">{nodeB.duration}ms</span>
                </>
              ) : (
                <span className="text-text-3">--</span>
              )}
              {nodeA && nodeB && Math.abs(durationDiff) > 10 && (
                <span className={cn(
                  'text-small tabular-nums',
                  durationDiff > 0 ? 'text-ok' : 'text-danger',
                )}>
                  {durationDiff > 0 ? `−${durationDiff}ms` : `+${Math.abs(durationDiff)}ms`}
                </span>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Statistics View
// ---------------------------------------------------------------------------

interface StatsViewProps {
  executions: ExecutionRecord[]
  onBack: () => void
}

function StatsView({ executions, onBack }: StatsViewProps) {
  const stats = useMemo(() => {
    if (executions.length === 0) return null

    const total = executions.length
    const successes = executions.filter((e) => e.status === 'success').length
    const errors = executions.filter((e) => e.status === 'error').length
    const cancelled = executions.filter((e) => e.status === 'cancelled').length
    const successRate = total > 0 ? ((successes / total) * 100).toFixed(1) : '0'

    const durations = executions
      .map((e) => e.duration)
      .filter((d): d is number => d != null && d > 0)
    const avgDuration = durations.length > 0
      ? Math.round(durations.reduce((s, d) => s + d, 0) / durations.length)
      : 0
    const minDuration = durations.length > 0 ? Math.min(...durations) : 0
    const maxDuration = durations.length > 0 ? Math.max(...durations) : 0

    // Most common errors
    const errorMessages: Record<string, number> = {}
    for (const exec of executions) {
      if (exec.error) {
        const key = exec.error.slice(0, 100)
        errorMessages[key] = (errorMessages[key] ?? 0) + 1
      }
    }
    const topErrors = Object.entries(errorMessages)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)

    return {
      total,
      successes,
      errors,
      cancelled,
      successRate,
      avgDuration,
      minDuration,
      maxDuration,
      topErrors,
    }
  }, [executions])

  if (!stats) return null

  return (
    <div className="h-full overflow-y-auto">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-1.5 border-b border-line">
        <button
          onClick={onBack}
          className="text-text-3 hover:text-text transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <BarChart3 className="w-3.5 h-3.5 text-text-2" />
        <span className="text-small font-semibold text-text-2">
          Execution statistics
        </span>
      </div>

      <div className="p-4 space-y-3">
        {/* Summary cards */}
        <div className="grid grid-cols-4 gap-2">
          <div className="rounded-check bg-frost border border-edge p-2 text-center">
            <div className="text-large font-semibold text-text tabular-nums">{stats.total}</div>
            <div className="text-small text-text-3">Total runs</div>
          </div>
          <div className="rounded-check border border-edge p-2 text-center">
            <div className="text-large font-semibold text-ok tabular-nums">{stats.successRate}%</div>
            <div className="text-small text-ok">Success rate</div>
          </div>
          <div className="rounded-check bg-frost border border-edge p-2 text-center">
            <div className="text-body font-semibold text-text-2 tabular-nums">{formatDuration(stats.avgDuration)}</div>
            <div className="text-small text-text-3">Avg duration</div>
          </div>
          <div className="rounded-check bg-frost border border-edge p-2 text-center">
            <div className="text-body font-semibold text-danger tabular-nums">{stats.errors}</div>
            <div className="text-small text-danger">Errors</div>
          </div>
        </div>

        {/* Duration range */}
        <div className="space-y-1">
          <div className="text-small text-text-3 font-semibold">
            Duration range
          </div>
          <div className="flex items-center gap-2 text-small">
            <span className="text-text-3">Min:</span>
            <span className="text-text-2 tabular-nums">{formatDuration(stats.minDuration)}</span>
            <span className="text-text-3 mx-1">|</span>
            <span className="text-text-3">Max:</span>
            <span className="text-text-2 tabular-nums">{formatDuration(stats.maxDuration)}</span>
          </div>

          {/* Visual bar */}
          {stats.maxDuration > 0 && (
            <div className="relative h-[4px] rounded-full bg-hover mt-1">
              <div
                className="absolute h-full rounded-full"
                style={{
                  left: `${(stats.minDuration / stats.maxDuration) * 100}%`,
                  width: `${((stats.avgDuration - stats.minDuration) / stats.maxDuration) * 100}%`,
                }}
              />
              <div
                className="absolute h-full w-[2px] rounded-check bg-accent"
                style={{ left: `${(stats.avgDuration / stats.maxDuration) * 100}%` }}
                title={`Average: ${formatDuration(stats.avgDuration)}`}
              />
            </div>
          )}
        </div>

        {/* Status breakdown */}
        <div className="space-y-1">
          <div className="text-small text-text-3 font-semibold">
            Status breakdown
          </div>
          <div className="flex h-[6px] rounded-full overflow-hidden bg-rest">
            {stats.successes > 0 && (
              <div
                className="h-full bg-ok"
                style={{ width: `${(stats.successes / stats.total) * 100}%` }}
                title={`${stats.successes} successes`}
              />
            )}
            {stats.errors > 0 && (
              <div
                className="h-full bg-danger"
                style={{ width: `${(stats.errors / stats.total) * 100}%` }}
                title={`${stats.errors} errors`}
              />
            )}
            {stats.cancelled > 0 && (
              <div
                className="h-full bg-text-3/50"
                style={{ width: `${(stats.cancelled / stats.total) * 100}%` }}
                title={`${stats.cancelled} cancelled`}
              />
            )}
          </div>
          <div className="flex items-center gap-3 text-small">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-ok" />
              <span className="text-text-3">{stats.successes} success</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-danger" />
              <span className="text-text-3">{stats.errors} error</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-text-3/50" />
              <span className="text-text-3">{stats.cancelled} cancelled</span>
            </span>
          </div>
        </div>

        {/* Most common errors */}
        {stats.topErrors.length > 0 && (
          <div className="space-y-1">
            <div className="text-small text-text-3 font-semibold">
              Most common errors
            </div>
            {stats.topErrors.map(([msg, count], idx) => (
              <div key={idx} className="flex items-start gap-2 text-small">
                <span className="text-danger tabular-nums shrink-0">{count}x</span>
                <span className="text-danger font-mono truncate">{msg}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ExecutionHistoryPanel
// ---------------------------------------------------------------------------

interface ExecutionHistoryPanelProps {
  isOpen: boolean
  onToggle: () => void
}

const PAGE_SIZE = 20

export function ExecutionHistoryPanel({ isOpen, onToggle }: ExecutionHistoryPanelProps) {
  const workflow = useWorkflowStore((s) => s.workflow)
  const run = useWorkflowStore((s) => s.run)

  const [executions, setExecutions] = useState<ExecutionRecord[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [viewMode, setViewMode] = useState<ViewMode>('list')

  // Filters
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [deleteOlderDays, setDeleteOlderDays] = useState<number | null>(null)

  // Pagination
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  // Load executions from DB
  const loadExecutions = useCallback(async () => {
    if (!workflow?.id) return
    try {
      const results = (await window.api?.workflowExecutions?.getByWorkflow(
        workflow.id,
      )) as ExecutionRecord[] | undefined
      setExecutions(results ?? [])
    } catch (err) {
      console.error('Failed to load executions:', err)
    }
  }, [workflow?.id])

  useEffect(() => {
    loadExecutions()
  }, [loadExecutions])

  // Listen for execution completions to refresh the list
  useEffect(() => {
    const unsub = window.api?.workflows?.onExecutionComplete?.(() => {
      // Small delay to let the DB write complete
      setTimeout(loadExecutions, 500)
    })
    return () => { unsub?.() }
  }, [loadExecutions])

  // Filtered executions
  const filteredExecutions = useMemo(() => {
    let result = executions
    // Status filter
    if (statusFilter !== 'all') {
      result = result.filter((e) => e.status === statusFilter)
    }
    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      result = result.filter((e) => {
        const nodeResults = parseNodeResults(e.nodeResults)
        return (
          (e.error ?? '').toLowerCase().includes(q) ||
          nodeResults.some((nr) => nr.label.toLowerCase().includes(q)) ||
          formatTimestamp(e.startedAt).toLowerCase().includes(q)
        )
      })
    }
    return result
  }, [executions, statusFilter, searchQuery])

  // Paginated results
  const visibleExecutions = useMemo(
    () => filteredExecutions.slice(0, visibleCount),
    [filteredExecutions, visibleCount],
  )

  const handleClearHistory = useCallback(async () => {
    if (!workflow?.id) return
    try {
      await window.api?.workflowExecutions?.clear(workflow.id)
      setExecutions([])
    } catch (err) {
      console.error('Failed to clear executions:', err)
    }
  }, [workflow?.id])

  const handleDeleteOlder = useCallback(async () => {
    if (!workflow?.id || deleteOlderDays == null) return
    const cutoff = Date.now() - deleteOlderDays * 24 * 60 * 60 * 1000
    try {
      // Filter locally and re-save (if no API for selective delete)
      const remaining = executions.filter(
        (e) => new Date(e.startedAt).getTime() > cutoff,
      )
      await window.api?.workflowExecutions?.clear(workflow.id)
      setExecutions(remaining)
      setDeleteOlderDays(null)
    } catch (err) {
      console.error('Failed to delete old executions:', err)
    }
  }, [workflow?.id, deleteOlderDays, executions])

  const handleRerun = useCallback(() => {
    run()
  }, [run])

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const handleCompare = useCallback(() => {
    if (selectedIds.size === 2) {
      setViewMode('compare')
    }
  }, [selectedIds])

  // Get two selected records for comparison
  const selectedArray = useMemo(
    () => Array.from(selectedIds),
    [selectedIds],
  )
  const compareExecA = executions.find((e) => e.id === selectedArray[0])
  const compareExecB = executions.find((e) => e.id === selectedArray[1])

  // Status filter counts
  const statusCounts = useMemo(() => {
    const counts = { all: executions.length, success: 0, error: 0, cancelled: 0 }
    for (const e of executions) {
      if (e.status in counts) counts[e.status as keyof typeof counts]++
    }
    return counts
  }, [executions])

  return (
    <div className="shrink-0 border-t border-line">
      {/* Toggle bar */}
      <button
        onClick={onToggle}
        className={cn(
          'flex items-center gap-2 w-full px-4 py-1.5',
          'bg-frost',
          'hover:bg-hover transition-colors duration-100',
          'text-left',
        )}
      >
        <History className="w-3.5 h-3.5 text-text-3" />
        <span className="text-small font-semibold text-text-2 flex-1">
          Execution history
        </span>
        {executions.length > 0 && (
          <span className="text-small text-text-3 mr-2">
            {executions.length} run{executions.length !== 1 ? 's' : ''}
          </span>
        )}
        {executions.length > 0 && (
          <span
            role="button"
            className="text-small text-text-3 hover:text-text-2 mr-2 flex items-center gap-1 transition-colors"
            onClick={(e) => {
              e.stopPropagation()
              handleClearHistory()
            }}
          >
            <Trash2 className="w-3 h-3" />
            Clear
          </span>
        )}
        {isOpen ? (
          <ChevronDown className="w-3.5 h-3.5 text-text-3" />
        ) : (
          <ChevronUp className="w-3.5 h-3.5 text-text-3" />
        )}
      </button>

      {/* Collapsible content */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: 280 }}
            exit={{ height: 0 }}
            transition={transitions.fast}
            className="overflow-hidden bg-clear"
          >
            {/* Sub-views */}
            {viewMode === 'compare' && compareExecA && compareExecB ? (
              <CompareView
                execA={compareExecA}
                execB={compareExecB}
                onBack={() => setViewMode('list')}
              />
            ) : viewMode === 'stats' ? (
              <StatsView
                executions={executions}
                onBack={() => setViewMode('list')}
              />
            ) : (
              <>
                {/* Toolbar */}
                <div className="flex items-center gap-1 px-4 py-1 border-b border-line">
                  {/* Status filters */}
                  <Filter className="w-3 h-3 text-text-3 mr-1 shrink-0" />
                  {(['all', 'success', 'error', 'cancelled'] as StatusFilter[]).map((sf) => (
                    <button
                      key={sf}
                      onClick={() => setStatusFilter(sf)}
                      className={cn(
                        'px-2 py-0.5 rounded-check text-small capitalize transition-colors duration-100',
                        statusFilter === sf
                          ? 'bg-hover text-text'
                          : 'text-text-3 hover:text-text-2',
                      )}
                    >
                      {sf}
                      {statusCounts[sf] > 0 && (
                        <span className="ml-1 text-small opacity-60">{statusCounts[sf]}</span>
                      )}
                    </button>
                  ))}

                  <div className="flex-1" />

                  {/* Search */}
                  <div className="relative flex items-center">
                    <Search className="w-3 h-3 absolute left-1.5 text-text-3 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      className={cn(
                        'w-[120px] h-[22px] pl-5 pr-2 rounded-check text-small',
                        'bg-frost border border-edge',
                        'text-text-2 placeholder:text-text-3',
                        'focus:border-edge',
                        'transition-colors duration-100',
                      )}
                    />
                  </div>

                  {/* Compare button */}
                  <button
                    onClick={handleCompare}
                    disabled={selectedIds.size !== 2}
                    className={cn(
                      'flex items-center gap-1 px-1.5 py-0.5 rounded-check text-small transition-colors duration-100',
                      selectedIds.size === 2
                        ? 'text-text-2 hover:bg-hover'
                        : 'text-text-3 cursor-not-allowed',
                    )}
                    title={selectedIds.size === 2 ? 'Compare selected' : 'Select 2 executions to compare'}
                  >
                    <GitCompareArrows className="w-3 h-3" />
                  </button>

                  {/* Statistics button */}
                  <button
                    onClick={() => setViewMode('stats')}
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded-check text-small text-text-3 hover:text-text-2 hover:bg-hover transition-colors duration-100"
                    title="View statistics"
                  >
                    <BarChart3 className="w-3 h-3" />
                  </button>

                  {/* Delete old executions */}
                  <div className="relative group">
                    <button
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded-check text-small text-text-3 hover:text-danger hover:bg-hover transition-colors duration-100"
                      title="Delete old executions"
                    >
                      <Calendar className="w-3 h-3" />
                    </button>
                    <div className="absolute right-0 top-full mt-1 hidden group-hover:block z-10">
                      <div className="bg-over border border-edge rounded-check p-1 min-w-[130px]">
                        <div className="px-2 py-0.5 text-small text-text-3 font-semibold">
                          Delete older than
                        </div>
                        {[1, 7, 14, 30].map((days) => (
                          <button
                            key={days}
                            onClick={(e) => {
                              e.stopPropagation()
                              setDeleteOlderDays(days)
                              handleDeleteOlder()
                            }}
                            className="w-full px-2 py-1 text-left text-small text-text-2 hover:bg-hover hover:text-danger rounded-check transition-colors"
                          >
                            {days} day{days !== 1 ? 's' : ''}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* List */}
                <div className="overflow-y-auto" style={{ height: 280 - 28 - 28 }}>
                  {filteredExecutions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                      <History className="w-6 h-6 text-text-3 mb-2" />
                      <p className="text-small text-text-3">
                        {executions.length === 0
                          ? 'No execution history yet'
                          : 'No matching executions'}
                      </p>
                      <p className="text-small text-text-3 mt-0.5">
                        {executions.length === 0
                          ? 'Run the workflow to see past executions here'
                          : 'Try adjusting filters or search query'}
                      </p>
                    </div>
                  ) : (
                    <>
                      {visibleExecutions.map((exec) => (
                        <ExecutionRow
                          key={exec.id}
                          execution={exec}
                          isExpanded={expandedId === exec.id}
                          isSelected={selectedIds.has(exec.id)}
                          onToggle={() =>
                            setExpandedId((prev) => (prev === exec.id ? null : exec.id))
                          }
                          onSelect={() => handleToggleSelect(exec.id)}
                          onRerun={handleRerun}
                        />
                      ))}
                      {/* Load more */}
                      {visibleCount < filteredExecutions.length && (
                        <button
                          onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                          className="w-full py-2 text-small text-text-2 hover:text-text-2 hover:bg-hover transition-colors text-center"
                        >
                          Load more ({filteredExecutions.length - visibleCount} remaining)
                        </button>
                      )}
                    </>
                  )}
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default ExecutionHistoryPanel
