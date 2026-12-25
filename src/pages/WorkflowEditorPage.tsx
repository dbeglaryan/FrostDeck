// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Editor Page  (list + editor states)
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Plus,
  GitBranch,
  Search,
  ChevronRight,
  Clock,
  Calendar,
  Trash2,
  Copy,
  Download,
  Pencil,
  LayoutGrid,
  List,
  Play,
} from 'lucide-react'
import { nanoid } from 'nanoid'
import { pageTransition } from '@/design-system/animations'
import {
  Button,
  Input,
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui'
import { cn } from '@/lib/utils'
import { useWorkflowStore } from '@/stores/workflowStore'
import { WorkflowEditor } from '@/components/workflow/WorkflowEditor'
import {
  WorkflowTemplateDialog,
  type WorkflowTemplate,
} from '@/components/workflow/WorkflowTemplateDialog'
import type { Workflow } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function relativeTime(dateStr?: string): string {
  if (!dateStr) return 'Never'
  const diff = Date.now() - new Date(dateStr).getTime()
  const seconds = Math.floor(diff / 1000)
  if (seconds < 60) return 'Just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(dateStr).toLocaleDateString()
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

// ---------------------------------------------------------------------------
// Status badge
// ---------------------------------------------------------------------------

function StatusBadge({ status }: { status?: string }) {
  if (!status) {
    return (
      <span className="inline-flex items-center gap-1 text-small font-medium text-text-3">
        <span className="w-1.5 h-1.5 rounded-full bg-text-3" />
        No runs
      </span>
    )
  }
  const config = {
    success: { color: 'bg-ok', textColor: 'text-ok', label: 'Done' },
    error: { color: 'bg-danger', textColor: 'text-danger', label: 'Problem' },
    cancelled: { color: 'bg-text-3', textColor: 'text-text-2', label: 'Cancelled' },
  }[status] ?? { color: 'bg-text-3', textColor: 'text-text-2', label: status }

  return (
    <span className={cn('inline-flex items-center gap-1 text-small font-medium', config.textColor)}>
      <span className={cn('w-1.5 h-1.5 rounded-full', config.color)} />
      {config.label}
    </span>
  )
}

// Templates are now in WorkflowTemplateDialog.tsx

// ---------------------------------------------------------------------------
// Workflow Card
// ---------------------------------------------------------------------------

interface WorkflowCardProps {
  workflow: Workflow
  onClick: () => void
  onDelete: (id: string) => void
  onDuplicate: (id: string) => void
  onRename: (id: string) => void
  onExport: (id: string) => void
}

function WorkflowCard({
  workflow,
  onClick,
  onDelete,
  onDuplicate,
  onRename,
  onExport,
}: WorkflowCardProps) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <button
          onClick={onClick}
          className={cn(
            'flex flex-col gap-3 p-4 rounded-panel border text-left transition-all group',
            'border-edge',
            'hover:border-control hover:bg-hover',
            'active:scale-[0.98]',
          )}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 w-full">
            <div className="flex items-center gap-2 min-w-0">
              <GitBranch className="fr-icon text-text-2" />
              <div className="min-w-0">
                <h3 className="text-note font-semibold text-text truncate">
                  {workflow.name}
                </h3>
                <p className="text-small text-text-3 truncate max-w-[200px]">
                  {workflow.description || 'No description'}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-text-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          </div>

          {/* Stats + footer row */}
          <div className="flex flex-col gap-2 text-small text-text-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span>{workflow.nodes.length} node{workflow.nodes.length !== 1 ? 's' : ''}</span>
              <StatusBadge status={workflow.lastRunStatus} />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {relativeTime(workflow.lastRunAt)}
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3" />
                {formatDate(workflow.createdAt)}
              </span>
            </div>
          </div>
        </button>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onClick={() => onRename(workflow.id)}>
          <Pencil className="size-[15px] shrink-0" />
          Rename
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onDuplicate(workflow.id)}>
          <Copy className="size-[15px] shrink-0" />
          Duplicate
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onExport(workflow.id)}>
          <Download className="size-[15px] shrink-0" />
          Export
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onClick={() => onDelete(workflow.id)}
          className="text-danger focus:text-danger"
        >
          <Trash2 className="size-[15px] shrink-0" />
          Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

// ---------------------------------------------------------------------------
// Workflow List Row (compact list view)
// ---------------------------------------------------------------------------

interface WorkflowListRowProps {
  workflow: Workflow
  onClick: () => void
  onDelete: (id: string) => void
  onDuplicate: (id: string) => void
  onRename: (id: string) => void
  onExport: (id: string) => void
}

function WorkflowListRow({
  workflow,
  onClick,
  onDelete,
  onDuplicate,
  onRename,
  onExport,
}: WorkflowListRowProps) {
  const statusConfig = {
    success: { dot: 'bg-ok', text: 'text-ok' },
    error: { dot: 'bg-danger', text: 'text-danger' },
    cancelled: { dot: 'bg-text-3', text: 'text-text-2' },
  }[workflow.lastRunStatus ?? 'cancelled'] ?? { dot: 'bg-text-3', text: 'text-text-3' }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <button
          onClick={onClick}
          className={cn(
            'group flex w-full items-center gap-3 px-4 py-2.5 text-left border-b border-line transition-colors',
            'hover:bg-hover',
          )}
        >
          {/* Status dot */}
          <span className={cn('w-1.5 h-1.5 rounded-full shrink-0 mt-0.5', statusConfig.dot)} />

          {/* Name + description */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-note font-semibold text-text truncate">
                {workflow.name}
              </span>
              {workflow.tags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="text-small px-1.5 py-0.5 rounded-small bg-frost text-text-3 border border-edge hidden sm:inline"
                >
                  {tag}
                </span>
              ))}
            </div>
            {workflow.description && (
              <p className="text-small text-text-3 truncate">
                {workflow.description}
              </p>
            )}
          </div>

          {/* Stats */}
          <div className="flex items-center gap-4 shrink-0 text-small text-text-3">
            <span className="hidden md:flex items-center gap-1">
              <GitBranch className="w-3 h-3" />
              {workflow.nodes.length}
            </span>
            {workflow.runCount > 0 && (
              <span className="hidden lg:flex items-center gap-1">
                <Play className="w-3 h-3" />
                {workflow.runCount}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {relativeTime(workflow.lastRunAt)}
            </span>
            <span className={cn('hidden sm:flex items-center gap-1.5', statusConfig.text)}>
              <StatusBadge status={workflow.lastRunStatus} />
            </span>
          </div>

          {/* Arrow */}
          <ChevronRight className="w-3.5 h-3.5 text-text-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
        </button>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onClick={() => onRename(workflow.id)}>
          <Pencil className="size-[15px] shrink-0" />
          Rename
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onDuplicate(workflow.id)}>
          <Copy className="size-[15px] shrink-0" />
          Duplicate
        </ContextMenuItem>
        <ContextMenuItem onClick={() => onExport(workflow.id)}>
          <Download className="size-[15px] shrink-0" />
          Export
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onClick={() => onDelete(workflow.id)}
          className="text-danger focus:text-danger"
        >
          <Trash2 className="size-[15px] shrink-0" />
          Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

// ---------------------------------------------------------------------------
// Sort options
// ---------------------------------------------------------------------------

type SortOption = 'updated' | 'name' | 'lastRun'

function sortWorkflows(workflows: Workflow[], sort: SortOption): Workflow[] {
  return [...workflows].sort((a, b) => {
    switch (sort) {
      case 'updated':
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      case 'name':
        return a.name.localeCompare(b.name)
      case 'lastRun': {
        const aTime = a.lastRunAt ? new Date(a.lastRunAt).getTime() : 0
        const bTime = b.lastRunAt ? new Date(b.lastRunAt).getTime() : 0
        return bTime - aTime
      }
      default:
        return 0
    }
  })
}

// ---------------------------------------------------------------------------
// Main Page Component
// ---------------------------------------------------------------------------

export default function WorkflowEditorPage() {
  const { id } = useParams<{ id?: string }>()
  const navigate = useNavigate()
  const workflow = useWorkflowStore((s) => s.workflow)
  const loadWorkflow = useWorkflowStore((s) => s.loadWorkflow)
  const unloadWorkflow = useWorkflowStore((s) => s.unloadWorkflow)

  const [workflows, setWorkflows] = useState<Workflow[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('updated')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try { return (localStorage.getItem('ld:workflow-list-view') as 'grid' | 'list') ?? 'grid' } catch { return 'grid' }
  })
  const [isNewDialogOpen, setIsNewDialogOpen] = useState(false)
  const [isRenameDialogOpen, setIsRenameDialogOpen] = useState(false)
  const [renameWorkflowId, setRenameWorkflowId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [loading, setLoading] = useState(true)

  // Load all workflows for the list view
  const refreshWorkflows = useCallback(async () => {
    try {
      const wfs = (await window.api?.workflows?.getAll()) as Workflow[] | undefined
      setWorkflows(wfs ?? [])
    } catch (err) {
      console.error('Failed to load workflows:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshWorkflows()
  }, [refreshWorkflows])

  // If there is an ID in the URL, load that workflow into the editor
  useEffect(() => {
    if (id && (!workflow || workflow.id !== id)) {
      window.api?.workflows?.getById?.(id)
        .then((wf: unknown) => {
          if (wf) loadWorkflow(wf as Workflow)
        })
        .catch((err: unknown) => {
          console.error('Failed to load workflow:', err)
        })
    }
  }, [id, workflow, loadWorkflow])

  // If we are on /workflow (no ID) and there is a workflow loaded, unload it
  useEffect(() => {
    if (!id && workflow) {
      unloadWorkflow()
    }
  }, [id, workflow, unloadWorkflow])

  // Handle creating a new workflow
  const handleCreateWorkflow = useCallback(
    async (name: string, template: WorkflowTemplate) => {
      const now = new Date().toISOString()
      const wfId = nanoid(10)
      const newWorkflow: Workflow = {
        id: wfId,
        name,
        description: '',
        icon: { type: 'lucide', value: 'GitBranch' },
        tags: [],
        nodes: template.nodes.map((n) => ({ ...n, id: nanoid(10) })),
        edges: [],
        variables: [],
        viewport: { x: 0, y: 0, zoom: 1 },
        defaultView: 'canvas',
        errorHandling: 'stop',
        maxRetries: 0,
        createdAt: now,
        updatedAt: now,
        runCount: 0,
      }

      // Rebuild edges with updated node IDs
      if (template.edges.length > 0) {
        const idMap: Record<string, string> = {}
        template.nodes.forEach((origNode, idx) => {
          idMap[origNode.id] = newWorkflow.nodes[idx].id
        })
        newWorkflow.edges = template.edges.map((e) => ({
          ...e,
          id: nanoid(10),
          source: idMap[e.source] ?? e.source,
          target: idMap[e.target] ?? e.target,
        }))
      }

      // Save to DB
      try {
        await window.api?.workflows?.create?.(newWorkflow)
      } catch (err) {
        console.error('Failed to save new workflow:', err)
      }

      loadWorkflow(newWorkflow)
      navigate(`/workflow/${wfId}`)
      window.dispatchEvent(new Event('frostdeck:workflows-changed'))
    },
    [loadWorkflow, navigate],
  )

  // Handle card click -> navigate to editor
  const handleCardClick = useCallback(
    (wf: Workflow) => {
      loadWorkflow(wf)
      navigate(`/workflow/${wf.id}`)
    },
    [loadWorkflow, navigate],
  )

  // Handle back to list
  const handleBackToList = useCallback(() => {
    unloadWorkflow()
    navigate('/workflow')
    refreshWorkflows()
  }, [unloadWorkflow, navigate, refreshWorkflows])

  // Context menu actions
  const handleDelete = useCallback(
    async (wfId: string) => {
      try {
        await window.api?.workflows?.delete?.(wfId)
        setWorkflows((prev) => prev.filter((w) => w.id !== wfId))
        window.dispatchEvent(new Event('frostdeck:workflows-changed'))
      } catch (err) {
        console.error('Failed to delete workflow:', err)
      }
    },
    [],
  )

  const handleDuplicate = useCallback(
    async (wfId: string) => {
      const source = workflows.find((w) => w.id === wfId)
      if (!source) return
      const now = new Date().toISOString()
      const newId = nanoid(10)
      const dup: Workflow = {
        ...source,
        id: newId,
        name: `${source.name} (Copy)`,
        createdAt: now,
        updatedAt: now,
        lastRunAt: undefined,
        lastRunStatus: undefined,
        runCount: 0,
      }
      try {
        await window.api?.workflows?.create?.(dup)
        setWorkflows((prev) => [dup, ...prev])
        window.dispatchEvent(new Event('frostdeck:workflows-changed'))
      } catch (err) {
        console.error('Failed to duplicate workflow:', err)
      }
    },
    [workflows],
  )

  const handleRename = useCallback(
    (wfId: string) => {
      const source = workflows.find((w) => w.id === wfId)
      if (!source) return
      setRenameWorkflowId(wfId)
      setRenameValue(source.name)
      setIsRenameDialogOpen(true)
    },
    [workflows],
  )

  const handleRenameSubmit = useCallback(async () => {
    if (!renameWorkflowId) return

    const trimmedName = renameValue.trim()
    const source = workflows.find((w) => w.id === renameWorkflowId)
    if (!source || !trimmedName || trimmedName === source.name) {
      setIsRenameDialogOpen(false)
      return
    }

    try {
      await window.api?.workflows?.update?.(renameWorkflowId, { name: trimmedName })
      setWorkflows((prev) =>
        prev.map((w) => (
          w.id === renameWorkflowId
            ? { ...w, name: trimmedName, updatedAt: new Date().toISOString() }
            : w
        )),
      )
      window.dispatchEvent(new Event('frostdeck:workflows-changed'))
      setIsRenameDialogOpen(false)
      setRenameWorkflowId(null)
    } catch (err) {
      console.error('Failed to rename workflow:', err)
    }
  }, [renameValue, renameWorkflowId, workflows])

  const handleExport = useCallback(
    async (wfId: string) => {
      const source = workflows.find((w) => w.id === wfId)
      if (!source) return
      try {
        const savePath = await window.api?.dialog?.saveFile?.({
          defaultPath: `${source.name.replace(/[^a-zA-Z0-9]/g, '-')}.json`,
          filters: [{ name: 'JSON', extensions: ['json'] }],
        })
        if (savePath) {
          await window.api?.dialog?.writeFile?.(savePath, JSON.stringify(source, null, 2))
        }
      } catch (err) {
        console.error('Failed to export workflow:', err)
      }
    },
    [workflows],
  )

  // Filtered + sorted list
  const displayedWorkflows = useMemo(() => {
    let filtered = workflows
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      filtered = workflows.filter(
        (w) =>
          w.name.toLowerCase().includes(q) ||
          w.description.toLowerCase().includes(q) ||
          w.tags.some((t) => t.toLowerCase().includes(q)),
      )
    }
    return sortWorkflows(filtered, sortBy)
  }, [workflows, searchQuery, sortBy])

  // =========================================================================
  // State 2: Editor mode (workflow loaded + ID in URL)
  // =========================================================================

  if (id && workflow) {
    return (
      <motion.div
        variants={pageTransition}
        initial="initial"
        animate="animate"
        exit="exit"
        className="flex flex-col h-full"
      >
        <WorkflowEditor onBack={handleBackToList} />
      </motion.div>
    )
  }

  // =========================================================================
  // State 1: Workflow list
  // =========================================================================

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex flex-col h-full"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 px-7 pb-4 pt-[22px] shrink-0 border-b border-line sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-hero">
            Workflows
          </h1>
          <p className="text-note text-text-3 mt-0.5">
            Build automations with a visual node editor
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setIsNewDialogOpen(true)}>
          <Plus className="w-4 h-4" />
          New workflow
        </Button>
      </div>

      {/* Search + Sort + View toggle bar */}
      {workflows.length > 0 && (
        <div className="flex flex-col gap-3 px-7 py-3 border-b border-line sm:flex-row sm:items-center">
          <div className="relative w-full sm:flex-1 sm:max-w-sm">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-3" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search workflows..."
              className="pl-6"
            />
          </div>
          <div className="flex items-center gap-2">
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
              <SelectTrigger className="w-full sm:w-[150px] h-8 text-small">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="updated">Last modified</SelectItem>
                <SelectItem value="name">Name</SelectItem>
                <SelectItem value="lastRun">Last run</SelectItem>
              </SelectContent>
            </Select>
            {/* View mode toggle */}
            <div className="flex items-center border border-edge rounded-control overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => { setViewMode('grid'); try { localStorage.setItem('ld:workflow-list-view', 'grid') } catch { /**/ } }}
                className={cn(
                  'p-1.5 transition-colors',
                  viewMode === 'grid'
                    ? 'bg-clear text-accent'
                    : 'text-text-3 hover:bg-hover',
                )}
                title="Grid view"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => { setViewMode('list'); try { localStorage.setItem('ld:workflow-list-view', 'list') } catch { /**/ } }}
                className={cn(
                  'p-1.5 transition-colors',
                  viewMode === 'list'
                    ? 'bg-clear text-accent'
                    : 'text-text-3 hover:bg-hover',
                )}
                title="List view"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Workflow grid or empty state */}
      <div className="flex-1 overflow-y-auto px-7 py-4">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-note text-text-3">Loading workflows...</p>
          </div>
        ) : displayedWorkflows.length === 0 && workflows.length === 0 ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-center">
            <div className="w-20 h-20 rounded-panel bg-clear flex items-center justify-center mb-6">
              <GitBranch className="w-10 h-10 text-accent" />
            </div>
            <h2 className="text-title font-semibold text-text mb-2">
              No workflows yet
            </h2>
            <p className="text-note text-text-3 max-w-md mb-6">
              No workflows yet. Create your first automation!
            </p>
            <Button variant="primary" size="md" onClick={() => setIsNewDialogOpen(true)}>
              <Plus className="w-4 h-4" />
              Create your first workflow
            </Button>
          </div>
        ) : displayedWorkflows.length === 0 ? (
          /* No search results */
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <Search className="w-8 h-8 text-text-3 mb-3" />
            <p className="text-note text-text-3">
              No workflows match "{searchQuery}"
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          /* Workflow grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {displayedWorkflows.map((wf) => (
              <WorkflowCard
                key={wf.id}
                workflow={wf}
                onClick={() => handleCardClick(wf)}
                onDelete={handleDelete}
                onDuplicate={handleDuplicate}
                onRename={handleRename}
                onExport={handleExport}
              />
            ))}
          </div>
        ) : (
          /* Workflow list */
          <div className="border border-edge rounded-panel overflow-hidden">
            {/* List header */}
            <div className="flex items-center gap-3 px-4 py-2 bg-hover border-b border-line text-small font-semibold text-text-3">
              <span className="w-1.5 shrink-0" />
              <span className="flex-1">Name</span>
              <div className="flex items-center gap-4 shrink-0 pr-8">
                <span className="hidden md:block">Nodes</span>
                <span className="hidden lg:block">Runs</span>
                <span>Last run</span>
                <span className="hidden sm:block">Status</span>
              </div>
            </div>
            {displayedWorkflows.map((wf) => (
              <WorkflowListRow
                key={wf.id}
                workflow={wf}
                onClick={() => handleCardClick(wf)}
                onDelete={handleDelete}
                onDuplicate={handleDuplicate}
                onRename={handleRename}
                onExport={handleExport}
              />
            ))}
          </div>
        )}
      </div>

      {/* New Workflow dialog */}
      <WorkflowTemplateDialog
        open={isNewDialogOpen}
        onOpenChange={setIsNewDialogOpen}
        onCreate={handleCreateWorkflow}
      />

      <Dialog
        open={isRenameDialogOpen}
        onOpenChange={(open) => {
          setIsRenameDialogOpen(open)
          if (!open) {
            setRenameWorkflowId(null)
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename workflow</DialogTitle>
            <DialogDescription>
              Update the workflow name shown in the builder and workflow list.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(event) => setRenameValue(event.target.value)}
            placeholder="Workflow name"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                handleRenameSubmit()
              }
            }}
          />
          <DialogFooter>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsRenameDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleRenameSubmit}
              disabled={!renameValue.trim()}
            >
              Save name
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  )
}
