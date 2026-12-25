// ---------------------------------------------------------------------------
// FrostDeck  -  BaseNode  (shared shell of a step on the canvas)
// ---------------------------------------------------------------------------

import { memo, useMemo, useCallback, useState, type ReactNode } from 'react'
import { type NodeProps, type Node } from '@xyflow/react'
import { ChevronDown, ChevronRight, Copy, ToggleLeft, Bug, Trash2, Play, Pin, PinOff } from 'lucide-react'
import * as ContextMenu from '@radix-ui/react-context-menu'
import { useWorkflowStore } from '@/stores/workflowStore'
import { getNodeDefinition } from '@/constants/node-definitions'
import type { WorkflowNodeCategory, WorkflowNodeStatus } from '@/types/workflow.types'
import { InputHandle } from '@/components/workflow/handles/InputHandle'
import { OutputHandle } from '@/components/workflow/handles/OutputHandle'
import { StepKind } from './StepParts'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface BaseNodeData extends Record<string, unknown> {
  nodeType: string
  category: WorkflowNodeCategory
  label: string
  description: string
  config: Record<string, unknown>
  collapsed: boolean
  disabled: boolean
  breakpoint: boolean
  comment?: string
  status?: WorkflowNodeStatus
  hasBreakpoint?: boolean
  outputPreview?: string
  errorMessage?: string
  executionDuration?: number
  queuePosition?: number
}

export type WorkflowRFNode = Node<BaseNodeData>

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function previewOutput(output: unknown): string {
  if (output === null || output === undefined) return ''
  const str = typeof output === 'string' ? output : JSON.stringify(output)
  return str.length > 60 ? str.slice(0, 57) + '...' : str
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface BaseNodeProps extends NodeProps<WorkflowRFNode> {
  /** Override children to render custom body content */
  children?: ReactNode
  /** Optional header slot for custom header elements */
  headerSlot?: ReactNode
  /** Whether to render handles (set false if the wrapping component renders its own) */
  renderHandles?: boolean
}

function BaseNodeInner({
  id,
  data,
  selected,
  children,
  headerSlot,
  renderHandles = true,
}: BaseNodeProps) {
  const definition = useMemo(() => getNodeDefinition(data.nodeType), [data.nodeType])
  const [outputExpanded, setOutputExpanded] = useState(false)

  // Inline rename: double-click the label to edit it in place.
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState(data.label)

  const startRename = useCallback(() => {
    setRenameValue(data.label)
    setRenaming(true)
  }, [data.label])

  const commitRename = useCallback(() => {
    const next = renameValue.trim()
    if (next && next !== data.label) {
      useWorkflowStore.getState().updateNode(id, { label: next })
    }
    setRenaming(false)
  }, [id, renameValue, data.label])

  const cancelRename = useCallback(() => {
    setRenameValue(data.label)
    setRenaming(false)
  }, [data.label])

  const status: WorkflowNodeStatus = data.status ?? 'idle'
  const hasBreakpoint = data.hasBreakpoint || data.breakpoint
  const duration = data.executionDuration
  const queuePos = data.queuePosition
  const isPinned = useWorkflowStore((s) => id in s.pinnedOutputs)

  // Context menu handlers
  const handleDuplicate = useCallback(() => {
    const store = useWorkflowStore.getState()
    const wf = store.workflow
    if (!wf) return
    const node = wf.nodes.find((n) => n.id === id)
    if (!node) return
    store.addNode({
      type: node.type,
      category: node.category,
      label: `${node.label} (copy)`,
      description: node.description,
      position: { x: node.position.x + 40, y: node.position.y + 40 },
      config: { ...node.config },
    })
  }, [id])

  const handleToggleDisabled = useCallback(() => {
    useWorkflowStore.getState().updateNode(id, { disabled: !data.disabled })
  }, [id, data.disabled])

  const handleToggleBreakpoint = useCallback(() => {
    useWorkflowStore.getState().toggleBreakpoint(id)
  }, [id])

  const handleDelete = useCallback(() => {
    useWorkflowStore.getState().deleteNode(id)
  }, [id])

  const handleTestRun = useCallback(async () => {
    try {
      const store = useWorkflowStore.getState()
      store.setNodeStatus(id, 'running')
      // Pass pinned outputs so the main process can use them as mock upstream data
      const pinnedData = Object.keys(store.pinnedOutputs).length > 0
        ? (store.pinnedOutputs as Record<string, unknown>)
        : undefined
      const result = await window.api.workflows.testNode(
        store.workflow?.id ?? '',
        id,
        pinnedData,
      )
      store.setNodeStatus(id, result?.error ? 'error' : 'success')
      // Show output preview on the node
      if (result?.output !== undefined) {
        store.updateNode(id, {
          outputPreview: typeof result.output === 'string'
            ? result.output.slice(0, 200)
            : JSON.stringify(result.output).slice(0, 200),
        } as Record<string, unknown>)

        // Auto-pin the output after a successful test run
        if (!result?.error) {
          store.pinOutput(id, result.output)
        }
      }
    } catch {
      useWorkflowStore.getState().setNodeStatus(id, 'error')
    }
  }, [id])

  const handleTogglePin = useCallback(() => {
    const store = useWorkflowStore.getState()
    if (id in store.pinnedOutputs) {
      store.unpinOutput(id)
    } else {
      // Pin the current output preview if available, otherwise pin null as placeholder
      const wf = store.workflow
      const node = wf?.nodes.find((n) => n.id === id)
      const output = node?.outputPreview ?? null
      store.pinOutput(id, output)
    }
  }, [id])

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>
        <div
          role="article"
          aria-label={`${data.label} (${data.nodeType}), ${status}`}
          data-selected={selected || undefined}
          data-status={status}
          data-disabled={data.disabled || undefined}
          className="deck-step group"
          title={status === 'error' && data.errorMessage ? data.errorMessage : undefined}
        >
          <StepKind
            nodeType={data.nodeType}
            category={data.category}
            status={status}
            selected={selected}
            duration={duration}
            queuePosition={queuePos}
            breakpoint={hasBreakpoint}
            pinned={isPinned}
          >
            {headerSlot}
            <button
              aria-label={data.collapsed ? 'Expand step' : 'Collapse step'}
              aria-expanded={!data.collapsed}
              className="-my-1 -mr-1.5 flex size-6 items-center justify-center rounded-check text-text-3 hover:bg-hover hover:text-text"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                useWorkflowStore.getState().updateNode(id, { collapsed: !data.collapsed })
              }}
            >
              {data.collapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
            </button>
          </StepKind>

          {renaming ? (
            <input
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  commitRename()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  cancelRename()
                }
              }}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              aria-label="Name of the step"
              className="nodrag mt-1.5 w-full rounded-check border border-control bg-clear px-1 py-0.5 text-body font-semibold text-text"
            />
          ) : (
            <span
              className="mt-1.5 block cursor-text truncate text-body font-semibold"
              onDoubleClick={(e) => {
                e.stopPropagation()
                startRename()
              }}
              title="Double-click to rename"
            >
              {data.label}
            </span>
          )}

          {/* Comment annotation */}
          {data.comment && (
            <div>
              <p className="truncate text-small italic text-text-3">
                {data.comment}
              </p>
            </div>
          )}

          {/* Body */}
          {!data.collapsed && (
            <div>
              {children ?? (
                <p className="truncate text-small text-text-2">
                  {data.description}
                </p>
              )}

              {/* Output preview (expandable mini preview after successful execution) */}
              {status === 'success' && data.outputPreview && (
                <div className="border-t border-line mt-1 pt-1">
                  <button
                    aria-expanded={outputExpanded}
                    aria-label="Toggle output preview"
                    className="w-full text-left"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      setOutputExpanded((v) => !v)
                    }}
                  >
                    {!outputExpanded ? (
                      <span className="text-small font-mono text-text-3 block truncate">
                        {previewOutput(data.outputPreview)}
                      </span>
                    ) : (
                      <div
                        className="overflow-y-auto max-h-[80px] text-small font-mono text-text-3 whitespace-pre-wrap break-all"
                        onMouseDown={(e) => e.stopPropagation()}
                      >
                        {typeof data.outputPreview === 'string'
                          ? data.outputPreview
                          : JSON.stringify(data.outputPreview, null, 2)}
                      </div>
                    )}
                  </button>
                </div>
              )}

              {/* Error message */}
              {status === 'error' && data.errorMessage && (
                <div
                  className="mt-1 max-w-full truncate text-small text-danger"
                  title={data.errorMessage}
                >
                  {data.errorMessage.slice(0, 80)}
                </div>
              )}
            </div>
          )}

          {/* Handles */}
          {renderHandles && definition && (
            <>
              {definition.inputs.map((input, i) => {
                const total = definition.inputs.length
                const pct = total === 1 ? '50%' : `${((i + 1) / (total + 1)) * 100}%`
                return (
                  <InputHandle
                    key={input.id}
                    id={input.id}
                    label={input.label}
                    topPercent={pct}
                  />
                )
              })}
              {definition.outputs.map((output, i) => {
                const total = definition.outputs.length
                const pct = total === 1 ? '50%' : `${((i + 1) / (total + 1)) * 100}%`
                return (
                  <OutputHandle
                    key={output.id}
                    id={output.id}
                    label={output.label}
                    topPercent={pct}
                  />
                )
              })}
            </>
          )}
        </div>
      </ContextMenu.Trigger>

      <ContextMenu.Portal>
        <ContextMenu.Content
          className="fr-menu z-[var(--fr-layer-dialog)]"
        >
          <ContextMenu.Item className="fr-menu-item" onSelect={handleTestRun}>
            <Play className="fr-icon fr-icon-small" />
            Run this step
          </ContextMenu.Item>

          <ContextMenu.Item className="fr-menu-item" onSelect={handleTogglePin}>
            {isPinned ? (
              <>
                <PinOff className="fr-icon fr-icon-small" />
                Unpin result
              </>
            ) : (
              <>
                <Pin className="fr-icon fr-icon-small" />
                Pin result
              </>
            )}
          </ContextMenu.Item>

          <ContextMenu.Separator className="fr-menu-line" />

          <ContextMenu.Item className="fr-menu-item" onSelect={handleDuplicate}>
            <Copy className="fr-icon fr-icon-small" />
            Duplicate
          </ContextMenu.Item>

          <ContextMenu.Item className="fr-menu-item" onSelect={handleToggleDisabled}>
            <ToggleLeft className="fr-icon fr-icon-small" />
            {data.disabled ? 'Turn on' : 'Turn off'}
          </ContextMenu.Item>

          <ContextMenu.Item className="fr-menu-item" onSelect={handleToggleBreakpoint}>
            <Bug className="fr-icon fr-icon-small" />
            {hasBreakpoint ? 'Do not stop here' : 'Stop here'}
          </ContextMenu.Item>

          <ContextMenu.Separator className="fr-menu-line" />

          <ContextMenu.Item className="fr-menu-item fr-menu-item-risk" onSelect={handleDelete}>
            <Trash2 className="fr-icon fr-icon-small" />
            Delete
          </ContextMenu.Item>
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  )
}

export const BaseNode = memo(BaseNodeInner) as typeof BaseNodeInner
