// ---------------------------------------------------------------------------
// FrostDeck  -  WorkflowToolbar  (top toolbar above canvas)
// ---------------------------------------------------------------------------

import { useCallback, useState, useRef, useEffect } from 'react'
import {
  Play,
  Pause,
  Square,
  SkipForward,
  Bug,
  LayoutGrid,
  Undo2,
  Redo2,
  List,
  Network,
  PanelLeftOpen,
  PanelLeftClose,
  Circle,
  ArrowLeft,
  History,
  Variable,
  Sparkles,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWorkflowStore } from '@/stores/workflowStore'
import { Button, IconButton, Slider } from '@/components/ui'
import { buildRecorderOverlay } from '@/lib/recorder-overlay'
import { AIWorkflowBuilder } from './AIWorkflowBuilder'

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface WorkflowToolbarProps {
  onBack?: () => void
  isVersionHistoryOpen?: boolean
  onToggleVersionHistory?: () => void
  isVariablesPanelOpen?: boolean
  onToggleVariablesPanel?: () => void
  onRunRequest?: () => void
}

export function WorkflowToolbar({
  onBack,
  isVersionHistoryOpen,
  onToggleVersionHistory,
  isVariablesPanelOpen,
  onToggleVariablesPanel,
  onRunRequest,
}: WorkflowToolbarProps) {
  const workflow = useWorkflowStore((s) => s.workflow)
  const viewMode = useWorkflowStore((s) => s.viewMode)
  const setViewMode = useWorkflowStore((s) => s.setViewMode)
  const executionState = useWorkflowStore((s) => s.executionState)
  const executionSpeed = useWorkflowStore((s) => s.executionSpeed)
  const setExecutionSpeed = useWorkflowStore((s) => s.setExecutionSpeed)
  const isPaletteOpen = useWorkflowStore((s) => s.isPaletteOpen)
  const togglePalette = useWorkflowStore((s) => s.togglePalette)
  const run = useWorkflowStore((s) => s.run)
  const pause = useWorkflowStore((s) => s.pause)
  const resume = useWorkflowStore((s) => s.resume)
  const stop = useWorkflowStore((s) => s.stop)
  const stepOver = useWorkflowStore((s) => s.stepOver)
  const undo = useWorkflowStore((s) => s.undo)
  const redo = useWorkflowStore((s) => s.redo)
  const canUndo = useWorkflowStore((s) => s.canUndo)
  const canRedo = useWorkflowStore((s) => s.canRedo)
  const loadRecordedNodes = useWorkflowStore((s) => s.loadRecordedNodes)

  const [isEditingName, setIsEditingName] = useState(false)
  const [editName, setEditName] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)
  const [showAIBuilder, setShowAIBuilder] = useState(false)

  // Recording state
  const [recorderState, setRecorderState] = useState<'idle' | 'recording' | 'paused'>('idle')
  const [recordingElapsed, setRecordingElapsed] = useState(0)
  const recordingStartRef = useRef<number>(0)
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const overlayPollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const isRecording = recorderState === 'recording'
  const isRecordingPaused = recorderState === 'paused'
  const isRecordingActive = isRecording || isRecordingPaused

  // Execution progress selectors
  const nodeStatuses = useWorkflowStore((s) => s.nodeStatuses)
  const totalNodes = useWorkflowStore((s) => s.workflow?.nodes?.filter((n) => n.category !== 'annotation').length ?? 0)
  const completedNodes = Object.values(nodeStatuses).filter(
    (s) => s === 'success' || s === 'error' || s === 'skipped'
  ).length
  const currentNodeLabel = useWorkflowStore((s) => {
    if (!s.currentNodeId || !s.workflow) return null
    return s.workflow.nodes.find((n) => n.id === s.currentNodeId)?.label ?? null
  })

  const isRunning = executionState === 'running'
  const isPaused = executionState === 'paused'
  const isDebugging = executionState === 'debugging'
  const isExecuting = isRunning || isPaused || isDebugging

  // Live execution timer
  const [elapsed, setElapsed] = useState(0)
  const elapsedRef = useRef(0)

  useEffect(() => {
    if (executionState !== 'running' && executionState !== 'paused') {
      setElapsed(0)
      elapsedRef.current = 0
      return
    }
    if (executionState === 'paused') return

    const start = Date.now() - elapsedRef.current * 1000
    const interval = setInterval(() => {
      const val = Math.floor((Date.now() - start) / 1000)
      elapsedRef.current = val
      setElapsed(val)
    }, 1000)
    return () => clearInterval(interval)
  }, [executionState])

  const formatTimer = (secs: number): string => {
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  // Start editing workflow name
  const startEditName = useCallback(() => {
    if (workflow) {
      setEditName(workflow.name)
      setIsEditingName(true)
    }
  }, [workflow])

  // Focus input when editing starts
  useEffect(() => {
    if (isEditingName && nameInputRef.current) {
      nameInputRef.current.focus()
      nameInputRef.current.select()
    }
  }, [isEditingName])

  // Handle play/pause
  const handlePlayPause = useCallback(() => {
    if (isRunning) {
      pause()
    } else if (isPaused || isDebugging) {
      resume()
    } else {
      if (onRunRequest) {
        onRunRequest()
      } else {
        run()
      }
    }
  }, [isRunning, isPaused, isDebugging, onRunRequest, pause, resume, run])

  const handleSpeedChange = useCallback(
    (value: number[]) => {
      setExecutionSpeed(value[0])
      window.api?.workflows?.setSpeed?.(value[0]).catch(console.error)
    },
    [setExecutionSpeed]
  )

  // Cleanup recording timers on unmount
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current)
      if (overlayPollRef.current) clearInterval(overlayPollRef.current)
    }
  }, [])

  // Keep a ref to stopRecording for the overlay listener effect
  const stopRecordingRef = useRef<() => Promise<void>>(() => Promise.resolve())

  // Check if recorder API is available
  const recorderAvailable = !!window.api?.recorder

  // Listen for overlay window commands (stop/pause/resume)
  useEffect(() => {
    if (!window.api?.recorder) return undefined
    try {
      const unsubStop = window.api.recorder.onOverlayStop(() => {
        stopRecordingRef.current()
      })
      const unsubPause = window.api.recorder.onOverlayPause(() => {
        setRecorderState('paused')
      })
      const unsubResume = window.api.recorder.onOverlayResume(() => {
        setRecorderState('recording')
      })
      return () => {
        unsubStop()
        unsubPause()
        unsubResume()
      }
    } catch (err) {
      console.error('Failed to set up recorder listeners:', err)
      return undefined
    }
  }, [])

  // -------------------------------------------------------------------------
  // Recording controls
  // -------------------------------------------------------------------------

  const startRecording = useCallback(async () => {
    if (!workflow || !window.api?.recorder) return
    try {
      // Start recording in the main process
      await window.api.recorder.start()
      setRecorderState('recording')
      recordingStartRef.current = Date.now()
      setRecordingElapsed(0)

      // Minimize main window and show overlay
      // NOTE: Timer runs in the overlay (not here) because the main window is
      // minimized during recording and backgroundThrottling pauses setInterval.
      // When recording stops and the main window is restored, we calculate
      // the final elapsed time from recordingStartRef.
      await window.api.recorder.minimizeMain()
      await window.api.recorder.showOverlay(buildRecorderOverlay())
    } catch (err) {
      console.error('Failed to start recording:', err)
      setRecorderState('idle')
    }
  }, [workflow])

  const stopRecording = useCallback(async () => {
    if (!window.api?.recorder) return undefined
    try {
      // Stop the recorder and get converted nodes
      const result = await window.api.recorder.stop()

      // Close the overlay and restore main window
      await window.api.recorder.closeOverlay()
      await window.api.recorder.restoreMain()

      // Clean up timers
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current)
        recordingTimerRef.current = null
      }
      if (overlayPollRef.current) {
        clearInterval(overlayPollRef.current)
        overlayPollRef.current = null
      }

      // Always compute duration from wall-clock time
      const duration = recordingStartRef.current > 0
        ? Date.now() - recordingStartRef.current
        : 0
      setRecordingElapsed(duration)

      setRecorderState('idle')

      // Load recorded nodes into the workflow
      if (result && result.nodes.length > 0) {
        loadRecordedNodes(result.nodes as Parameters<typeof loadRecordedNodes>[0], result.edges as Parameters<typeof loadRecordedNodes>[1])
      }

      // If raw events are available, save as a macro with guaranteed duration
      const events = (result as { rawEvents?: unknown } | null)?.rawEvents
      if (Array.isArray(events) && events.length > 0 && window.api?.macros?.create) {
        const now = new Date().toISOString()
        window.api.macros.create({
          id: `macro-${Date.now()}`,
          name: `Recording ${new Date().toLocaleTimeString()}`,
          description: '',
          eventsJson: JSON.stringify(events),
          eventCount: events.length,
          duration,
          tags: '',
          createdAt: now,
          updatedAt: now,
        } as unknown).catch(console.error)
      }
    } catch (err) {
      console.error('Failed to stop recording:', err)
      setRecorderState('idle')
    }
  }, [loadRecordedNodes])

  // Keep ref in sync so the overlay listener can call the latest version
  useEffect(() => {
    stopRecordingRef.current = stopRecording
  }, [stopRecording])

  const pauseRecording = useCallback(async () => {
    if (!window.api?.recorder) return undefined
    try {
      await window.api.recorder.pause()
      setRecorderState('paused')
    } catch (err) {
      console.error('Failed to pause recording:', err)
    }
  }, [])

  const resumeRecording = useCallback(async () => {
    if (!window.api?.recorder) return undefined
    try {
      await window.api.recorder.resume()
      setRecorderState('recording')
    } catch (err) {
      console.error('Failed to resume recording:', err)
    }
  }, [])

  // Format elapsed time
  const formatElapsed = (ms: number): string => {
    const totalSec = Math.floor(ms / 1000)
    const min = Math.floor(totalSec / 60)
    const sec = totalSec % 60
    return `${min}:${String(sec).padStart(2, '0')}`
  }

  // -------------------------------------------------------------------------
  // Undo / Redo keyboard shortcuts
  // -------------------------------------------------------------------------

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Skip when typing in an input/textarea
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return

      const isCtrlOrMeta = e.ctrlKey || e.metaKey

      const key = e.key.toLowerCase()
      if (isCtrlOrMeta && (key === 'y' || (e.shiftKey && key === 'z'))) {
        e.preventDefault()
        redo()
      } else if (isCtrlOrMeta && key === 'z') {
        e.preventDefault()
        undo()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [undo, redo])

  return (
    <div
      className={cn(
        'shrink-0 overflow-x-auto',
        'bg-frost',
        'border-b border-line'
      )}
    >
      <div role="toolbar" aria-label="Workflow toolbar" className="flex min-w-max items-center gap-1 py-2 pl-8 pr-3">
      {/* Back to workflows */}
      {onBack && (
        <>
          <button
            type="button"
            aria-label="Back to workflows"
            onClick={onBack}
            className="fr-button fr-button-quiet fr-button-small"
          >
            <ArrowLeft className="w-3 h-3" />
            Workflows
          </button>
          <div className="w-px h-5 bg-line mx-1" />
        </>
      )}

      {/* Palette toggle */}
      <IconButton
        size="sm"
        tooltip={isPaletteOpen ? 'Close palette' : 'Open palette'}
        onClick={togglePalette}
        aria-pressed={isPaletteOpen}
      >
        {isPaletteOpen ? (
          <PanelLeftClose className="w-4 h-4" />
        ) : (
          <PanelLeftOpen className="w-4 h-4" />
        )}
      </IconButton>

      {/* Separator */}
      <div className="w-px h-5 bg-line mx-1" />

      {/* View mode toggle */}
      <div className="fr-tabs">
        <button
          onClick={() => setViewMode('list')}
          aria-pressed={viewMode === 'list'}
          aria-label="List view"
          className="fr-tab flex min-h-[26px] items-center gap-1.5 px-2.5"
        >
          <List className="w-3 h-3" />
          List
        </button>
        <button
          onClick={() => setViewMode('canvas')}
          aria-pressed={viewMode === 'canvas'}
          aria-label="Canvas view"
          className="fr-tab flex min-h-[26px] items-center gap-1.5 px-2.5"
        >
          <Network className="w-3 h-3" />
          Canvas
        </button>
      </div>

      {/* Separator */}
      <div className="w-px h-5 bg-line mx-1" />

      {/* Workflow name (editable inline) */}
      <div className="flex-1 min-w-0 px-1">
        {isEditingName ? (
          <input
            ref={nameInputRef}
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={() => {
              if (editName.trim()) {
                useWorkflowStore.getState().updateWorkflowMeta({ name: editName })
              }
              setIsEditingName(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (editName.trim()) {
                  useWorkflowStore.getState().updateWorkflowMeta({ name: editName })
                }
                setIsEditingName(false)
              }
              if (e.key === 'Escape') {
                setIsEditingName(false)
              }
            }}
            className={cn(
              'w-full bg-transparent border-b border-control',
              'text-note font-semibold text-text',
              'py-0.5'
            )}
          />
        ) : (
          <button
            type="button"
            onClick={startEditName}
            aria-label={`Edit workflow name: ${workflow?.name ?? 'Untitled Workflow'}`}
            className="text-note font-semibold text-text hover:text-text truncate transition-colors"
          >
            {workflow?.name ?? 'Untitled Workflow'}
          </button>
        )}
      </div>

      {/* Record button / recording indicator */}
      {isRecordingActive ? (
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-small border border-danger">
          <div
            className="w-2 h-2 rounded-full bg-danger"
          />
          <span className="text-small font-mono tabular-nums text-danger min-w-[36px]">
            {formatElapsed(recordingElapsed)}
          </span>
          {isRecording ? (
            <IconButton
              size="sm"
              tooltip="Pause recording"
              onClick={pauseRecording}
              className="text-danger hover:text-danger hover:bg-hover"
            >
              <Pause className="w-3 h-3" />
            </IconButton>
          ) : (
            <IconButton
              size="sm"
              tooltip="Resume recording"
              onClick={resumeRecording}
              className="text-danger hover:text-danger hover:bg-hover"
            >
              <Play className="w-3 h-3" />
            </IconButton>
          )}
          <IconButton
            size="sm"
            tooltip="Stop recording"
            onClick={stopRecording}
            className="text-danger hover:text-danger hover:bg-hover"
          >
            <Square className="w-3 h-3" />
          </IconButton>
        </div>
      ) : (
        <IconButton
          size="sm"
          tooltip={recorderAvailable ? 'Record mouse and keys' : 'Recording is not available'}
          onClick={startRecording}
          disabled={isExecuting || !workflow || !recorderAvailable}
          className="text-danger hover:text-danger hover:bg-hover"
        >
          <Circle className="w-3.5 h-3.5 fill-current" />
        </IconButton>
      )}

      {/* Separator */}
      <div className="w-px h-5 bg-line mx-1" />

      {/* Execution controls */}
      <div className="flex items-center gap-0.5">
        {/* Run, pause, resume: the main button of this page */}
        <Button
          size="sm"
          variant={isRunning ? 'secondary' : 'primary'}
          onClick={handlePlayPause}
          disabled={isRecordingActive}
        >
          {isRunning ? <Pause className="fr-icon fr-icon-small" /> : <Play className="fr-icon fr-icon-small" />}
          {isRunning ? 'Pause' : isPaused ? 'Resume' : 'Run now'}
        </Button>

        {/* Stop */}
        <IconButton
          size="sm"
          tooltip="Stop"
          onClick={stop}
          disabled={!isExecuting}
        >
          <Square className="w-3.5 h-3.5" />
        </IconButton>

        {/* Debug controls (visible when debugging) */}
        {(isDebugging || isPaused) && (
          <>
            <div className="w-px h-4 bg-line mx-0.5" />
            <IconButton size="sm" tooltip="Step over" onClick={stepOver}>
              <SkipForward className="w-4 h-4" />
            </IconButton>
            <IconButton
              size="sm"
              tooltip="Toggle breakpoint"
              className="text-danger hover:text-danger"
              onClick={() => {
                const nodeId = useWorkflowStore.getState().selectedNodeId
                if (nodeId) {
                  useWorkflowStore.getState().toggleBreakpoint(nodeId)
                }
              }}
            >
              <Bug className="w-3.5 h-3.5" />
            </IconButton>
          </>
        )}
      </div>

      {/* Execution status info */}
      {isExecuting && (
        <>
          <div className="w-px h-5 bg-line mx-1" />
          <div className="flex items-center gap-2">
            {/* Timer */}
            <span className="text-small font-mono text-data min-w-[40px]">
              {formatTimer(elapsed)}
            </span>

            {/* Node progress */}
            <span className="text-small font-mono text-text-3">
              <span className="text-text-2">{completedNodes}</span>
               of {totalNodes} steps
            </span>

            {/* Current node label */}
            {currentNodeLabel && (
              <span className="flex items-center gap-1 text-small text-text max-w-[160px] truncate">
                <span className="status-pip bg-accent" />
                Running: {currentNodeLabel}
              </span>
            )}
          </div>
        </>
      )}

      {/* Separator */}
      <div className="w-px h-5 bg-line mx-1" />

      {/* Speed slider */}
      <div className="flex items-center gap-2 w-[96px]">
        <span className="text-small text-text-3 font-mono tabular-nums whitespace-nowrap">
          {executionSpeed}x
        </span>
        <Slider
          value={[executionSpeed]}
          onValueChange={handleSpeedChange}
          min={0.1}
          max={20}
          step={0.1}
          className="flex-1"
        />
      </div>

      {/* Separator */}
      <div className="w-px h-5 bg-line mx-1" />

      {/* Auto-layout */}
      <IconButton
        size="sm"
        tooltip="Auto layout"
        onClick={() => {
          const { workflow, updateNode } = useWorkflowStore.getState()
          if (!workflow) return
          const nodes = workflow.nodes
          const edges = workflow.edges
          if (nodes.length === 0) return

          // Build adjacency: find children of each node
          const childrenMap: Record<string, string[]> = {}
          const hasIncoming = new Set<string>()
          for (const edge of edges) {
            if (!childrenMap[edge.source]) childrenMap[edge.source] = []
            childrenMap[edge.source].push(edge.target)
            hasIncoming.add(edge.target)
          }

          // Find root nodes (no incoming edges)
          const roots = nodes.filter((n) => !hasIncoming.has(n.id))
          // If no roots found (cycle), just use first node
          if (roots.length === 0) roots.push(nodes[0])

          // BFS to assign depth levels
          const depthMap: Record<string, number> = {}
          const visited = new Set<string>()
          const queue: { id: string; depth: number }[] = roots.map((r) => ({ id: r.id, depth: 0 }))
          roots.forEach((r) => visited.add(r.id))

          while (queue.length > 0) {
            const { id, depth } = queue.shift()!
            depthMap[id] = Math.max(depthMap[id] ?? 0, depth)
            for (const childId of childrenMap[id] ?? []) {
              if (!visited.has(childId)) {
                visited.add(childId)
                queue.push({ id: childId, depth: depth + 1 })
              }
            }
          }

          // Assign orphan nodes (not reached by BFS) to depth 0
          for (const node of nodes) {
            if (!(node.id in depthMap)) {
              depthMap[node.id] = 0
            }
          }

          // Group nodes by depth
          const levels: Record<number, string[]> = {}
          let maxDepth = 0
          for (const [nodeId, depth] of Object.entries(depthMap)) {
            if (!levels[depth]) levels[depth] = []
            levels[depth].push(nodeId)
            if (depth > maxDepth) maxDepth = depth
          }

          // Position nodes: spread siblings horizontally, stack depths vertically
          const GAP_X = 280
          const GAP_Y = 150
          const positions: Record<string, { x: number; y: number }> = {}
          let globalMinX = Infinity
          let globalMaxX = -Infinity

          for (let d = 0; d <= maxDepth; d++) {
            const siblings = levels[d] ?? []
            const totalWidth = (siblings.length - 1) * GAP_X
            const startX = -totalWidth / 2
            siblings.forEach((nodeId, i) => {
              const x = startX + i * GAP_X
              positions[nodeId] = { x, y: d * GAP_Y }
              if (x < globalMinX) globalMinX = x
              if (x > globalMaxX) globalMaxX = x
            })
          }

          // Center the entire graph around (200, 100)
          const centerX = (globalMinX + globalMaxX) / 2
          const offsetX = 200 - centerX
          const offsetY = 100

          for (const node of nodes) {
            const pos = positions[node.id]
            if (pos) {
              updateNode(node.id, { position: { x: pos.x + offsetX, y: pos.y + offsetY } })
            }
          }

          // Fit view after layout
          setTimeout(() => window.dispatchEvent(new CustomEvent('frostdeck:fit-view')), 50)
        }}
      >
        <LayoutGrid className="w-3.5 h-3.5" />
      </IconButton>

      {/* Separator */}
      <div className="w-px h-5 bg-line mx-1" />

      {/* Undo/Redo */}
      <IconButton
        size="sm"
        tooltip="Undo"
        aria-keyshortcuts="Ctrl+Z"
        onClick={undo}
        disabled={!canUndo()}
      >
        <Undo2 className="w-3.5 h-3.5" />
      </IconButton>
      <IconButton
        size="sm"
        tooltip="Redo"
        aria-keyshortcuts="Ctrl+Shift+Z"
        onClick={redo}
        disabled={!canRedo()}
      >
        <Redo2 className="w-3.5 h-3.5" />
      </IconButton>

      {/* Separator */}
      <div className="w-px h-5 bg-line mx-1" />

      {/* Variables Panel */}
      <IconButton
        size="sm"
        tooltip={isVariablesPanelOpen ? 'Close variables' : 'Variables'}
        onClick={onToggleVariablesPanel}
        aria-pressed={isVariablesPanelOpen}
        className={cn(
          isVariablesPanelOpen && 'text-text',
        )}
      >
        <Variable className="w-3.5 h-3.5" />
      </IconButton>

      {/* Version History */}
      <IconButton
        size="sm"
        tooltip={isVersionHistoryOpen ? 'Close version history' : 'Version history'}
        onClick={onToggleVersionHistory}
        aria-pressed={isVersionHistoryOpen}
        className={cn(
          isVersionHistoryOpen && 'text-text',
        )}
      >
        <History className="w-3.5 h-3.5" />
      </IconButton>

      {/* Separator */}
      <div className="w-px h-5 bg-line mx-1" />

      {/* AI Workflow Builder */}
      <IconButton
        size="sm"
        tooltip="AI workflow builder"
        onClick={() => setShowAIBuilder(true)}
        className="text-text-2 hover:text-text-2 hover:bg-hover"
      >
        <Sparkles className="w-3.5 h-3.5" />
      </IconButton>
      </div>

      {/* AI Workflow Builder modal */}
      {showAIBuilder && <AIWorkflowBuilder onClose={() => setShowAIBuilder(false)} />}
    </div>
  )
}
