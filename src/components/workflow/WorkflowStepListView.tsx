// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Step List View  (killer edition)
// ---------------------------------------------------------------------------
// Features:
//   • Drag-to-reorder via @dnd-kit (updates canvas positions too)
//   • Inline actions: Run, Disable, Breakpoint, Duplicate, Delete, Focus
//   • Category filter pills + search
//   • Config preview chips per node type
//   • Compact / comfortable display toggle
//   • Live execution status + duration from last run
//   • Keyboard navigation (↑↓ arrows, Enter to select, D/B shortcuts)
// ---------------------------------------------------------------------------

import React, { useCallback, useMemo, useState, useRef, useEffect } from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import * as LucideIcons from 'lucide-react'
import {
  GripVertical,
  Search,
  ListChecks,
  PanelLeftOpen,
  GitBranch,
  Crosshair,
  Play,
  Bug,
  EyeOff,
  Eye,
  Trash2,
  Copy,
  Sparkles,
  ArrowRight,
  AlignJustify,
  Rows3,
  X,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  PauseCircle,
  MinusCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWorkflowStore } from '@/stores/workflowStore'
import {
  Button,
  Badge,
  Input,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui'
import { getCategoryColor } from '@/design-system/colors'
import { nodeDefinitions } from '@/constants/node-definitions'
import type { WorkflowNode, WorkflowEdge, WorkflowNodeStatus } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// Category labels + filter
// ---------------------------------------------------------------------------

const CATEGORY_LABELS: Record<WorkflowNode['category'], string> = {
  trigger: 'Trigger',
  mouse: 'Mouse',
  keyboard: 'Keyboard',
  timing: 'Timing',
  'flow-control': 'Flow',
  system: 'System',
  data: 'Data',
  network: 'Network',
  file: 'File',
  output: 'Output',
  annotation: 'Annotation',
  integrations: 'Integrations',
}

// ---------------------------------------------------------------------------
// Status icons + classes
// ---------------------------------------------------------------------------

function StatusIcon({ status }: { status: WorkflowNodeStatus | 'default' }) {
  switch (status) {
    case 'running':   return <Loader2 className="h-3.5 w-3.5 animate-spin text-text-2" />
    case 'success':   return <CheckCircle2 className="h-3.5 w-3.5 text-ok" />
    case 'error':     return <XCircle className="h-3.5 w-3.5 text-danger" />
    case 'paused':    return <PauseCircle className="h-3.5 w-3.5 text-text-2" />
    case 'queued':    return <Clock className="h-3.5 w-3.5 text-warn" />
    case 'skipped':   return <MinusCircle className="h-3.5 w-3.5 text-text-3" />
    default:          return null
  }
}

const STATUS_LABEL: Record<WorkflowNodeStatus | 'default', string> = {
  default: 'idle', idle: 'idle', queued: 'queued', running: 'running',
  success: 'done', error: 'error', skipped: 'skipped', paused: 'paused',
}

// ---------------------------------------------------------------------------
// Config summary — extracts 1-2 key values from a node's config
// ---------------------------------------------------------------------------

function getConfigSummary(type: string, config: Record<string, unknown>): string[] {
  return getConfigValues(type, config).filter((value): value is string => Boolean(value))
}

function getConfigValues(type: string, config: Record<string, unknown>): Array<string | null> {
  const clip = (v: unknown, n = 38) => {
    const s = String(v ?? '').trim()
    return s.length > n ? `${s.slice(0, n)}…` : s || null
  }

  switch (type) {
    case 'http-request':    return [`${config.method ?? 'GET'} ${clip(config.url) ?? ''}`]
    case 'webhook-send':    return [clip(config.url)]
    case 'open-url':
    case 'open-url-in':     return [clip(config.url)]
    case 'type-text':       return [clip(config.text)]
    case 'send-keys':
    case 'hotkey':          return [clip(config.keys)]
    case 'wait':            return [`${config.duration ?? 0} ms`]
    case 'wait-random':     return [`${config.min ?? 0}–${config.max ?? 0} ms`]
    case 'open-program':    return [clip(config.path ?? config.target)]
    case 'run-script':
    case 'run-cli':         return [clip(config.script ?? config.command)]
    case 'read-file':
    case 'write-file':
    case 'copy-file':
    case 'delete-file':
    case 'move-file':
    case 'download-file':   return [clip(config.path ?? config.source)]
    case 'if-else':         return [`${config.variable} ${config.operator ?? '=='} ${clip(config.value) ?? ''}`]
    case 'loop':            return [`${config.loopType ?? 'count'}: ${clip(config.count ?? config.array ?? config.variable) ?? ''}`]
    case 'set-variable':    return [`${config.name ?? '?'} = ${clip(config.value) ?? ''}`]
    case 'parse-json':      return [clip(config.variable ?? config.expression)]
    case 'transform-data':  return [clip(config.operation ?? config.expression)]
    case 'json-merge':      return []
    case 'click':
    case 'mouse-move':
    case 'double-click':
    case 'right-click':     return [`(${config.x ?? 0}, ${config.y ?? 0})`]
    case 'scroll':          return [`${config.direction ?? 'down'} ×${config.amount ?? 3}`]
    case 'drag-drop':       return [`(${config.fromX ?? 0},${config.fromY ?? 0}) → (${config.toX ?? 0},${config.toY ?? 0})`]
    case 'slack-send-message': return [clip(config.channel)]
    case 'github-create-issue': return [clip(config.title)]
    case 'sheets-append-row': return [clip(config.spreadsheetId)]
    case 'ai-chat-completion': return [clip(config.model), clip(config.userMessage)]
    case 'notion-create-page': return [clip(config.databaseId)]
    case 'ssh-exec':        return [clip(config.host)]
    case 'sql-query':       return [clip(config.query, 42)]
    case 'notification':    return [clip(config.title)]
    case 'run-workflow':    return [clip(config.workflowId)]
    case 'screenshot':      return [clip(config.outputPath ?? config.saveTo)]
    case 'find-window':
    case 'focus-window':    return [clip(config.match)]
    case 'run-macro':       return [clip(config.macroId)]
    case 'base64':          return [`${config.operation ?? 'encode'}`]
    case 'json-path':       return [clip(config.path)]
    case 'generate-uuid':   return [`count: ${config.count ?? 1}`]
    default:                return []
  }
}

// ---------------------------------------------------------------------------
// Topological sort (keep)
// ---------------------------------------------------------------------------

function orderNodes(nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowNode[] {
  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const outgoing = new Map<string, string[]>()
  const indegree = new Map<string, number>()
  for (const n of nodes) indegree.set(n.id, 0)
  for (const e of edges) {
    outgoing.set(e.source, [...(outgoing.get(e.source) ?? []), e.target])
    indegree.set(e.target, (indegree.get(e.target) ?? 0) + 1)
  }
  const byPos = (a: WorkflowNode, b: WorkflowNode) =>
    a.position.y - b.position.y || a.position.x - b.position.x || a.label.localeCompare(b.label)
  const queue = [...nodes.filter((n) => (indegree.get(n.id) ?? 0) === 0)].sort(byPos)
  const ordered: WorkflowNode[] = []
  const visited = new Set<string>()
  while (queue.length > 0) {
    const node = queue.shift()!
    if (visited.has(node.id)) continue
    visited.add(node.id)
    ordered.push(node)
    const children = (outgoing.get(node.id) ?? [])
      .map((id) => nodeById.get(id))
      .filter((n): n is WorkflowNode => !!n)
      .sort(byPos)
    for (const child of children) {
      const deg = (indegree.get(child.id) ?? 0) - 1
      indegree.set(child.id, deg)
      if (deg <= 0) queue.push(child)
    }
  }
  return [...ordered, ...nodes.filter((n) => !visited.has(n.id)).sort(byPos)]
}

// ---------------------------------------------------------------------------
// Sortable step row
// ---------------------------------------------------------------------------

interface StepRowProps {
  node: WorkflowNode
  index: number
  total: number
  nextLabel: string | null
  status: WorkflowNodeStatus | 'default'
  isSelected: boolean
  compact: boolean
  onSelect: () => void
  onFocus: () => void
  onToggleDisable: (e: React.MouseEvent) => void
  onToggleBreakpoint: (e: React.MouseEvent) => void
  onDuplicate: (e: React.MouseEvent) => void
  onDelete: (e: React.MouseEvent) => void
  onRunNode: (e: React.MouseEvent) => void
}

function SortableStepRow(props: StepRowProps) {
  const {
    node, index, total, nextLabel, status, isSelected, compact,
    onSelect, onFocus, onToggleDisable, onToggleBreakpoint, onDuplicate, onDelete, onRunNode,
  } = props

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: node.id })

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : undefined,
  }

  // Icon lookup
  const def = useMemo(() => nodeDefinitions.find((d) => d.type === node.type), [node.type])
  const IconComp = useMemo(() => {
    if (!def?.icon) return null
    const ic = (LucideIcons as Record<string, unknown>)[def.icon]
    return (typeof ic === 'function' || (typeof ic === 'object' && ic !== null)) ? ic as LucideIcons.LucideIcon : null
  }, [def?.icon])

  const catColor = getCategoryColor(node.category)
  const configSummary = useMemo(() => getConfigSummary(node.type, node.config), [node.type, node.config])

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group relative flex items-stretch rounded-panel border transition-all',
        'bg-frost',
        isDragging
          ? 'border-control opacity-80 cursor-grabbing'
          : isSelected
            ? 'border-control'
            : 'border-edge hover:border-control',
        node.disabled && 'opacity-50',
      )}
    >
      {/* Drag handle */}
      <div
        {...listeners}
        {...attributes}
        className="flex items-center px-2 cursor-grab active:cursor-grabbing text-text-3 hover:text-text-3 transition-colors"
        title="Drag to reorder"
      >
        <GripVertical className="h-4 w-4" />
      </div>

      {/* Main content — clickable */}
      <button
        type="button"
        onClick={onSelect}
        className="flex-1 min-w-0 text-left py-3 pr-3"
      >
        {compact ? (
          /* ── Compact row ── */
          <div className="flex items-center gap-2.5">
            {/* Step number */}
            <span className="text-small font-mono text-text-3 w-5 text-right shrink-0">
              {index + 1}
            </span>

            {/* Icon */}
            <div
              className="h-5 w-5 rounded-small flex items-center justify-center shrink-0"
            >
              {IconComp && <IconComp className="h-3 w-3" style={{ color: catColor.color }} />}
            </div>

            {/* Label */}
            <span className="text-note font-medium text-text truncate flex-1">
              {node.label}
            </span>

            {/* Config preview */}
            {configSummary[0] && (
              <span className="text-small text-text-3 truncate max-w-[160px] hidden sm:block">
                {configSummary[0]}
              </span>
            )}

            {/* Badges */}
            <div className="flex items-center gap-1 shrink-0">
              <StatusIcon status={status} />
              {node.breakpoint && <Bug className="h-3 w-3 text-warn" />}
              {node.disabled && <EyeOff className="h-3 w-3 text-text-3" />}
            </div>
          </div>
        ) : (
          /* ── Comfortable row ── */
          <div className="flex flex-col gap-2">
            {/* Top row */}
            <div className="flex items-start gap-3">
              {/* Step number + icon */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-small font-mono text-text-3 w-5 text-right">
                  {index + 1}
                </span>
                <div
                  className="h-8 w-8 rounded-control flex items-center justify-center shrink-0"
                >
                  {IconComp
                    ? <IconComp className="h-4 w-4" style={{ color: catColor.color }} />
                    : <span className="text-small font-semibold" style={{ color: catColor.color }}>
                        {node.type.slice(0, 2).toUpperCase()}
                      </span>
                  }
                </div>
              </div>

              {/* Text */}
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={cn(
                    'text-body font-semibold text-text',
                    node.disabled && 'line-through opacity-60',
                  )}>
                    {node.label}
                  </span>
                  <Badge variant="default" className="text-small px-1.5 py-0" style={{ color: catColor.color, borderColor: 'var(--fr-edge)' }}>
                    {CATEGORY_LABELS[node.category]}
                  </Badge>
                  {status !== 'default' && status !== 'idle' && (
                    <span className="inline-flex items-center gap-1 text-small text-text-3">
                      <StatusIcon status={status} />
                      {STATUS_LABEL[status]}
                    </span>
                  )}
                  {node.breakpoint && (
                    <Badge variant="warning" className="text-small px-1.5 py-0">
                      <Bug className="h-2.5 w-2.5 mr-1" />breakpoint
                    </Badge>
                  )}
                  {node.disabled && (
                    <Badge variant="default" className="text-small px-1.5 py-0 opacity-60">disabled</Badge>
                  )}
                </div>

                {/* Description */}
                {node.description && (
                  <p className="text-small text-text-3 mt-0.5 line-clamp-1">
                    {node.description}
                  </p>
                )}

                {/* Config preview chips */}
                {configSummary.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {configSummary.map((chip, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center text-small font-mono text-text-3 bg-frost border border-edge rounded-small px-1.5 py-0.5 max-w-[240px] truncate"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer row: type + connections + next */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-text-3 pl-[52px]">
              <span className="font-mono opacity-60">{node.type}</span>
              {nextLabel && index < total - 1 && (
                <span className="inline-flex items-center gap-1">
                  <ArrowRight className="h-3 w-3" />
                  {nextLabel}
                </span>
              )}
            </div>
          </div>
        )}
      </button>

      {/* Inline action bar — visible on hover or when selected */}
      <div className={cn(
        'flex items-center gap-0.5 pr-2 shrink-0 transition-opacity',
        isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
      )}>
        <TooltipProvider delayDuration={400}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onRunNode}
                className="p-1.5 rounded-small text-text-3 hover:text-ok hover:bg-hover transition-colors"
              >
                <Play className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">Run this node</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggleDisable}
                className={cn(
                  'p-1.5 rounded-small transition-colors',
                  node.disabled
                    ? 'text-text-2 hover:text-text hover:bg-hover'
                    : 'text-text-3 hover:text-warn hover:bg-hover',
                )}
              >
                {node.disabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">{node.disabled ? 'Enable step' : 'Disable step'}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onToggleBreakpoint}
                className={cn(
                  'p-1.5 rounded-small transition-colors',
                  node.breakpoint
                    ? 'text-warn hover:text-text-3 hover:bg-hover'
                    : 'text-text-3 hover:text-warn hover:bg-hover',
                )}
              >
                <Bug className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">{node.breakpoint ? 'Clear breakpoint' : 'Set breakpoint'}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onFocus() }}
                className="p-1.5 rounded-small text-text-3 hover:text-accent hover:bg-hover transition-colors"
              >
                <Crosshair className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">Focus on canvas</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onDuplicate}
                className="p-1.5 rounded-small text-text-3 hover:text-text-2 hover:bg-hover transition-colors"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">Duplicate</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onDelete}
                className="p-1.5 rounded-small text-text-3 hover:text-danger hover:bg-hover transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">Delete step</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function WorkflowStepListView() {
  const workflow      = useWorkflowStore((s) => s.workflow)
  const selectedNodeId = useWorkflowStore((s) => s.selectedNodeId)
  const nodeStatuses  = useWorkflowStore((s) => s.nodeStatuses)
  const selectNode    = useWorkflowStore((s) => s.selectNode)
  const setViewMode   = useWorkflowStore((s) => s.setViewMode)
  const togglePalette = useWorkflowStore((s) => s.togglePalette)
  const updateNode    = useWorkflowStore((s) => s.updateNode)
  const deleteNode    = useWorkflowStore((s) => s.deleteNode)
  const addNode       = useWorkflowStore((s) => s.addNode)
  const pushSnapshot  = useWorkflowStore((s) => s.pushSnapshot)
  const toggleBreakpoint = useWorkflowStore((s) => s.toggleBreakpoint)

  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState<WorkflowNode['category'] | null>(null)
  const [compact, setCompact] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  // Sensors for DnD
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  // Base ordered list (topological + position tiebreaker)
  const baseOrdered = useMemo(
    () => orderNodes((workflow?.nodes ?? []).filter((n) => n.category !== 'annotation'), workflow?.edges ?? []),
    [workflow?.nodes, workflow?.edges],
  )

  // Filtered list for display
  const filteredNodes = useMemo(() => {
    let list = baseOrdered
    if (activeCategory) list = list.filter((n) => n.category === activeCategory)
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter((n) =>
        n.label.toLowerCase().includes(q) ||
        n.type.toLowerCase().includes(q) ||
        (n.description ?? '').toLowerCase().includes(q),
      )
    }
    return list
  }, [baseOrdered, activeCategory, search])

  // Next-node label map (from baseOrdered, for footer display)
  const nextLabelMap = useMemo(() => {
    const map: Record<string, string> = {}
    const edges = workflow?.edges ?? []
    for (const e of edges) {
      if (!map[e.source]) {
        const target = workflow?.nodes.find((n) => n.id === e.target)
        if (target) map[e.source] = target.label
      }
    }
    return map
  }, [workflow?.edges, workflow?.nodes])

  // Unique categories in current workflow
  const presentCategories = useMemo(() => {
    const cats = new Set(baseOrdered.map((n) => n.category))
    return Array.from(cats) as WorkflowNode['category'][]
  }, [baseOrdered])

  // ── Keyboard shortcut: Ctrl+F to focus search ──────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'f' && searchRef.current) {
        e.preventDefault()
        searchRef.current.focus()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // ── Drag end — reorder nodes and update canvas positions ────────────────
  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      if (!over || active.id === over.id) return

      const oldIndex = filteredNodes.findIndex((n) => n.id === active.id)
      const newIndex = filteredNodes.findIndex((n) => n.id === over.id)
      if (oldIndex === -1 || newIndex === -1) return

      const reordered = arrayMove(filteredNodes, oldIndex, newIndex)

      pushSnapshot()

      // Redistribute y-positions to match the new visual order.
      // Nodes not in the filtered list keep their positions untouched.
      reordered.forEach((node, idx) => {
        updateNode(node.id, { position: { x: node.position.x, y: idx * 180 } })
      })
    },
    [filteredNodes, pushSnapshot, updateNode],
  )

  // ── Node actions ──────────────────────────────────────────────────────
  const openNodeOnCanvas = useCallback((nodeId: string) => {
    selectNode(nodeId)
    setViewMode('canvas')
    window.dispatchEvent(new CustomEvent('frostdeck:focus-node', { detail: { nodeId } }))
  }, [selectNode, setViewMode])

  const handleToggleDisable = useCallback((node: WorkflowNode, e: React.MouseEvent) => {
    e.stopPropagation()
    pushSnapshot()
    updateNode(node.id, { disabled: !node.disabled })
  }, [pushSnapshot, updateNode])

  const handleToggleBreakpoint = useCallback((nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    toggleBreakpoint(nodeId)
  }, [toggleBreakpoint])

  const handleDuplicate = useCallback((node: WorkflowNode, e: React.MouseEvent) => {
    e.stopPropagation()
    pushSnapshot()
    addNode({
      type: node.type,
      category: node.category,
      label: `${node.label} (copy)`,
      description: node.description,
      position: { x: node.position.x + 50, y: node.position.y + 200 },
      config: { ...node.config },
    })
  }, [pushSnapshot, addNode])

  const handleDelete = useCallback((nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    pushSnapshot()
    deleteNode(nodeId)
  }, [pushSnapshot, deleteNode])

  const handleRunNode = useCallback(async (node: WorkflowNode, e: React.MouseEvent) => {
    e.stopPropagation()
    selectNode(node.id)
    // Dispatch event that WorkflowEditor listens to for run-node-alone
    window.dispatchEvent(new CustomEvent('frostdeck:run-node-alone', { detail: { nodeId: node.id } }))
  }, [selectNode])

  // ── Empty state ────────────────────────────────────────────────────────
  if (!workflow) return null

  if (baseOrdered.length === 0) {
    return (
      <div className="flex h-full items-center justify-center overflow-auto">
        <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 px-6 py-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-panel border border-edge bg-over">
            <ListChecks className="h-6 w-6 text-accent" />
          </div>
          <div className="space-y-2">
            <h2 className="text-hero font-semibold text-text">
              Build your workflow step by step
            </h2>
            <p className="mx-auto max-w-xl text-body leading-6 text-text-3">
              Start with a trigger, then add actions. The node library is always available, and you can switch to the canvas view for visual editing.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="primary" size="md" onClick={togglePalette} className="min-w-[180px]">
              <PanelLeftOpen className="h-4 w-4" />
              Open the list of steps
            </Button>
            <Button variant="secondary" size="md" onClick={() => setViewMode('canvas')} className="min-w-[180px]">
              <GitBranch className="h-4 w-4" />
              Open canvas
            </Button>
          </div>
          <div className="grid w-full gap-3 text-left sm:grid-cols-3">
            {[
              'Choose a trigger first, it defines when your workflow runs.',
              'Use variables to pass data between steps cleanly.',
              'Switch to canvas any time to see branching and layout.',
            ].map((tip) => (
              <div
                key={tip}
                className="rounded-panel border border-edge bg-frost p-4"
              >
                <div className="mb-2 flex items-center gap-2 text-small font-medium text-text-2">
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                  Tip
                </div>
                <p className="text-small leading-5 text-text-3">{tip}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  // ── Main view ──────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* ── Header ── */}
      <div className="flex flex-col gap-2 px-4 py-3 border-b border-line shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-small font-semibold text-accent">
              <ListChecks className="h-3.5 w-3.5" />
              Steps
            </div>
            <div className="flex items-center gap-1">
              <Badge variant="default" className="text-small px-1.5 py-0">{workflow.nodes.filter((n) => n.category !== 'annotation').length}</Badge>
              {workflow.edges.length > 0 && (
                <Badge variant="default" className="text-small px-1.5 py-0">
                  {workflow.edges.length} edges
                </Badge>
              )}
              {workflow.variables.length > 0 && (
                <Badge variant="default" className="text-small px-1.5 py-0">
                  {workflow.variables.length} vars
                </Badge>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => setCompact(!compact)} className="h-7 px-2 text-small gap-1">
              {compact ? <Rows3 className="h-3.5 w-3.5" /> : <AlignJustify className="h-3.5 w-3.5" />}
              {compact ? 'Comfortable' : 'Compact'}
            </Button>
            <Button variant="ghost" size="sm" onClick={togglePalette} className="h-7 px-2 text-small">
              <PanelLeftOpen className="h-3.5 w-3.5" />
              Add
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setViewMode('canvas')} className="h-7 px-2 text-small">
              <GitBranch className="h-3.5 w-3.5" />
              Canvas
            </Button>
          </div>
        </div>

        {/* Search + filter row */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative flex-1 min-w-[140px] max-w-[300px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-3" />
            <Input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a step"
              className="pl-7 h-7 text-small"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-text-3 hover:text-text"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Category pills */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 flex-nowrap">
            <button
              type="button"
              onClick={() => setActiveCategory(null)}
              className={cn(
                'text-small font-medium px-2 py-0.5 rounded-full border transition-colors whitespace-nowrap',
                activeCategory === null
                  ? 'bg-clear border-control text-accent'
                  : 'border-edge text-text-3 hover:border-control',
              )}
            >
              All
            </button>
            {presentCategories.map((cat) => {
              const cc = getCategoryColor(cat)
              const isActive = activeCategory === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(isActive ? null : cat)}
                  className={cn(
                    'text-small font-medium px-2 py-0.5 rounded-full border transition-colors whitespace-nowrap',
                  )}
                  style={{
                                        borderColor: isActive ? 'var(--fr-control)' : 'var(--fr-edge)',
                    color: isActive ? cc.color : 'var(--fr-text-3)',
                  }}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── Step list ── */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {filteredNodes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Search className="h-8 w-8 text-text-3 mb-3" />
            <p className="text-note text-text-3">
              No steps match your filter
            </p>
            <button
              type="button"
              onClick={() => { setSearch(''); setActiveCategory(null) }}
              className="mt-2 text-small text-accent hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={filteredNodes.map((n) => n.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="flex flex-col gap-1.5 pb-6">
                {filteredNodes.map((node, index) => {
                  const status = nodeStatuses[node.id] ?? 'default'
                  const isSelected = selectedNodeId === node.id
                  const nextLabel = nextLabelMap[node.id] ?? null

                  return (
                    <SortableStepRow
                      key={node.id}
                      node={node}
                      index={index}
                      total={filteredNodes.length}
                      nextLabel={nextLabel}
                      status={status}
                      isSelected={isSelected}
                      compact={compact}
                      onSelect={() => selectNode(node.id)}
                      onFocus={() => openNodeOnCanvas(node.id)}
                      onToggleDisable={(e) => handleToggleDisable(node, e)}
                      onToggleBreakpoint={(e) => handleToggleBreakpoint(node.id, e)}
                      onDuplicate={(e) => handleDuplicate(node, e)}
                      onDelete={(e) => handleDelete(node.id, e)}
                      onRunNode={(e) => handleRunNode(node, e)}
                    />
                  )
                })}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </div>
  )
}
