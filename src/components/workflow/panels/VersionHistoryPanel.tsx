// ---------------------------------------------------------------------------
// FrostDeck  -  VersionHistoryPanel  (workflow version history sidebar)
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { History, RotateCcw, Clock, X, ChevronDown, ChevronRight, Plus, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { transitions } from '@/design-system/animations'
import { useWorkflowStore } from '@/stores/workflowStore'
import { Button, IconButton } from '@/components/ui'
import type { WorkflowVersionFull, WorkflowVersionSummary } from '@/types/preload-api'
import type { WorkflowNode, WorkflowVariable } from '@/types/workflow.types'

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

interface VersionDiff {
  nodesAdded: WorkflowNode[]
  nodesRemoved: WorkflowNode[]
  variablesAdded: WorkflowVariable[]
  variablesRemoved: WorkflowVariable[]
}

function computeDiff(
  versionNodes: WorkflowNode[],
  versionVariables: WorkflowVariable[],
  currentNodes: WorkflowNode[],
  currentVariables: WorkflowVariable[],
): VersionDiff {
  const versionNodeIds = new Set(versionNodes.map((n) => n.id))
  const currentNodeIds = new Set(currentNodes.map((n) => n.id))
  const versionVarNames = new Set(versionVariables.map((v) => v.name))
  const currentVarNames = new Set(currentVariables.map((v) => v.name))

  return {
    nodesAdded: currentNodes.filter((n) => !versionNodeIds.has(n.id)),
    nodesRemoved: versionNodes.filter((n) => !currentNodeIds.has(n.id)),
    variablesAdded: currentVariables.filter((v) => !versionVarNames.has(v.name)),
    variablesRemoved: versionVariables.filter((v) => !currentVarNames.has(v.name)),
  }
}

// ---------------------------------------------------------------------------
// DiffPanel sub-component
// ---------------------------------------------------------------------------

interface DiffPanelProps {
  versionId: string
  currentNodes: WorkflowNode[]
  currentVariables: WorkflowVariable[]
}

function DiffPanel({ versionId, currentNodes, currentVariables }: DiffPanelProps) {
  const [diff, setDiff] = useState<VersionDiff | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setDiff(null)
    window.api?.workflows?.getVersion?.(versionId)
      .then((full: WorkflowVersionFull | null) => {
        if (cancelled || !full) return
        setDiff(computeDiff(full.nodes, full.variables, currentNodes, currentVariables))
      })
      .catch(() => {
        if (!cancelled) setDiff(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [versionId, currentNodes, currentVariables])

  if (loading) {
    return (
      <div className="px-3 py-2 text-small text-text-3">
        Loading diff...
      </div>
    )
  }

  if (!diff) {
    return (
      <div className="px-3 py-2 text-small text-text-3">
        Could not compute diff
      </div>
    )
  }

  const hasChanges =
    diff.nodesAdded.length > 0 ||
    diff.nodesRemoved.length > 0 ||
    diff.variablesAdded.length > 0 ||
    diff.variablesRemoved.length > 0

  if (!hasChanges) {
    return (
      <div className="px-3 py-2 text-small text-text-3 italic">
        No structural changes detected
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2 px-3 py-2">
      {/* Nodes section */}
      {(diff.nodesAdded.length > 0 || diff.nodesRemoved.length > 0) && (
        <div className="flex flex-col gap-1">
          <span className="text-small font-semibold text-text-3">
            Nodes
          </span>
          <div className="flex flex-wrap gap-1">
            {diff.nodesAdded.map((n) => (
              <span
                key={n.id}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-check text-small font-medium text-ok border border-edge"
              >
                <Plus className="w-2.5 h-2.5 shrink-0" />
                {n.label || n.type}
              </span>
            ))}
            {diff.nodesRemoved.map((n) => (
              <span
                key={n.id}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-check text-small font-medium text-danger border border-danger"
              >
                <Minus className="w-2.5 h-2.5 shrink-0" />
                {n.label || n.type}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Variables section */}
      {(diff.variablesAdded.length > 0 || diff.variablesRemoved.length > 0) && (
        <div className="flex flex-col gap-1">
          <span className="text-small font-semibold text-text-3">
            Variables
          </span>
          <div className="flex flex-wrap gap-1">
            {diff.variablesAdded.map((v) => (
              <span
                key={v.name}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-check text-small font-medium text-ok border border-edge"
              >
                <Plus className="w-2.5 h-2.5 shrink-0" />
                {v.name}
              </span>
            ))}
            {diff.variablesRemoved.map((v) => (
              <span
                key={v.name}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-check text-small font-medium text-danger border border-danger"
              >
                <Minus className="w-2.5 h-2.5 shrink-0" />
                {v.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface VersionHistoryPanelProps {
  isOpen: boolean
  onClose: () => void
}

export function VersionHistoryPanel({ isOpen, onClose }: VersionHistoryPanelProps) {
  const workflow = useWorkflowStore((s) => s.workflow)
  const loadWorkflow = useWorkflowStore((s) => s.loadWorkflow)
  const [versions, setVersions] = useState<WorkflowVersionSummary[]>([])
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null)

  const currentNodes = workflow?.nodes ?? []
  const currentVariables = workflow?.variables ?? []

  const loadVersions = useCallback(async () => {
    if (!workflow?.id) {
      setVersions([])
      return
    }

    try {
      setLoadError(null)
      const result = await window.api?.workflows?.getVersions?.(workflow.id, 30)
      setVersions(result ?? [])
    } catch (err) {
      console.error('Failed to load workflow versions:', err)
      setLoadError('Could not load version history')
      setVersions([])
    }
  }, [workflow?.id])

  useEffect(() => {
    if (isOpen) {
      loadVersions()
    }
  }, [isOpen, loadVersions])

  const handleRestore = useCallback(
    async (versionId: string) => {
      if (!workflow?.id) return

      setRestoringId(versionId)
      try {
        const restoredWorkflow = await window.api?.workflows?.restoreVersion?.(
          workflow.id,
          versionId,
        )

        if (restoredWorkflow) {
          loadWorkflow(restoredWorkflow)
        }

        await loadVersions()
      } catch (err) {
        console.error('Failed to restore version:', err)
      } finally {
        setRestoringId(null)
      }
    },
    [loadVersions, loadWorkflow, workflow?.id],
  )

  const handleVersionClick = useCallback((versionId: string) => {
    setSelectedVersionId((prev) => (prev === versionId ? null : versionId))
  }, [])

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="version-history-panel"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 280, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={transitions.fast}
          className={cn(
            'h-full flex flex-col shrink-0 overflow-hidden',
            'bg-frost',
            'border-l border-line',
          )}
        >
          {/* Header */}
          <div className="flex items-center gap-2 px-4 py-3 border-b border-line shrink-0">
            <History className="w-4 h-4 text-text-3" />
            <span className="flex-1 text-note font-semibold text-text">
              Version history
            </span>
            <IconButton size="sm" onClick={onClose} tooltip="Close panel">
              <X className="w-4 h-4" />
            </IconButton>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto">
            {loadError ? (
              <div className="flex flex-col items-center justify-center h-full text-center px-4">
                <History className="w-6 h-6 text-danger mb-2" />
                <p className="text-small text-text-2">
                  {loadError}
                </p>
              </div>
            ) : versions.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center px-4">
                <History className="w-6 h-6 text-text-3 mb-2" />
                <p className="text-small text-text-3">
                  No version history yet
                </p>
                <p className="text-small text-text-3 mt-0.5">
                  Structural workflow saves appear here automatically
                </p>
              </div>
            ) : (
              <div className="py-2">
                {versions.map((version, idx) => {
                  const isExpanded = selectedVersionId === version.id
                  return (
                    <div
                      key={version.id}
                      className={cn(
                        'border-b border-line last:border-b-0',
                        isExpanded && 'bg-hover',
                      )}
                    >
                      {/* Version row — clickable to expand diff */}
                      <div
                        className={cn(
                          'flex items-start gap-3 px-4 py-2.5 cursor-pointer',
                          'hover:bg-hover transition-colors duration-100',
                        )}
                        onClick={() => handleVersionClick(version.id)}
                      >
                        {/* Timeline dot */}
                        <div className="flex flex-col items-center pt-1 shrink-0">
                          <div
                            className={cn(
                              'w-2 h-2 rounded-full',
                              idx === 0
                                ? 'bg-accent'
                                : 'bg-press',
                            )}
                          />
                          {idx < versions.length - 1 && (
                            <div className="w-px flex-1 bg-hover mt-1" />
                          )}
                        </div>

                        {/* Version info */}
                        <div className="flex-1 min-w-0">
                          <p className="text-small font-medium text-text truncate">
                            {version.description || `Version ${version.versionNumber}`}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <Clock className="w-3 h-3 text-text-3" />
                            <span className="text-small text-text-3">
                              {relativeTime(version.savedAt)}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-text-3">
                            <span>
                              {version.nodeCount} node{version.nodeCount !== 1 ? 's' : ''}
                            </span>
                            <span>{version.edgeCount} edge{version.edgeCount !== 1 ? 's' : ''}</span>
                            <span>
                              {version.variableCount} variable{version.variableCount !== 1 ? 's' : ''}
                            </span>
                          </div>
                        </div>

                        {/* Expand chevron + Restore button */}
                        <div className="flex items-center gap-1 shrink-0">
                          {idx > 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="shrink-0 text-small"
                              disabled={restoringId === version.id}
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRestore(version.id)
                              }}
                            >
                              <RotateCcw className="w-3 h-3" />
                              {restoringId === version.id ? 'Restoring...' : 'Restore'}
                            </Button>
                          )}
                          {isExpanded ? (
                            <ChevronDown className="w-3 h-3 text-text-3" />
                          ) : (
                            <ChevronRight className="w-3 h-3 text-text-3" />
                          )}
                        </div>
                      </div>

                      {/* Diff panel — shown when expanded */}
                      {isExpanded && (
                        <div className="border-t border-line bg-hover">
                          <DiffPanel
                            versionId={version.id}
                            currentNodes={currentNodes}
                            currentVariables={currentVariables}
                          />
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default VersionHistoryPanel
