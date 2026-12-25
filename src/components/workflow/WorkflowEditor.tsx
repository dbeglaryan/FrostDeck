// ---------------------------------------------------------------------------
// FrostDeck  -  WorkflowEditor  (top-level workflow editor component)
// ---------------------------------------------------------------------------
//
// Layout:
//  +--[WorkflowToolbar]--------------------------------------+
//  | [NodePalette] | [WorkflowCanvas] | [NodeConfigPanel]    |
//  |               |                   | (slides in on select)|
//  +--[Tabs: Log | History | Timeline | Inspector]-----------+
//  +--[Bottom Panel Content]--------------------------------+
//  [KeyboardShortcutsOverlay] (floating)
// ---------------------------------------------------------------------------

import React, { useEffect, useState, useCallback, Suspense } from 'react'
import { AnimatePresence } from 'framer-motion'
import { cn } from '@/lib/utils'
import { useWorkflowStore } from '@/stores/workflowStore'

import { WorkflowToolbar } from '@/components/workflow/WorkflowToolbar'
import { WorkflowCanvas } from '@/components/workflow/WorkflowCanvas'
import { WorkflowStepListView } from '@/components/workflow/WorkflowStepListView'
import { NodePalette } from '@/components/workflow/panels/NodePalette'
import { NodeConfigPanel } from '@/components/workflow/panels/NodeConfigPanel'
import { ExecutionLogPanel } from '@/components/workflow/panels/ExecutionLogPanel'
import { BatchRunPanel } from '@/components/workflow/panels/BatchRunPanel'
import { isWorkflowTrusted, trustWorkflow, scanWorkflowThreats } from '@/components/workflow/WorkflowTrustDialog'

const WorkflowLinter = React.lazy(() => import('@/components/workflow/WorkflowLinter'))
const ExecutionHistoryPanel = React.lazy(() => import('@/components/workflow/panels/ExecutionHistoryPanel'))
const VersionHistoryPanel = React.lazy(() => import('@/components/workflow/panels/VersionHistoryPanel'))
const NodeInspectorPanel = React.lazy(() => import('@/components/workflow/panels/NodeInspectorPanel'))
const ExecutionTimelinePanel = React.lazy(() => import('@/components/workflow/panels/ExecutionTimelinePanel'))
const WorkflowVariablesPanel = React.lazy(() => import('@/components/workflow/panels/WorkflowVariablesPanel'))
const KeyboardShortcutsOverlay = React.lazy(() => import('@/components/workflow/KeyboardShortcutsOverlay'))
const WorkflowTrustDialog = React.lazy(() => import('@/components/workflow/WorkflowTrustDialog'))

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

type BottomTab = 'log' | 'history' | 'timeline' | 'inspector' | 'lint'

interface WorkflowEditorProps {
  onBack?: () => void
}

export function WorkflowEditor({ onBack }: WorkflowEditorProps) {
  const workflow = useWorkflowStore((s) => s.workflow)
  const viewMode = useWorkflowStore((s) => s.viewMode)
  const [bottomTab, setBottomTab] = useState<BottomTab>('log')
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const [isVersionHistoryOpen, setIsVersionHistoryOpen] = useState(false)
  const [isInspectorOpen, setIsInspectorOpen] = useState(false)
  const [isVariablesPanelOpen, setIsVariablesPanelOpen] = useState(false)
  const [isBatchPanelOpen, setIsBatchPanelOpen] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [showTrustDialog, setShowTrustDialog] = useState(false)

  // Run workflow with trust check
  const runWithTrustCheck = useCallback(() => {
    const state = useWorkflowStore.getState()
    const wf = state.workflow
    if (!wf) return

    // Check if workflow has dangerous nodes and isn't trusted yet
    const threats = scanWorkflowThreats(wf.nodes)
    const hasDangerousNodes = threats.some(t => t.level === 'critical')

    if (hasDangerousNodes && !isWorkflowTrusted(wf.id)) {
      setShowTrustDialog(true)
      return
    }

    state.run()
  }, [])

  // Initialize execution listener so UI receives node status updates from main process
  useEffect(() => {
    const unsubscribe = useWorkflowStore.getState().initExecutionListener()
    return () => { unsubscribe() }
  }, [])

  useEffect(() => {
    const handler = () => {
      runWithTrustCheck()
    }

    window.addEventListener('frostdeck:request-run-workflow', handler)
    return () => window.removeEventListener('frostdeck:request-run-workflow', handler)
  }, [runWithTrustCheck])

  // Global keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Don't trigger when typing in inputs
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return
      // Space presses the button or the choice that has the focus. It must not run the workflow then.
      if (e.key === ' ' && target.closest('button, a, select, [role="dialog"], [role^="menu"], [role="option"], [role="tab"], [role="switch"], [role="checkbox"], [role="slider"]')) return

      if (e.key === '?') {
        e.preventDefault()
        setShowShortcuts((prev) => !prev)
      }
      if (e.key === ' ' && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        const state = useWorkflowStore.getState()
        if (state.executionState === 'idle') {
          runWithTrustCheck()
        } else if (state.executionState === 'running') {
          state.pause()
        } else if (state.executionState === 'paused') {
          state.resume()
        }
      }
      if (e.key === 'Escape' && !showShortcuts) {
        const state = useWorkflowStore.getState()
        if (state.executionState !== 'idle') {
          state.stop()
        }
      }
      if (e.key === 'F5') {
        e.preventDefault()
        // Test run selected node
        const state = useWorkflowStore.getState()
        if (state.selectedNodeId) {
          window.api?.workflows?.testNode?.(state.workflow?.id ?? '', state.selectedNodeId)
        }
      }
      if (e.key === 'F9') {
        e.preventDefault()
        const state = useWorkflowStore.getState()
        if (state.selectedNodeId) {
          state.toggleBreakpoint(state.selectedNodeId)
        }
      }
      if (e.key === 'F10') {
        e.preventDefault()
        useWorkflowStore.getState().stepOver()
      }
      if (e.key === 'f' && !e.ctrlKey) {
        e.preventDefault()
        window.dispatchEvent(new Event('frostdeck:fit-view'))
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [showShortcuts])

  const TABS: { id: BottomTab; label: string }[] = [
    { id: 'log', label: 'Execution log' },
    { id: 'history', label: 'History' },
    { id: 'timeline', label: 'Timeline' },
    { id: 'inspector', label: 'Inspector' },
    { id: 'lint', label: 'Lint' },
  ]

  return (
    <div className="flex flex-col h-full w-full overflow-hidden">
      {/* Toolbar */}
      <WorkflowToolbar
        onBack={onBack}
        isVersionHistoryOpen={isVersionHistoryOpen}
        onToggleVersionHistory={() => setIsVersionHistoryOpen((prev) => !prev)}
        isVariablesPanelOpen={isVariablesPanelOpen}
        onToggleVariablesPanel={() => setIsVariablesPanelOpen((prev) => !prev)}
        onRunRequest={runWithTrustCheck}
      />

      {/* Main content area */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left: Node Palette */}
        <AnimatePresence initial={false}>
          <NodePalette />
        </AnimatePresence>

        {/* Center: Canvas or List view */}
        <div className="flex-1 min-w-0 relative">
          {viewMode === 'canvas' ? (
            <WorkflowCanvas />
          ) : (
            <WorkflowStepListView />
          )}
        </div>

        {/* Right: Config Panel */}
        <NodeConfigPanel />

        {/* Right: Variables Panel */}
        <Suspense fallback={<div className="w-0" />}>
          <WorkflowVariablesPanel
            isOpen={isVariablesPanelOpen}
            onClose={() => setIsVariablesPanelOpen(false)}
          />
        </Suspense>

        {/* Right: Version History Panel */}
        <Suspense fallback={<div className="w-0" />}>
          <VersionHistoryPanel
            isOpen={isVersionHistoryOpen}
            onClose={() => setIsVersionHistoryOpen(false)}
          />
        </Suspense>

        {/* Right: Batch Run Panel */}
        <AnimatePresence>
          {isBatchPanelOpen && workflow && (
            <BatchRunPanel
              workflowId={workflow.id}
              onClose={() => setIsBatchPanelOpen(false)}
            />
          )}
        </AnimatePresence>
      </div>

      {/* Bottom panel tab switcher */}
      <div className="flex items-center shrink-0 border-t border-line bg-frost">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setBottomTab(tab.id)
              if (tab.id === 'history') setIsHistoryOpen(true)
              if (tab.id === 'inspector') setIsInspectorOpen(true)
            }}
            className={cn(
              'px-4 py-1 text-small font-semibold transition-colors',
              bottomTab === tab.id
                ? 'text-text border-b-2 border-accent'
                : 'text-text-3 hover:text-text-2',
            )}
          >
            {tab.label}
          </button>
        ))}

        {/* Batch Run toggle */}
        <div className="ml-auto flex items-center gap-2 pr-3">
          <button
            onClick={() => setIsBatchPanelOpen((prev) => !prev)}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 rounded-check text-small font-semibold transition-colors',
              isBatchPanelOpen
                ? 'text-text bg-clear'
                : 'text-text-3 hover:text-text-2',
            )}
          >
            Run for many rows
          </button>
          <span className="text-small text-text-3">
            Press <kbd className="fr-key mx-0.5">?</kbd> for shortcuts
          </span>
        </div>
      </div>

      {/* Bottom: Panel Content */}
      {bottomTab === 'log' && <ExecutionLogPanel />}
      {bottomTab === 'history' && (
        <Suspense fallback={<div className="h-8 shrink-0" />}>
          <ExecutionHistoryPanel
            isOpen={isHistoryOpen}
            onToggle={() => setIsHistoryOpen((prev) => !prev)}
          />
        </Suspense>
      )}
      {bottomTab === 'timeline' && (
        <div className="h-[200px] shrink-0 border-t border-line">
          <Suspense fallback={<div className="h-full" />}>
            <ExecutionTimelinePanel />
          </Suspense>
        </div>
      )}
      {bottomTab === 'inspector' && (
        <Suspense fallback={<div className="h-8 shrink-0" />}>
          <NodeInspectorPanel
            isOpen={isInspectorOpen}
            onClose={() => setIsInspectorOpen(false)}
          />
        </Suspense>
      )}
      {bottomTab === 'lint' && (
        <div className="h-[240px] shrink-0 border-t border-line">
          <Suspense fallback={<div className="h-full" />}>
            <WorkflowLinter
              className="h-full rounded-none border-0 bg-frost"
              defaultCollapsed={false}
            />
          </Suspense>
        </div>
      )}

      {/* Keyboard Shortcuts Overlay */}
      <Suspense fallback={null}>
        <KeyboardShortcutsOverlay
          open={showShortcuts}
          onClose={() => setShowShortcuts(false)}
        />
      </Suspense>

      {/* Workflow Trust Dialog */}
      {workflow && (
        <Suspense fallback={null}>
          <WorkflowTrustDialog
            workflow={workflow}
            open={showTrustDialog}
            onCancel={() => setShowTrustDialog(false)}
            onTrust={() => {
              setShowTrustDialog(false)
              trustWorkflow(workflow.id)
              useWorkflowStore.getState().run()
            }}
          />
        </Suspense>
      )}
    </div>
  )
}
