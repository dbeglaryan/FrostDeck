// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Editor Store  (with undo / redo)
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { nanoid } from 'nanoid'
import type {
  Workflow,
  WorkflowNode,
  WorkflowEdge,
  WorkflowNodeStatus,
  WorkflowNodeCategory,
  ExecutionLogEntry,
} from '@/types/workflow.types'
import { persistOrNotify } from '@/lib/persist-error'
import {
  diffWorkflowFields,
  forgetWorkflow,
  markWorkflowSaved,
} from '@/lib/workflow-diff-save'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type ExecutionState = 'idle' | 'running' | 'paused' | 'debugging'

/** Lightweight snapshot for undo / redo (only nodes, edges, variables) */
interface WorkflowSnapshot {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  variables: Workflow['variables']
}

interface WorkflowStoreState {
  workflow: Workflow | null
  viewMode: 'list' | 'canvas'
  selectedNodeId: string | null
  isPaletteOpen: boolean
  isLogPanelOpen: boolean

  // Execution
  executionState: ExecutionState
  executionLog: ExecutionLogEntry[]
  nodeStatuses: Record<string, WorkflowNodeStatus>
  currentNodeId: string | null
  breakpoints: string[]
  executionSpeed: number

  // Data pinning  (nodeId -> pinned output data)
  pinnedOutputs: Record<string, unknown>

  // Undo / redo
  _undoStack: WorkflowSnapshot[]
  _redoStack: WorkflowSnapshot[]
}

interface WorkflowStoreActions {
  // Workflow lifecycle
  loadWorkflow: (workflow: Workflow) => void
  unloadWorkflow: () => void

  // View
  setViewMode: (mode: 'list' | 'canvas') => void
  selectNode: (id: string | null) => void
  togglePalette: () => void
  toggleLogPanel: () => void

  // Node CRUD
  addNode: (data: {
    type: string
    category: WorkflowNodeCategory
    label: string
    description?: string
    position?: { x: number; y: number }
    config?: Record<string, unknown>
  }) => WorkflowNode | null
  updateNode: (id: string, updates: Partial<Omit<WorkflowNode, 'id'>>) => void
  deleteNode: (id: string) => void

  // Edge CRUD
  addEdge: (data: Omit<WorkflowEdge, 'id'>) => WorkflowEdge | null
  updateEdge: (id: string, updates: Partial<Omit<WorkflowEdge, 'id'>>) => void
  deleteEdge: (id: string) => void

  // Execution control
  run: () => void
  pause: () => void
  resume: () => void
  stop: () => void
  stepOver: () => void
  runWorkflow: () => Promise<void>
  pauseWorkflow: () => Promise<void>
  resumeWorkflow: () => Promise<void>
  stopWorkflow: () => Promise<void>
  stepOverWorkflow: () => Promise<void>
  initExecutionListener: () => () => void
  setExecutionSpeed: (speed: number) => void
  setNodeStatus: (nodeId: string, status: WorkflowNodeStatus) => void
  setCurrentNodeId: (id: string | null) => void
  addExecutionLogEntry: (entry: ExecutionLogEntry) => void
  clearExecutionLog: () => void

  // Breakpoints
  toggleBreakpoint: (nodeId: string) => void
  clearBreakpoints: () => void

  // Workflow metadata
  updateWorkflowMeta: (meta: { name?: string; description?: string }) => void
  setWorkflowVariables: (variables: Workflow['variables']) => void

  // Data pinning
  pinOutput: (nodeId: string, data: unknown) => void
  unpinOutput: (nodeId: string) => void
  clearPinnedOutputs: () => void

  // Sticky notes
  addStickyNote: (position: { x: number; y: number }) => WorkflowNode | null

  // Macro recorder
  loadRecordedNodes: (
    nodes: WorkflowNode[],
    edges: WorkflowEdge[],
  ) => void

  // Undo / redo
  pushSnapshot: () => void
  undo: () => void
  redo: () => void
  canUndo: () => boolean
  canRedo: () => boolean
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const MAX_UNDO = 25

// ---------------------------------------------------------------------------
// Debounced auto-save
// ---------------------------------------------------------------------------

let saveTimer: ReturnType<typeof setTimeout> | null = null

function debouncedSave(): void {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    const workflow = useWorkflowStore.getState().workflow
    if (!workflow || !window.api?.workflows?.update) return

    // Compute the diff against the last-saved snapshot. Returns null when
    // nothing has changed since the previous save — common case for keystroke
    // bursts that all collapse into the same final state, or for navigations
    // that fire saves with no actual edits between them.
    const diff = diffWorkflowFields(workflow)
    if (!diff) return

    persistOrNotify(
      window.api.workflows.update(workflow.id, diff).catch((err: unknown) => {
        // On failure, drop the cached snapshot so the next save retries
        // with the full state instead of a stale diff.
        forgetWorkflow(workflow.id)
        throw err
      }),
      'Failed to save workflow',
    )
  }, 1000)
}

function takeSnapshot(wf: Workflow): WorkflowSnapshot {
  return {
    nodes: wf.nodes.map((n) => ({ ...n, config: { ...n.config }, position: { ...n.position } })),
    edges: wf.edges.map((e) => ({ ...e })),
    variables: wf.variables.map((variable) => ({ ...variable })),
  }
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useWorkflowStore = create<WorkflowStoreState & WorkflowStoreActions>()(
  immer((set, get) => ({
    // -- State --
    workflow: null,
    viewMode: 'list',
    selectedNodeId: null,
    isPaletteOpen: false,
    isLogPanelOpen: false,

    executionState: 'idle',
    executionLog: [],
    nodeStatuses: {},
    currentNodeId: null,
    breakpoints: [],
    executionSpeed: 1,

    pinnedOutputs: {},

    _undoStack: [],
    _redoStack: [],

    // -----------------------------------------------------------------------
    // Workflow lifecycle
    // -----------------------------------------------------------------------

    loadWorkflow: (workflow) => {
      // Flush any pending save from a previously loaded workflow
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
      // Seed the diff cache with the loaded state so the first edit only
      // sends the field that actually changed (instead of re-sending the
      // entire workflow on the first save after load).
      markWorkflowSaved(workflow)
      set((s) => {
        s.workflow = workflow
        s.viewMode = workflow.defaultView
        s.selectedNodeId = null
        s.executionState = 'idle'
        s.executionLog = []
        s.nodeStatuses = {}
        s.currentNodeId = null
        s.breakpoints = workflow.nodes.filter((n) => n.breakpoint).map((n) => n.id)
        s.pinnedOutputs = {}
        s._undoStack = []
        s._redoStack = []
      })
    },

    unloadWorkflow: () => {
      // Cancel any pending debounced save
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
      set((s) => {
        s.workflow = null
        s.selectedNodeId = null
        s.executionState = 'idle'
        s.executionLog = []
        s.nodeStatuses = {}
        s.currentNodeId = null
        s.breakpoints = []
        s.pinnedOutputs = {}
        s._undoStack = []
        s._redoStack = []
      })
    },

    // -----------------------------------------------------------------------
    // View
    // -----------------------------------------------------------------------

    setViewMode: (mode) =>
      set((s) => {
        s.viewMode = mode
      }),

    selectNode: (id) =>
      set((s) => {
        s.selectedNodeId = id
      }),

    togglePalette: () =>
      set((s) => {
        s.isPaletteOpen = !s.isPaletteOpen
      }),

    toggleLogPanel: () =>
      set((s) => {
        s.isLogPanelOpen = !s.isLogPanelOpen
      }),

    // -----------------------------------------------------------------------
    // Node CRUD
    // -----------------------------------------------------------------------

    addNode: (data) => {
      const wf = get().workflow
      if (!wf) return null

      const node: WorkflowNode = {
        id: nanoid(10),
        type: data.type,
        category: data.category,
        label: data.label,
        description: data.description ?? '',
        config: data.config ?? {},
        position: data.position ?? { x: 100, y: 100 },
        collapsed: false,
        disabled: false,
        breakpoint: false,
      }

      get().pushSnapshot()
      set((s) => {
        s.workflow!.nodes.push(node)
        s.workflow!.updatedAt = new Date().toISOString()
      })
      debouncedSave()
      return node
    },

    updateNode: (id, updates) => {
      // Only push snapshot for non-position/dimension changes (position snapshots
      // are handled by onNodeDragStop to avoid undo spam during dragging)
      const isPositionOnly = Object.keys(updates).every(
        (k) => k === 'position' || k === 'measured'
      )
      if (!isPositionOnly) {
        get().pushSnapshot()
      }
      set((s) => {
        if (!s.workflow) return
        const node = s.workflow.nodes.find((n) => n.id === id)
        if (node) {
          Object.assign(node, updates)
          s.workflow.updatedAt = new Date().toISOString()
        }
      })
      debouncedSave()
    },

    deleteNode: (id) => {
      get().pushSnapshot()
      set((s) => {
        if (!s.workflow) return
        s.workflow.nodes = s.workflow.nodes.filter((n) => n.id !== id)
        // Also remove connected edges
        s.workflow.edges = s.workflow.edges.filter(
          (e) => e.source !== id && e.target !== id
        )
        s.workflow.updatedAt = new Date().toISOString()
        if (s.selectedNodeId === id) s.selectedNodeId = null
      })
      debouncedSave()
    },

    // -----------------------------------------------------------------------
    // Edge CRUD
    // -----------------------------------------------------------------------

    addEdge: (data) => {
      const wf = get().workflow
      if (!wf) return null

      const edge: WorkflowEdge = { ...data, id: nanoid(10), type: data.type || 'workflow' } as WorkflowEdge

      get().pushSnapshot()
      set((s) => {
        s.workflow!.edges.push(edge)
        s.workflow!.updatedAt = new Date().toISOString()
      })
      debouncedSave()
      return edge
    },

    updateEdge: (id, updates) => {
      get().pushSnapshot()
      set((s) => {
        if (!s.workflow) return
        const edge = s.workflow.edges.find((e) => e.id === id)
        if (edge) {
          Object.assign(edge, updates)
          s.workflow.updatedAt = new Date().toISOString()
        }
      })
      debouncedSave()
    },

    deleteEdge: (id) => {
      get().pushSnapshot()
      set((s) => {
        if (!s.workflow) return
        s.workflow.edges = s.workflow.edges.filter((e) => e.id !== id)
        s.workflow.updatedAt = new Date().toISOString()
      })
      debouncedSave()
    },

    // -----------------------------------------------------------------------
    // Execution (local state setters)
    // -----------------------------------------------------------------------

    run: () => {
      get().runWorkflow()
    },

    pause: () => {
      set((s) => {
        if (s.executionState === 'running') {
          s.executionState = 'paused'
        }
      })
      window.api?.workflows?.pause?.().catch(console.error)
    },

    resume: () => {
      set((s) => {
        if (s.executionState === 'paused' || s.executionState === 'debugging') {
          s.executionState = 'running'
        }
      })
      window.api?.workflows?.resume?.().catch(console.error)
    },

    stop: () => {
      set((s) => {
        s.executionState = 'idle'
        s.currentNodeId = null
      })
      window.api?.workflows?.stop?.().catch(console.error)
    },

    stepOver: () => {
      set((s) => {
        s.executionState = 'debugging'
      })
      window.api?.workflows?.stepOver?.().catch(console.error)
    },

    // -----------------------------------------------------------------------
    // Execution (IPC-wired actions)
    // -----------------------------------------------------------------------

    runWorkflow: async () => {
      const wf = get().workflow
      if (!wf) return
      // Prevent double-execution
      if (get().executionState === 'running') return

      // Reset UI state
      set((s) => {
        s.executionState = 'running'
        s.executionLog = []
        s.nodeStatuses = {}
        s.currentNodeId = null
      })

      try {
        // Force-save workflow to DB before executing (main process loads from DB by ID)
        // Pass actual objects - the repo handles JSON.stringify internally
        const saveData = {
          name: wf.name || 'Untitled Workflow',
          description: wf.description || '',
          nodes: wf.nodes,
          edges: wf.edges,
          variables: wf.variables || [],
          viewport: wf.viewport || { x: 0, y: 0, zoom: 1 },
          errorHandling: wf.errorHandling || 'stop',
          icon: wf.icon || { type: 'lucide', value: 'Workflow' },
          tags: wf.tags || [],
          defaultView: wf.defaultView || 'canvas',
          maxRetries: wf.maxRetries ?? 0,
          timeoutMs: wf.timeoutMs,
        }

        if (import.meta.env.DEV) console.log('[FrostDeck] Saving workflow before execute. ID:', wf.id, 'Nodes:', wf.nodes.length)
        // Use create (INSERT OR REPLACE) to upsert - always works whether workflow exists or not
        await window.api.workflows.create({
          ...wf,
          ...saveData,
          createdAt: wf.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          runCount: wf.runCount ?? 0,
        })
        if (import.meta.env.DEV) console.log('[FrostDeck] Workflow saved to DB')

        await window.api.workflows.execute(wf.id)
      } catch (err) {
        console.error('Failed to start workflow execution:', err)
        set((s) => {
          s.executionState = 'idle'
        })
      }
    },

    pauseWorkflow: async () => {
      try {
        await window.api.workflows.pause()
        set((s) => {
          s.executionState = 'paused'
        })
      } catch (err) {
        console.error('Failed to pause workflow:', err)
      }
    },

    resumeWorkflow: async () => {
      try {
        await window.api.workflows.resume()
        set((s) => {
          s.executionState = 'running'
        })
      } catch (err) {
        console.error('Failed to resume workflow:', err)
      }
    },

    stopWorkflow: async () => {
      try {
        await window.api.workflows.stop()
        set((s) => {
          s.executionState = 'idle'
          s.currentNodeId = null
        })
      } catch (err) {
        console.error('Failed to stop workflow:', err)
      }
    },

    stepOverWorkflow: async () => {
      try {
        await window.api.workflows.stepOver()
        set((s) => {
          s.executionState = 'debugging'
        })
      } catch (err) {
        console.error('Failed to step over:', err)
      }
    },

    /**
     * Subscribe to IPC events from the main process workflow runner.
     * Call once on app init. Returns an unsubscribe function.
     */
    initExecutionListener: () => {
      // Listen for per-node status updates
      const unsubNodeStatus = window.api.workflows.onNodeStatus(
        (data: unknown) => {
          const event = data as {
            workflowId?: string
            nodeId: string
            status: WorkflowNodeStatus
            duration: number
            output?: string
            error?: string
          }

          // A schedule or a webhook can run another workflow while this one is open.
          if (event.workflowId && event.workflowId !== get().workflow?.id) return

          set((s) => {
            // Update node status map
            s.nodeStatuses[event.nodeId] = event.status

            // Track the currently-executing node
            if (event.status === 'running') {
              s.currentNodeId = event.nodeId
            }

            // When a node is paused, reflect that in the execution state
            if (event.status === 'paused') {
              s.executionState = 'paused'
            }
          })

          // Build a log entry for terminal statuses
          if (
            event.status === 'success' ||
            event.status === 'error' ||
            event.status === 'skipped'
          ) {
            const wf = get().workflow
            const node = wf?.nodes.find((n) => n.id === event.nodeId)

            if (node) {
              get().addExecutionLogEntry({
                nodeId: event.nodeId,
                nodeLabel: node.label,
                nodeType: node.type,
                status: event.status,
                startedAt: new Date().toISOString(),
                duration: event.duration,
                timestamp: Date.now(),
                output: event.output,
                error: event.error,
              })
            }
          }
        },
      )

      // Listen for execution completion
      const unsubComplete = window.api.workflows.onExecutionComplete(
        (data: unknown) => {
          const event = data as {
            workflowId?: string
            status: 'success' | 'error' | 'cancelled'
            duration: number
            error?: string
          }
          if (event.workflowId && event.workflowId !== get().workflow?.id) return

          set((s) => {
            s.executionState = 'idle'
            s.currentNodeId = null
          })

          // Add final log entry
          get().addExecutionLogEntry({
            nodeId: '_system',
            nodeLabel:
              event.status === 'success'
                ? '\u2713 Workflow Completed'
                : event.status === 'cancelled' ? 'Workflow stopped' : '\u2717 Workflow Failed',
            nodeType: 'system',
            status: event.status === 'cancelled' ? 'skipped' : event.status,
            startedAt: new Date().toISOString(),
            duration: event.duration,
            timestamp: Date.now(),
            output:
              event.status === 'success'
                ? `Completed in ${(event.duration / 1000).toFixed(1)}s`
                : undefined,
            error: event.error,
          })
        },
      )

      return () => {
        unsubNodeStatus()
        unsubComplete()
      }
    },

    setExecutionSpeed: (speed) =>
      set((s) => {
        s.executionSpeed = speed
      }),

    setNodeStatus: (nodeId, status) =>
      set((s) => {
        s.nodeStatuses[nodeId] = status
      }),

    setCurrentNodeId: (id) =>
      set((s) => {
        s.currentNodeId = id
      }),

    addExecutionLogEntry: (entry) =>
      set((s) => {
        s.executionLog.push(entry)
        // Memory: cap execution log to prevent unbounded growth
        if (s.executionLog.length > 200) {
          s.executionLog = s.executionLog.slice(-200)
        }
      }),

    clearExecutionLog: () =>
      set((s) => {
        s.executionLog = []
      }),

    // -----------------------------------------------------------------------
    // Breakpoints
    // -----------------------------------------------------------------------

    toggleBreakpoint: (nodeId) =>
      set((s) => {
        const idx = s.breakpoints.indexOf(nodeId)
        if (idx === -1) {
          s.breakpoints.push(nodeId)
        } else {
          s.breakpoints.splice(idx, 1)
        }
        // Sync to workflow node
        if (s.workflow) {
          const node = s.workflow.nodes.find((n) => n.id === nodeId)
          if (node) node.breakpoint = idx === -1
        }
      }),

    clearBreakpoints: () =>
      set((s) => {
        s.breakpoints = []
        if (s.workflow) {
          for (const node of s.workflow.nodes) {
            node.breakpoint = false
          }
        }
      }),

    // -----------------------------------------------------------------------
    // Workflow Metadata
    // -----------------------------------------------------------------------

    updateWorkflowMeta: (meta: { name?: string; description?: string }) => {
      set((s) => {
        if (s.workflow) {
          if (meta.name !== undefined) s.workflow.name = meta.name
          if (meta.description !== undefined) s.workflow.description = meta.description
          s.workflow.updatedAt = new Date().toISOString()
        }
      })
      debouncedSave()
    },

    setWorkflowVariables: (variables) => {
      get().pushSnapshot()
      set((s) => {
        if (!s.workflow) return
        s.workflow.variables = variables.map((variable) => ({ ...variable }))
        s.workflow.updatedAt = new Date().toISOString()
      })
      debouncedSave()
    },

    // -----------------------------------------------------------------------
    // Data Pinning
    // -----------------------------------------------------------------------

    pinOutput: (nodeId, data) =>
      set((s) => {
        // Cap pinned outputs at 50 entries to prevent unbounded memory growth
        const keys = Object.keys(s.pinnedOutputs)
        if (keys.length >= 50 && !(nodeId in s.pinnedOutputs)) {
          delete s.pinnedOutputs[keys[0]]
        }
        s.pinnedOutputs[nodeId] = data
      }),

    unpinOutput: (nodeId) =>
      set((s) => {
        delete s.pinnedOutputs[nodeId]
      }),

    clearPinnedOutputs: () =>
      set((s) => {
        s.pinnedOutputs = {}
      }),

    // -----------------------------------------------------------------------
    // Sticky Notes
    // -----------------------------------------------------------------------

    addStickyNote: (position) => {
      const wf = get().workflow
      if (!wf) return null

      return get().addNode({
        type: 'sticky-note',
        category: 'annotation',
        label: 'Sticky Note',
        description: '',
        position,
        config: { text: '', noteColor: 'yellow', noteWidth: 200, noteHeight: 150 },
      })
    },

    // -----------------------------------------------------------------------
    // Macro Recorder
    // -----------------------------------------------------------------------

    loadRecordedNodes: (newNodes, newEdges) => {
      set((s) => {
        if (!s.workflow) return

        // Take a snapshot for undo before modifying
        s._undoStack.push(takeSnapshot(s.workflow))
        if (s._undoStack.length > MAX_UNDO) s._undoStack.shift()
        s._redoStack = []

        // Calculate Y offset: place new nodes below existing ones
        let maxY = 0
        for (const node of s.workflow.nodes) {
          const nodeBottom = node.position.y + (node.measured?.height ?? 80)
          if (nodeBottom > maxY) maxY = nodeBottom
        }
        const yOffset = maxY > 0 ? maxY + 60 : 0

        // Offset all new node positions
        const offsetNodes = newNodes.map((n) => ({
          ...n,
          position: { x: n.position.x, y: n.position.y + yOffset },
        }))

        // Ensure recorded edges default to 'workflow' type
        const typedEdges = newEdges.map((e) => ({
          ...e,
          type: e.type || 'workflow',
        }))

        // Add the new nodes and edges to the workflow
        s.workflow.nodes.push(...offsetNodes)
        s.workflow.edges.push(...typedEdges)
        s.workflow.updatedAt = new Date().toISOString()
      })

      // Flush save immediately — the 1s debounce causes data loss if the
      // user navigates away before it fires. Use the diff so we only send
      // the fields that actually changed (typically just `nodes` + `edges`).
      const workflow = useWorkflowStore.getState().workflow
      if (workflow && window.api?.workflows?.update) {
        const diff = diffWorkflowFields(workflow)
        if (diff) {
          persistOrNotify(
            window.api.workflows.update(workflow.id, diff).catch((err: unknown) => {
              forgetWorkflow(workflow.id)
              throw err
            }),
            'Failed to save recorded nodes',
          )
        }
      }
    },

    // -----------------------------------------------------------------------
    // Undo / Redo
    // -----------------------------------------------------------------------

    pushSnapshot: () =>
      set((s) => {
        if (!s.workflow) return
        s._undoStack.push(takeSnapshot(s.workflow))
        if (s._undoStack.length > MAX_UNDO) s._undoStack.shift()
        s._redoStack = []
      }),

    undo: () => {
      set((s) => {
        if (!s.workflow || s._undoStack.length === 0) return
        s._redoStack.push(takeSnapshot(s.workflow))
        const prev = s._undoStack.pop()!
        s.workflow.nodes = prev.nodes
        s.workflow.edges = prev.edges
        s.workflow.variables = prev.variables
        s.workflow.updatedAt = new Date().toISOString()
      })
      debouncedSave()
    },

    redo: () => {
      set((s) => {
        if (!s.workflow || s._redoStack.length === 0) return
        s._undoStack.push(takeSnapshot(s.workflow))
        const next = s._redoStack.pop()!
        s.workflow.nodes = next.nodes
        s.workflow.edges = next.edges
        s.workflow.variables = next.variables
        s.workflow.updatedAt = new Date().toISOString()
      })
      debouncedSave()
    },

    canUndo: () => get()._undoStack.length > 0,
    canRedo: () => get()._redoStack.length > 0,
  }))
)
