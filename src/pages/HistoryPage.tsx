// ---------------------------------------------------------------------------
// FrostDeck  -  History Page (Enhanced)
// ---------------------------------------------------------------------------

import { useState, useMemo, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  History,
  Search,
  Trash2,
  CheckCircle2,
  XCircle,
  MinusCircle,
  ChevronDown,
  ChevronRight,
  Clock,
  TrendingUp,
  Activity,
  BarChart3,
  Download,
  Copy,
  Check,
  Calendar,
  Zap,
  Timer,
  AlertTriangle,
  ArrowUpDown,
  RefreshCw,
} from 'lucide-react'
import { useTileStore } from '@/stores/tileStore'
import {
  pageTransition,
  listItemVariants,
} from '@/design-system/animations'
import {
  GlassPanel,
  Button,
  Input,
  Badge,
  Tabs,
  TabsList,
  TabsTrigger,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
  useToast,
} from '@/components/ui'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ExecutionStatus = 'success' | 'error' | 'cancelled'

interface ExecutionEntry {
  id: string
  tileId: string
  tileName: string
  tileType: string
  status: ExecutionStatus
  timestamp: string
  duration: number // ms
  output?: string
  error?: string
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  const mins = Math.floor(ms / 60_000)
  const secs = Math.round((ms % 60_000) / 1000)
  return `${mins}m ${secs}s`
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString()
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  if (diff < 60_000) return 'just now'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  if (diff < 604_800_000) return `${Math.floor(diff / 86_400_000)}d ago`
  return new Date(iso).toLocaleDateString()
}

function getDateKey(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)

  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })
}

// ---------------------------------------------------------------------------
// Status helpers
// ---------------------------------------------------------------------------

const STATUS_CONFIG: Record<
  ExecutionStatus,
  {
    icon: React.ElementType
    label: string
    color: string
    bg: string
    border: string
    badgeVariant: 'success' | 'error' | 'default'
  }
> = {
  success: {
    icon: CheckCircle2,
    label: 'Done',
    color: 'var(--fr-ok)',
    bg: 'transparent',
    border: 'transparent',
    badgeVariant: 'success',
  },
  error: {
    icon: XCircle,
    label: 'Problem',
    color: 'var(--fr-danger)',
    bg: 'transparent',
    border: 'transparent',
    badgeVariant: 'error',
  },
  cancelled: {
    icon: MinusCircle,
    label: 'Stopped',
    color: 'var(--fr-text-2)',
    bg: 'transparent',
    border: 'transparent',
    badgeVariant: 'default',
  },
}

// ---------------------------------------------------------------------------
// Stats Dashboard
// ---------------------------------------------------------------------------

function StatsDashboard({ entries }: { entries: ExecutionEntry[] }) {
  const stats = useMemo(() => {
    const total = entries.length
    const success = entries.filter((e) => e.status === 'success').length
    const errors = entries.filter((e) => e.status === 'error').length
    const cancelled = entries.filter((e) => e.status === 'cancelled').length
    const successRate = total > 0 ? Math.round((success / total) * 100) : 0
    const avgDuration =
      total > 0
        ? Math.round(
            entries.reduce((sum, e) => sum + e.duration, 0) / total
          )
        : 0
    const fastestRun = entries.length > 0
      ? Math.min(...entries.map((e) => e.duration))
      : 0
    const slowestRun = entries.length > 0
      ? Math.max(...entries.map((e) => e.duration))
      : 0

    // Activity by hour (last 24h)
    const now = Date.now()
    const hourBuckets = Array(24).fill(0)
    entries.forEach((e) => {
      const age = now - new Date(e.timestamp).getTime()
      if (age < 86_400_000) {
        const hour = Math.floor(age / 3_600_000)
        if (hour < 24) hourBuckets[23 - hour]++
      }
    })

    // Top tiles
    const tileCounts: Record<string, { count: number; errors: number }> = {}
    entries.forEach((e) => {
      if (!tileCounts[e.tileName])
        tileCounts[e.tileName] = { count: 0, errors: 0 }
      tileCounts[e.tileName].count++
      if (e.status === 'error') tileCounts[e.tileName].errors++
    })
    const topTiles = Object.entries(tileCounts)
      .sort(([, a], [, b]) => b.count - a.count)
      .slice(0, 5)

    return {
      total,
      success,
      errors,
      cancelled,
      successRate,
      avgDuration,
      fastestRun,
      slowestRun,
      hourBuckets,
      topTiles,
    }
  }, [entries])

  const maxBucket = Math.max(...stats.hourBuckets, 1)

  return (
    <div className="flex flex-col gap-4 mb-6">
      {/* Stat cards row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Total */}
        <GlassPanel variant="tile" className="rounded-control p-4">
          <div className="flex items-center gap-3">
            <Activity className="fr-icon self-start text-text-2" />
            <div>
              <p className="text-hero font-semibold text-text leading-none">
                {stats.total.toLocaleString()}
              </p>
              <p className="text-small text-text-3 mt-0.5">
                Total runs
              </p>
            </div>
          </div>
        </GlassPanel>

        {/* Success Rate */}
        <GlassPanel variant="tile" className="rounded-control p-4">
          <div className="flex items-center gap-3">
            <TrendingUp className="fr-icon self-start text-text-2" />
            <div>
              <p className="text-hero font-semibold text-text leading-none">
                {stats.successRate}%
              </p>
              <p className="text-small text-text-3 mt-0.5">
                Success rate
              </p>
            </div>
          </div>
          {/* Mini success bar */}
          <div className="mt-2 h-1.5 rounded-full bg-rest overflow-hidden">
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: `${stats.successRate}%` }}
            />
          </div>
        </GlassPanel>

        {/* Avg Duration */}
        <GlassPanel variant="tile" className="rounded-control p-4">
          <div className="flex items-center gap-3">
            <Timer className="fr-icon self-start text-text-2" />
            <div>
              <p className="text-hero font-semibold text-text leading-none">
                {formatDuration(stats.avgDuration)}
              </p>
              <p className="text-small text-text-3 mt-0.5">
                Avg duration
              </p>
            </div>
          </div>
        </GlassPanel>

        {/* Errors */}
        <GlassPanel variant="tile" className="rounded-control p-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="fr-icon self-start text-danger" />
            <div>
              <p className="text-hero font-semibold text-text leading-none">
                {stats.errors}
              </p>
              <p className="text-small text-text-3 mt-0.5">
                Errors
              </p>
            </div>
          </div>
        </GlassPanel>
      </div>

      {/* Activity sparkline + top tiles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Activity chart */}
        <GlassPanel variant="tile" className="rounded-control p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-small font-semibold text-text-2">
              Activity (24h)
            </span>
            <BarChart3 className="w-3.5 h-3.5 text-text-3" />
          </div>
          <div className="flex items-end gap-0.5 h-12">
            {stats.hourBuckets.map((count, i) => (
              <div
                key={i}
                className="flex-1 rounded-t-check bg-accent hover:bg-accent-hover"
                style={{
                  height: `${Math.max(2, (count / maxBucket) * 100)}%`,
                }}
                title={`${count} run${count !== 1 ? 's' : ''}`}
              />
            ))}
          </div>
          <div className="flex justify-between mt-1.5">
            <span className="text-small text-text-3">
              24h ago
            </span>
            <span className="text-small text-text-3">
              Now
            </span>
          </div>
        </GlassPanel>

        {/* Top tiles */}
        <GlassPanel variant="tile" className="rounded-control p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-small font-semibold text-text-2">
              Most active
            </span>
            <Zap className="w-3.5 h-3.5 text-text-3" />
          </div>
          {stats.topTiles.length > 0 ? (
            <div className="flex flex-col gap-2">
              {stats.topTiles.map(([name, data], i) => {
                const pct = (data.count / stats.total) * 100
                return (
                  <div key={name} className="flex items-center gap-2">
                    <span className="text-small text-text-3 w-4 text-right shrink-0">
                      {i + 1}.
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-small text-text-2 truncate">
                          {name}
                        </span>
                        <span className="text-small text-text-3 shrink-0 ml-2">
                          {data.count}x
                          {data.errors > 0 && (
                            <span className="text-danger ml-1">
                              ({data.errors} err)
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-rest overflow-hidden mt-0.5">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="text-small text-text-3">
              No data yet
            </p>
          )}
        </GlassPanel>
      </div>

      {/* Timing stats */}
      {stats.total > 0 && (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4 px-4 py-2 rounded-small bg-frost border border-edge">
          <div className="flex items-center gap-1.5 text-small text-text-3">
            <Zap className="w-3 h-3" />
            Fastest: {formatDuration(stats.fastestRun)}
          </div>
          <div className="hidden sm:block h-3 w-px bg-line" />
          <div className="flex items-center gap-1.5 text-small text-text-3">
            <Clock className="w-3 h-3" />
            Slowest: {formatDuration(stats.slowestRun)}
          </div>
          <div className="hidden sm:block h-3 w-px bg-line" />
          <div className="flex items-center gap-1.5 text-small text-text-3">
            <Timer className="w-3 h-3" />
            Avg: {formatDuration(stats.avgDuration)}
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// History Row (Enhanced)
// ---------------------------------------------------------------------------

function HistoryRow({
  entry,
  onReRun,
}: {
  entry: ExecutionEntry
  onReRun?: (entry: ExecutionEntry) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied] = useState(false)
  const hasDetails = !!(entry.output || entry.error)
  const config = STATUS_CONFIG[entry.status]
  const StatusIcon = config.icon

  const handleCopy = async () => {
    const text = entry.error ?? entry.output ?? ''
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <GlassPanel
      variant="tile"
      className="rounded-control mb-2 overflow-hidden"
    >
      <button
        onClick={() => hasDetails && setExpanded(!expanded)}
        className={`w-full p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between text-left ${hasDetails ? 'cursor-pointer hover:bg-hover' : 'cursor-default'} transition-colors`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-small shrink-0"
            style={{
              backgroundColor: config.bg,
              border: `1px solid ${config.border}`,
            }}
          >
            <StatusIcon
              className="h-4 w-4"
              style={{ color: config.color }}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-note font-semibold text-text">
                {entry.tileName}
              </span>
              <Badge variant="default">{entry.tileType}</Badge>
              <Badge variant={config.badgeVariant}>{config.label}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
              <span className="text-small text-text-3 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {formatRelativeTime(entry.timestamp)}
              </span>
              <span className="text-small text-text-3 flex items-center gap-1">
                <Timer className="w-3 h-3" />
                {formatDuration(entry.duration)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-1.5 shrink-0 self-end lg:self-auto" onClick={(e) => e.stopPropagation()}>
          {onReRun && (
            <TooltipProvider delayDuration={300}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onReRun(entry)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Re-run</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
          {hasDetails && (
            <div className="text-text-3">
              {expanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </div>
          )}
        </div>
      </button>

      <AnimatePresence>
        {expanded && hasDetails && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-0 border-t border-line">
              <div className="flex items-center justify-between mt-3 mb-2">
                <span className="text-small text-text-3 font-medium">
                  {entry.error ? 'Error output' : 'Output'}
                </span>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={handleCopy}>
                    {copied ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>
              <pre
                className={`text-small font-mono rounded-small px-3 py-2 overflow-x-auto whitespace-pre-wrap max-h-[200px] overflow-y-auto ${
                  entry.error
                    ? 'border border-danger text-danger'
                    : 'bg-scrim text-text-2'
                }`}
              >
                {entry.error ?? entry.output}
              </pre>
              <div className="flex items-center gap-4 mt-2 text-small text-text-3">
                <span>
                  Started: {formatTimestamp(entry.timestamp)}
                </span>
                <span>Duration: {formatDuration(entry.duration)}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// Date Group Header
// ---------------------------------------------------------------------------

function DateGroup({
  label,
  count,
}: {
  label: string
  count: number
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 mt-4 mb-2 first:mt-0">
      <Calendar className="w-3.5 h-3.5 text-text-3" />
      <span className="text-small font-semibold text-text-3">
        {label}
      </span>
      <Badge variant="default" className="text-small">
        {count}
      </Badge>
      <div className="flex-1 h-px bg-line" />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Clear History Dialog
// ---------------------------------------------------------------------------

function ClearDialog({
  open,
  onOpenChange,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Clear history</DialogTitle>
        </DialogHeader>
        <p className="text-note text-text-2 py-2">
          Are you sure you want to clear all execution history? This action
          cannot be undone.
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" size="sm">
              Cancel
            </Button>
          </DialogClose>
          <Button variant="danger-final" size="sm" onClick={onConfirm}>
            Clear all
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Detail Dialog
// ---------------------------------------------------------------------------

function DetailDialog({
  entry,
  open,
  onOpenChange,
}: {
  entry: ExecutionEntry | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  if (!entry) return null
  const config = STATUS_CONFIG[entry.status]
  const StatusIcon = config.icon

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <StatusIcon className="w-4 h-4" style={{ color: config.color }} />
            {entry.tileName}
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3 py-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-small">
            <div>
              <span className="text-text-3">
                Type:
              </span>{' '}
              <span className="text-text-2">
                {entry.tileType}
              </span>
            </div>
            <div>
              <span className="text-text-3">
                Status:
              </span>{' '}
              <Badge variant={config.badgeVariant}>{config.label}</Badge>
            </div>
            <div>
              <span className="text-text-3">
                Started:
              </span>{' '}
              <span className="text-text-2">
                {formatTimestamp(entry.timestamp)}
              </span>
            </div>
            <div>
              <span className="text-text-3">
                Duration:
              </span>{' '}
              <span className="text-text-2">
                {formatDuration(entry.duration)}
              </span>
            </div>
          </div>
          {(entry.output || entry.error) && (
            <pre
              className={`text-small font-mono rounded-small px-3 py-2 overflow-auto max-h-[300px] whitespace-pre-wrap ${
                entry.error
                  ? 'border border-danger text-danger'
                  : 'bg-press border border-edge text-text-2'
              }`}
            >
              {entry.error ?? entry.output}
            </pre>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// History Page (main)
// ---------------------------------------------------------------------------

type TimeRange = 'all' | 'today' | 'week' | 'month'
type SortOrder = 'newest' | 'oldest' | 'longest' | 'shortest'

export default function HistoryPage() {
  const { addToast } = useToast()
  const [history, setHistory] = useState<ExecutionEntry[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [clearDialogOpen, setClearDialogOpen] = useState(false)
  const [showStats, setShowStats] = useState(true)
  const [timeRange, setTimeRange] = useState<TimeRange>('all')
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest')
  const [detailEntry, setDetailEntry] = useState<ExecutionEntry | null>(null)

  const loadHistory = useCallback(async () => {
    try {
      const data = await window.api.history.getAll({ limit: 500 })
      const entries: ExecutionEntry[] = (
        data as unknown as Array<Record<string, unknown>>
      ).map((row) => ({
        id: String(row.id ?? ''),
        tileId: String(row.tile_id ?? row.tileId ?? ''),
        tileName: String(row.tile_name ?? row.tileName ?? 'Unknown'),
        tileType: String(row.tile_type ?? row.tileType ?? 'unknown'),
        status: (row.status as ExecutionStatus) ?? 'error',
        timestamp: String(
          row.started_at ?? row.startedAt ?? new Date().toISOString()
        ),
        duration: Number(row.duration ?? 0),
        output: row.output ? String(row.output) : undefined,
        error: row.error ? String(row.error) : undefined,
      }))
      setHistory(entries)
    } catch (err) {
      console.error('[FrostDeck] Failed to load history:', err)
    }
  }, [])

  useEffect(() => {
    loadHistory()
  }, [])

  // Filter and sort
  const filtered = useMemo(() => {
    let result = [...history]

    // Search
    if (search) {
      const q = search.toLowerCase()
      result = result.filter(
        (e) =>
          e.tileName.toLowerCase().includes(q) ||
          e.tileType.toLowerCase().includes(q) ||
          e.output?.toLowerCase().includes(q) ||
          e.error?.toLowerCase().includes(q)
      )
    }

    // Status filter
    if (statusFilter !== 'all') {
      result = result.filter((e) => e.status === statusFilter)
    }

    // Time range
    if (timeRange !== 'all') {
      const now = Date.now()
      const cutoffs: Record<TimeRange, number> = {
        all: 0,
        today: 86_400_000,
        week: 604_800_000,
        month: 2_592_000_000,
      }
      const cutoff = cutoffs[timeRange]
      result = result.filter(
        (e) => now - new Date(e.timestamp).getTime() < cutoff
      )
    }

    // Sort
    result.sort((a, b) => {
      switch (sortOrder) {
        case 'newest':
          return (
            new Date(b.timestamp).getTime() -
            new Date(a.timestamp).getTime()
          )
        case 'oldest':
          return (
            new Date(a.timestamp).getTime() -
            new Date(b.timestamp).getTime()
          )
        case 'longest':
          return b.duration - a.duration
        case 'shortest':
          return a.duration - b.duration
        default:
          return 0
      }
    })

    return result
  }, [history, search, statusFilter, timeRange, sortOrder])

  // Group by date
  const groupedEntries = useMemo(() => {
    const groups: { label: string; entries: ExecutionEntry[] }[] = []
    let currentLabel = ''
    for (const entry of filtered) {
      const label = getDateKey(entry.timestamp)
      if (label !== currentLabel) {
        groups.push({ label, entries: [entry] })
        currentLabel = label
      } else {
        groups[groups.length - 1].entries.push(entry)
      }
    }
    return groups
  }, [filtered])

  const handleClear = async () => {
    try {
      await window.api.history.clear()
      setHistory([])
    } catch (err) {
      console.error('[FrostDeck] Failed to clear history:', err)
    }
    setClearDialogOpen(false)
  }

  const handleExport = async () => {
    const csv = [
      'Name,Type,Status,Timestamp,Duration(ms),Output,Error',
      ...history.map(
        (e) =>
          `"${e.tileName}","${e.tileType}","${e.status}","${e.timestamp}",${e.duration},"${(e.output ?? '').replace(/"/g, '""')}","${(e.error ?? '').replace(/"/g, '""')}"`
      ),
    ].join('\n')
    try {
      await navigator.clipboard.writeText(csv)
    } catch {}
  }

  const handleReRun = async (entry: ExecutionEntry) => {
    try {
      // The tile may have been changed or deleted since, so run what it is now.
      const tile = Object.values(useTileStore.getState().tiles).flat().find((t) => t.id === entry.tileId)
      if (!tile) {
        addToast({ title: 'This tile is gone', description: `${entry.tileName} was deleted, so it cannot run again.`, variant: 'warning' })
        return
      }
      await window.api.tile.execute({ type: tile.type, config: tile.config })
      setTimeout(loadHistory, 1000)
    } catch (err) {
      console.error('Re-run failed:', err)
    }
  }

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex flex-col h-full"
    >
      {/* Header */}
      <div className="px-7 pb-4 pt-[22px] shrink-0 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-hero">
            History
          </h1>
          <p className="text-note text-text-3 mt-0.5">
            View execution history for tiles and workflows
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={loadHistory}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          {history.length > 0 && (
            <>
              <Button variant="secondary" size="sm" onClick={handleExport}>
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setClearDialogOpen(true)}
              >
                <Trash2 className="h-4 w-4" />
                Clear
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-7 pb-6">
        <div>
          {history.length > 0 ? (
            <>
              {/* Stats toggle */}
              <button
                type="button"
                onClick={() => setShowStats(!showStats)}
                className="flex items-center gap-1.5 mb-3 text-small text-text-3 hover:text-text-2 transition-colors cursor-pointer"
              >
                {showStats ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )}
                <BarChart3 className="w-3 h-3" />
                {showStats ? 'Hide' : 'Show'} Statistics
              </button>

              {/* Stats Dashboard */}
              <AnimatePresence>
                {showStats && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <StatsDashboard entries={history} />
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Search + Filter row */}
              <div className="flex flex-col gap-3 mb-4 lg:flex-row lg:items-center">
                <div className="w-full lg:flex-1 lg:max-w-xs">
                  <Input
                    placeholder="Search by name, type, or output..."
                    prefix={<Search className="h-4 w-4" />}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                {/* Time range */}
                <Select
                  value={timeRange}
                  onValueChange={(v) => setTimeRange(v as TimeRange)}
                >
                  <SelectTrigger className="w-full sm:w-[150px] h-9">
                    <Calendar className="w-3.5 h-3.5 mr-1.5 text-text-3" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All time</SelectItem>
                    <SelectItem value="today">Today</SelectItem>
                    <SelectItem value="week">This week</SelectItem>
                    <SelectItem value="month">This month</SelectItem>
                  </SelectContent>
                </Select>

                {/* Sort */}
                <Select
                  value={sortOrder}
                  onValueChange={(v) => setSortOrder(v as SortOrder)}
                >
                  <SelectTrigger className="w-full sm:w-[165px] h-9">
                    <ArrowUpDown className="w-3.5 h-3.5 mr-1.5 text-text-3" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest first</SelectItem>
                    <SelectItem value="oldest">Oldest first</SelectItem>
                    <SelectItem value="longest">Longest first</SelectItem>
                    <SelectItem value="shortest">Shortest first</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Status filter tabs */}
              <Tabs
                value={statusFilter}
                onValueChange={setStatusFilter}
                className="mb-4"
              >
                <TabsList>
                  <TabsTrigger value="all">
                    All ({history.length})
                  </TabsTrigger>
                  <TabsTrigger value="success">
                    Done (
                    {history.filter((e) => e.status === 'success').length})
                  </TabsTrigger>
                  <TabsTrigger value="error">
                    Problem (
                    {history.filter((e) => e.status === 'error').length})
                  </TabsTrigger>
                  <TabsTrigger value="cancelled">
                    Stopped (
                    {history.filter((e) => e.status === 'cancelled').length})
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              {/* Grouped List */}
              {filtered.length > 0 ? (
                <div>
                  {groupedEntries.map((group) => (
                    <div key={group.label}>
                      <DateGroup
                        label={group.label}
                        count={group.entries.length}
                      />
                      <motion.div
                        initial="initial"
                        animate="animate"
                      >
                        {group.entries.map((entry) => (
                          <motion.div
                            key={entry.id}
                            variants={listItemVariants}
                          >
                            <HistoryRow
                              entry={entry}
                              onReRun={handleReRun}
                            />
                          </motion.div>
                        ))}
                      </motion.div>
                    </div>
                  ))}

                  {/* Result count */}
                  <div className="mt-4 text-center text-small text-text-3">
                    Showing {filtered.length} of {history.length} entries
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center">
                  <p className="text-note text-text-3">
                    No matching entries found.
                  </p>
                </div>
              )}
            </>
          ) : (
            /* Empty state */
            <GlassPanel
              variant="tile"
              className="rounded-panel p-10 flex flex-col items-center justify-center text-center"
            >
              <History className="fr-icon mb-3 text-text-2" />
              <h3 className="text-body font-semibold text-text mb-1">
                No execution history yet
              </h3>
              <p className="text-note text-text-3 max-w-sm">
                When you run tiles and workflows, their execution history will
                appear here with detailed stats, timing data, and output logs.
              </p>
            </GlassPanel>
          )}
        </div>
      </div>

      {/* Dialogs */}
      <ClearDialog
        open={clearDialogOpen}
        onOpenChange={setClearDialogOpen}
        onConfirm={handleClear}
      />
      <DetailDialog
        entry={detailEntry}
        open={!!detailEntry}
        onOpenChange={(open) => {
          if (!open) setDetailEntry(null)
        }}
      />
    </motion.div>
  )
}
