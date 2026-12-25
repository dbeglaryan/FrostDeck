// ---------------------------------------------------------------------------
// FrostDeck  -  NodeConfigPanel  (right-side configuration panel)
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Trash2, Bug } from 'lucide-react'
import * as icons from 'lucide-react'
import { cn } from '@/lib/utils'
import { transitions } from '@/design-system/animations'
import { getCategoryColor } from '@/design-system/colors'
import { getNodeDefinition } from '@/constants/node-definitions'
import { useWorkflowStore } from '@/stores/workflowStore'
import {
  Input,
  Textarea,
  Switch,
  Badge,
  Button,
  IconButton,
} from '@/components/ui'
import { NodeConfigForm } from './node-configs'
import { AdvancedOptions } from '@/components/workflow/shared/AdvancedOptions'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getLucideIcon(name: string): icons.LucideIcon | null {
  const icon = (icons as Record<string, unknown>)[name]
  if (typeof icon === 'object' && icon !== null) {
    return icon as icons.LucideIcon
  }
  return null
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function NodeConfigPanel() {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const selectedNodeId = useWorkflowStore((s) => s.selectedNodeId)
  const workflow = useWorkflowStore((s) => s.workflow)
  const selectNode = useWorkflowStore((s) => s.selectNode)
  const updateNode = useWorkflowStore((s) => s.updateNode)
  const deleteNode = useWorkflowStore((s) => s.deleteNode)
  const toggleBreakpoint = useWorkflowStore((s) => s.toggleBreakpoint)
  const breakpoints = useWorkflowStore((s) => s.breakpoints)

  const node = useMemo(
    () => workflow?.nodes.find((n) => n.id === selectedNodeId),
    [workflow?.nodes, selectedNodeId]
  )

  const definition = useMemo(
    () => (node ? getNodeDefinition(node.type) : undefined),
    [node?.type]
  )

  const catColor = useMemo(
    () => (node ? getCategoryColor(node.category) : undefined),
    [node?.category]
  )

  const Icon = definition ? getLucideIcon(definition.icon) : null
  const hasBreakpoint = node ? breakpoints.includes(node.id) : false

  // Reset confirmDelete when the selected node changes (panel closes or switches)
  useEffect(() => {
    setConfirmDelete(false)
  }, [selectedNodeId])

  const handleClose = useCallback(() => {
    selectNode(null)
  }, [selectNode])

  const handleDelete = useCallback(() => {
    if (node) {
      deleteNode(node.id)
    }
  }, [node, deleteNode])

  const handleLabelChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (node) {
        updateNode(node.id, { label: e.target.value })
      }
    },
    [node, updateNode]
  )

  // Description is read-only (auto-populated from node definition)

  const handleCommentChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      if (node) {
        updateNode(node.id, { comment: e.target.value })
      }
    },
    [node, updateNode]
  )

  const handleEnabledChange = useCallback(
    (checked: boolean) => {
      if (node) {
        updateNode(node.id, { disabled: !checked })
      }
    },
    [node, updateNode]
  )

  const handleBreakpointToggle = useCallback(() => {
    if (node) {
      toggleBreakpoint(node.id)
    }
  }, [node, toggleBreakpoint])

  const updateConfig = useCallback(
    (key: string, value: unknown) => {
      if (node) {
        updateNode(node.id, { config: { ...node.config, [key]: value } })
      }
    },
    [node, updateNode]
  )

  const handleAdvancedConfigChange = useCallback(
    (newConfig: Record<string, unknown>) => {
      if (node) {
        updateNode(node.id, { config: newConfig })
      }
    },
    [node, updateNode]
  )

  return (
    <AnimatePresence>
      {node && definition && catColor && (
        <motion.div
          key="config-panel"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 360, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={transitions.fast}
          className={cn(
            'h-full flex flex-col shrink-0 overflow-hidden',
            'bg-frost',
            'border-l border-line'
          )}
        >
          {/* Header */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-line shrink-0">
            {Icon && (
              <div
                className="w-8 h-8 rounded-small flex items-center justify-center shrink-0"
              >
                <Icon className="w-4 h-4" style={{ color: catColor.color }} />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-note font-semibold text-text truncate">
                {node.label}
              </p>
              <Badge
                className="mt-0.5"
                style={{
                  color: catColor.color,
                  borderColor: 'var(--fr-edge)',
                }}
              >
                {node.category}
              </Badge>
            </div>
            <IconButton size="sm" onClick={handleClose} tooltip="Close panel">
              <X className="w-4 h-4" />
            </IconButton>
          </div>

          {/* Body */}
          <div role="form" aria-label="Node configuration" className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 px-4 py-4 space-y-5 [&_*]:min-w-0">
            {/* Label */}
            <Input
              label="Label"
              value={node.label}
              onChange={handleLabelChange}
            />

            {/* Description (read-only from node definition) */}
            {node.description && (
              <p className="text-note text-text-3 leading-relaxed -mt-1">
                {node.description}
              </p>
            )}

            {/* Enabled toggle */}
            <div className="flex items-center justify-between">
              <span className="text-note font-medium text-text-2">
                Enabled
              </span>
              <Switch
                checked={!node.disabled}
                onCheckedChange={handleEnabledChange}
              />
            </div>

            {/* Separator */}
            <div className="h-px bg-line" />

            {/* Breakpoint toggle */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bug className="w-3.5 h-3.5 text-text-3" />
                <span className="text-note font-medium text-text-2">
                  Breakpoint
                </span>
              </div>
              <Switch
                checked={hasBreakpoint}
                onCheckedChange={handleBreakpointToggle}
              />
            </div>

            {/* Node type info */}
            <div className="h-px bg-line" />

            <div className="space-y-2">
              <p role="heading" aria-level={3} className="text-small font-semibold text-text-3">
                Node info
              </p>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-small text-text-3">Type</span>
                  <span className="text-small text-text font-mono">{node.type}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-small text-text-3">Category</span>
                  <span className="text-small text-text">{node.category}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-small text-text-3">Inputs</span>
                  <span className="text-small text-text">{definition?.inputs?.length ?? 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-small text-text-3">Outputs</span>
                  <span className="text-small text-text">{definition?.outputs?.length ?? 0}</span>
                </div>
              </div>
            </div>

            {/* Output Schema */}
            {definition?.outputSchema && definition.outputSchema.length > 0 && (
              <>
                <div className="h-px bg-line" />
                <div className="space-y-2">
                  <p role="heading" aria-level={3} className="text-small font-semibold text-text-3">
                    Output fields
                  </p>
                  <div className="space-y-1">
                    {definition.outputSchema.map((field) => (
                      <div
                        key={field.key}
                        className="flex items-start gap-2 px-2 py-1.5 rounded-check bg-hover"
                      >
                        <code className="text-small font-mono text-accent shrink-0 mt-0.5">
                          .{field.key}
                        </code>
                        <span className="text-small text-text-3 flex-1 leading-relaxed">
                          {field.description}
                        </span>
                        <span className="text-small text-text-3 shrink-0 mt-0.5">
                          {field.type}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="text-small text-text-3 italic">
                    Access via {'{{'}nodeId.key{'}}'}
                  </p>
                </div>
              </>
            )}

            {/* Node-type-specific Configuration */}
            <div className="h-px bg-line" />
            <div className="space-y-4">
              <p role="heading" aria-level={3} className="text-small font-semibold text-text-3">
                Configuration
              </p>
              <NodeConfigForm
                nodeType={node.type}
                config={node.config}
                onChange={updateConfig}
              />
            </div>

            {/* Advanced Options (retry, etc.) */}
            <AdvancedOptions
              label="Advanced options"
              config={node.config ?? {}}
              onChange={handleAdvancedConfigChange}
            />

            {/* Comment */}
            <div className="h-px bg-line" />
            <Textarea
              label="Comment"
              value={node.comment ?? ''}
              onChange={handleCommentChange}
              placeholder="Add a note about this node..."
              autoResize
              className="min-h-[48px]"
            />
          </div>

          {/* Footer - Delete button with confirmation */}
          <div className="px-4 py-3 border-t border-line shrink-0">
            {confirmDelete ? (
              <div className="space-y-2">
                <p className="text-small text-text-2 text-center">
                  Delete this node?
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="danger"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      handleDelete()
                      setConfirmDelete(false)
                    }}
                  >
                    Yes
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1"
                    onClick={() => setConfirmDelete(false)}
                  >
                    No
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="danger"
                size="sm"
                className="w-full"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete this step
              </Button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
