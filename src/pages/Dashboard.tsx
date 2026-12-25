import { useState, useCallback, useMemo, useEffect } from 'react'
import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { Plus, Rocket, Search, X, CheckCircle2, AlertCircle, Zap, GitBranch, Play, Loader2 } from 'lucide-react'
import { pageTransition } from '@/design-system/animations'
import { Button } from '@/components/ui'
import { usePageStore } from '@/stores/pageStore'
import { useTileStore } from '@/stores/tileStore'
import { useUIStore } from '@/stores/uiStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { TileGrid } from '@/components/tiles/TileGrid'
import { TileEditor } from '@/components/tiles/TileEditor'
import { EmptyState } from '@/components/common/EmptyState'
import { cn } from '@/lib/utils'
import type { Tile, WorkflowExecution } from '@/types'
import type { Workflow } from '@/types/workflow.types'

const EMPTY_TILES: Tile[] = []

export default function Dashboard() {
  const navigate = useNavigate()
  const activePageId = usePageStore((s) => s.activePageId)
  const pages = usePageStore((s) => s.pages)
  const activePage = pages.find((p) => p.id === activePageId)
  const tilesMap = useTileStore((s) => s.tiles)
  const tiles = useMemo(
    () => (activePageId ? tilesMap[activePageId] ?? EMPTY_TILES : EMPTY_TILES),
    [tilesMap, activePageId]
  )

  // -- Search state -----------------------------------------------------------
  const [searchQuery, setSearchQuery] = useState('')

  const filteredTiles = useMemo(() => {
    if (!searchQuery.trim()) return tiles
    const q = searchQuery.trim().toLowerCase()
    return tiles.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    )
  }, [tiles, searchQuery])

  // -- Tile editor state -----------------------------------------------------
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingTile, setEditingTile] = useState<Tile | null>(null)

  const handleAddTile = useCallback(() => {
    setEditingTile(null)
    setEditorOpen(true)
  }, [])

  const handleEditTile = useCallback((tile: Tile) => {
    setEditingTile(tile)
    setEditorOpen(true)
  }, [])

  // -- Keyboard shortcuts -----------------------------------------------------
  const selectedTileIds = useUIStore((s) => s.selectedTileIds)
  const clearSelection = useUIStore((s) => s.clearSelection)
  const selectTile = useUIStore((s) => s.selectTile)
  const deleteTile = useTileStore((s) => s.deleteTile)
  const duplicateTile = useTileStore((s) => s.duplicateTile)

  // -- Quick stats + recent activity -----------------------------------------
  const [statsLoading, setStatsLoading] = useState(true)
  const [workflowCount, setWorkflowCount] = useState<number | null>(null)
  const [executionsToday, setExecutionsToday] = useState<number | null>(null)
  const [successRate, setSuccessRate] = useState<number | null>(null)
  const [recentRuns, setRecentRuns] = useState<WorkflowExecution[]>([])
  // run-button spinning state: maps workflowId -> boolean
  const [runningIds, setRunningIds] = useState<Record<string, boolean>>({})
  // recently edited workflows
  const [recentWorkflows, setRecentWorkflows] = useState<Workflow[]>([])
  // tile grid columns setting — sourced from settingsStore so changes in
  // Settings update the Dashboard reactively (no restart required).
  const tileGridColumns = useSettingsStore((s) => s.settings.tileGridColumns)

  useEffect(() => {
    async function loadStats() {
      try {
        const [workflows, summary, recent] = await Promise.all([
          window.api?.workflows?.getAll?.().catch(() => null),
          window.api?.analytics?.getSummary?.().catch(() => null),
          window.api?.workflowExecutions?.getAll?.(5).catch(() => null),
        ])

        if (workflows != null) {
          const wfList = workflows as Workflow[]
          setWorkflowCount(wfList.length)
          // Sort by updatedAt descending, take top 6
          const sorted = [...wfList].sort((a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          )
          setRecentWorkflows(sorted.slice(0, 6))
        }

        if (summary != null) {
          const s = summary as Record<string, unknown>
          const total = Number(s.totalExecutions ?? 0)
          const rate = Number(s.successRate ?? 0)

          // Executions today: use timeline for today's count if available
          try {
            const timeline = await window.api?.analytics?.getTimeline?.(1)
            if (timeline && timeline.length > 0) {
              const todayEntry = timeline[timeline.length - 1] as Record<string, unknown>
              setExecutionsToday(Number(todayEntry.total ?? 0))
            } else {
              setExecutionsToday(total)
            }
          } catch {
            setExecutionsToday(total)
          }

          setSuccessRate(rate)
        }

        if (recent != null) {
          setRecentRuns((recent as WorkflowExecution[]).slice(0, 5))
        }
      } catch {
        // silently ignore — stats are non-critical
      } finally {
        setStatsLoading(false)
      }
    }

    loadStats()
  }, [])

  function relativeTime(dateStr?: string): string {
    if (!dateStr) return ''
    const diff = Date.now() - new Date(dateStr).getTime()
    const seconds = Math.floor(diff / 1000)
    if (seconds < 60) return 'Just now'
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) return `${minutes} min ago`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours}h ago`
    const days = Math.floor(hours / 24)
    return `${days}d ago`
  }

  const handleQuickRun = useCallback(async (workflowId: string) => {
    if (runningIds[workflowId]) return
    setRunningIds((prev) => ({ ...prev, [workflowId]: true }))
    try {
      await window.api?.workflows?.execute?.(workflowId)
    } catch {
      // silently ignore execution errors from the dashboard
    } finally {
      setRunningIds((prev) => ({ ...prev, [workflowId]: false }))
    }
  }, [runningIds])

  // -- Keyboard shortcuts -----------------------------------------------------
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Skip if user is typing in an input/textarea
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return

      // Escape -- deselect all
      if (e.key === 'Escape') {
        clearSelection()
        return
      }

      // Delete -- delete selected tiles
      if (e.key === 'Delete' && selectedTileIds.length > 0 && activePageId) {
        if (selectedTileIds.length > 1) {
          const ok = window.confirm(`Delete ${selectedTileIds.length} selected tiles?`)
          if (!ok) return
        }
        const idsToDelete = [...selectedTileIds]
        clearSelection()
        for (const id of idsToDelete) {
          deleteTile(id, activePageId)
        }
        return
      }

      // Ctrl+A -- select all tiles on current page
      if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
        e.preventDefault()
        for (const tile of tiles) {
          selectTile(tile.id)
        }
        return
      }

      // Ctrl+D -- duplicate selected tiles
      if ((e.ctrlKey || e.metaKey) && e.key === 'd') {
        e.preventDefault()
        if (selectedTileIds.length > 0 && activePageId) {
          for (const id of selectedTileIds) {
            duplicateTile(id, activePageId)
          }
        }
        return
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedTileIds, activePageId, tiles, clearSelection, selectTile, deleteTile, duplicateTile])

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex min-h-full flex-col"
    >
      {/* Page header */}
      <div className="flex items-center justify-between px-7 pb-4 pt-[22px] shrink-0">
        <div>
          <h1 className="text-hero">
            {activePage?.name ?? 'Dashboard'}
          </h1>
          <p className="text-note text-text-3 mt-0.5">
            {tiles.length === 0 ? 'Get started by adding your first tile' : `${tiles.length} tile${tiles.length !== 1 ? 's' : ''}`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Search input */}
          {tiles.length > 0 && (
            <div
              className={cn(
                'relative flex items-center',
                'rounded-control',
                'bg-frost',
                'border border-edge',
                'focus-within:border-accent',
                'transition-colors duration-120',
              )}
            >
              <Search className="absolute left-2.5 h-3.5 w-3.5 text-text-3 pointer-events-none" />
              <input
                type="text"
                placeholder="Search tiles..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={cn(
                  'w-48 bg-transparent py-1.5 pl-8 pr-8',
                  'text-note text-text',
                  'placeholder:text-text-3',
                  'outline-none',
                )}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 p-0.5 rounded-check text-text-3 hover:text-text-2 transition-colors"
                  aria-label="Clear search"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
          <Button variant="primary" size="sm" onClick={handleAddTile}>
            <Plus className="w-4 h-4" />
            Add a tile
          </Button>
        </div>
      </div>

      {/* Quick stats bar */}
      <div className="px-7 pb-3 shrink-0">
        <div role="status" aria-live="polite" aria-label="Workflow statistics" className="flex items-center gap-3 flex-wrap">
          {/* Total workflows */}
          <div
            aria-label={`Total workflows: ${statsLoading ? 'loading' : (workflowCount ?? 0)}`}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-control min-w-[120px]',
              'bg-frost border border-edge',
            )}
          >
            <GitBranch className="w-3.5 h-3.5 text-text-2 shrink-0" />
            <div>
              <p className="text-small text-text-3 leading-none mb-0.5">Workflows</p>
              <p className="text-note font-semibold text-text leading-none">
                {statsLoading ? '-' : (workflowCount ?? 0)}
              </p>
            </div>
          </div>

          {/* Executions today */}
          <div
            aria-label={`Today's runs: ${statsLoading ? 'loading' : (executionsToday ?? 0)}`}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-control min-w-[130px]',
              'bg-frost border border-edge',
            )}
          >
            <Zap className="w-3.5 h-3.5 text-text-2 shrink-0" />
            <div>
              <p className="text-small text-text-3 leading-none mb-0.5">Today's runs</p>
              <p className="text-note font-semibold text-text leading-none">
                {statsLoading ? '-' : (executionsToday ?? 0)}
              </p>
            </div>
          </div>

          {/* Success rate */}
          <div
            aria-label={`Success rate: ${statsLoading ? 'loading' : `${Math.round(successRate ?? 0)}%`}`}
            className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-control min-w-[120px]',
              'bg-frost border border-edge',
            )}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-text-2 shrink-0" />
            <div>
              <p className="text-small text-text-3 leading-none mb-0.5">Success rate</p>
              <p className="text-note font-semibold text-text leading-none">
                {statsLoading ? '-' : `${Math.round(successRate ?? 0)}%`}
              </p>
            </div>
          </div>
        </div>

        {/* Recent activity */}
        {!statsLoading && recentRuns.length > 0 && (
          <div className="mt-2.5" aria-label="Recent workflow executions">
            <p className="text-small font-semibold text-text-3 mb-1.5">
              Recent activity
            </p>
            <div className="flex flex-col gap-1">
              {recentRuns.map((run) => (
                <div
                  key={run.id}
                  className="flex max-w-3xl items-center gap-2 text-small text-text-2"
                >
                  {run.status === 'success' ? (
                    <CheckCircle2 className="w-3 h-3 text-ok shrink-0" />
                  ) : (
                    <AlertCircle className="w-3 h-3 text-danger shrink-0" />
                  )}
                  <span className="truncate max-w-[200px] text-text">
                    {run.workflowName}
                  </span>
                  <span className={cn(
                    'shrink-0 text-small',
                    run.status === 'success' ? 'text-ok' : 'text-danger',
                  )}>
                    {run.status === 'success' ? 'Done' : run.status === 'error' ? 'Problem' : 'Stopped'}
                  </span>
                  <span className="shrink-0 text-text-3">
                    {relativeTime(run.startedAt)}
                  </span>
                  <button
                    onClick={() => handleQuickRun(run.workflowId)}
                    disabled={runningIds[run.workflowId]}
                    aria-label={`Run ${run.workflowName}`}
                    className={cn(
                      'ml-auto shrink-0 flex items-center justify-center',
                      'size-6 rounded-small',
                      'text-text-3 hover:text-accent',
                      'hover:bg-hover',
                      'transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
                    )}
                  >
                    {runningIds[run.workflowId]
                      ? <Loader2 className="w-3 h-3 animate-spin" />
                      : <Play className="w-3 h-3" />
                    }
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Workflows quick-access */}
        {!statsLoading && (
          <div className="mt-2.5">
            <p className="text-small font-semibold text-text-3 mb-1.5">
              Workflows
            </p>
            {recentWorkflows.length === 0 ? (
              <p className="text-small text-text-3">
                No workflows yet.{' '}
                <button
                  onClick={() => navigate('/workflow/new')}
                  className="text-accent hover:underline"
                >
                  Make the first one
                </button>
              </p>
            ) : (
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
                {recentWorkflows.map((wf) => (
                  <div
                    key={wf.id}
                    className={cn(
                      'flex-none w-[168px] flex flex-col justify-between gap-1.5 px-2.5 py-2',
                      'rounded-control',
                      'bg-frost border border-edge',
                      'hover:border-control transition-colors',
                    )}
                  >
                    <div
                      className="flex items-center gap-1.5 cursor-pointer"
                      role="button"
                      tabIndex={0}
                      onClick={() => navigate(`/workflow/${wf.id}`)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/workflow/${wf.id}`) } }}
                      aria-label={`Open workflow ${wf.name}`}
                      title={wf.name}
                    >
                      <GitBranch className="w-3 h-3 text-text-2 shrink-0" />
                      <span className="text-small font-medium text-text truncate leading-none">
                        {wf.name}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-small text-text-3">
                        {wf.nodes.length} step{wf.nodes.length !== 1 ? 's' : ''}
                      </span>
                      <button
                        onClick={() => handleQuickRun(wf.id)}
                        disabled={runningIds[wf.id]}
                        aria-label={`Run ${wf.name}`}
                        className={cn(
                          'flex items-center gap-1 px-1.5 py-0.5 rounded-small',
                          'text-small font-medium',
                          'text-text-3 hover:text-accent',
                          'hover:bg-hover',
                          'transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
                        )}
                      >
                        {runningIds[wf.id]
                          ? <Loader2 className="w-3 h-3 animate-spin" />
                          : <Play className="w-3 h-3" />
                        }
                        <span>{runningIds[wf.id] ? 'Running' : 'Run'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tile grid or empty state */}
      <div className="flex-1 px-7 pb-6 pt-1">
        {tiles.length === 0 ? (
          <div className="flex items-center justify-center h-full min-h-[400px]">
            <EmptyState
              icon={Rocket}
              title="No tiles yet"
              description="Tiles launch apps, scripts, URLs, macros, and workflows. Pin the things you do every day."
              hint="Tiles are scoped to this page"
              cta={{ label: 'Create your first tile', onClick: handleAddTile, icon: Plus }}
              shortcut={['Ctrl', 'N']}
            />
          </div>
        ) : searchQuery.trim() && filteredTiles.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full min-h-[300px] text-center">
            <Search className="w-10 h-10 text-text-3 mb-4" />
            <h2 className="text-title font-semibold text-text mb-2">
              No tiles match your search
            </h2>
            <p className="text-note text-text-3 max-w-md">
              Try a different search term or clear the filter.
            </p>
          </div>
        ) : activePageId ? (
          <TileGrid
            pageId={activePageId}
            onAddTile={handleAddTile}
            onEditTile={handleEditTile}
            searchQuery={searchQuery}
            columns={tileGridColumns}
          />
        ) : null}
      </div>

      {/* Only mount editor when open to avoid Radix ref loops */}
      {editorOpen && (
        <TileEditor
          open={editorOpen}
          onOpenChange={setEditorOpen}
          tile={editingTile}
        />
      )}
    </motion.div>
  )
}
