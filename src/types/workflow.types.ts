// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow / Automation Types
// ---------------------------------------------------------------------------

import type { IconConfig } from './index'

export type WorkflowNodeCategory =
  | 'trigger'
  | 'mouse'
  | 'keyboard'
  | 'timing'
  | 'flow-control'
  | 'system'
  | 'data'
  | 'network'
  | 'file'
  | 'output'
  | 'annotation'
  | 'integrations'

export type WorkflowNodeStatus =
  | 'idle'
  | 'queued'
  | 'running'
  | 'success'
  | 'error'
  | 'skipped'
  | 'paused'

// ---------------------------------------------------------------------------
// Nodes & Edges
// ---------------------------------------------------------------------------

export interface WorkflowNode {
  id: string
  /** Step-type key (e.g. "click", "type-text", "wait") */
  type: string
  category: WorkflowNodeCategory
  label: string
  description: string
  config: Record<string, unknown>
  position: { x: number; y: number }
  /** Used for sub-flow grouping */
  parentId?: string
  collapsed: boolean
  disabled: boolean
  comment?: string
  breakpoint: boolean
  measured?: { width?: number; height?: number }
  // -- Runtime (transient) --
  status?: WorkflowNodeStatus
  executionDuration?: number
  executionError?: string
  outputPreview?: string
}

export interface WorkflowEdge {
  id: string
  source: string
  target: string
  sourceHandle: string
  targetHandle: string
  label?: string
  animated?: boolean
  type?: 'default' | 'smoothstep' | 'bezier' | 'workflow' | 'addNode'
}

// ---------------------------------------------------------------------------
// Sticky Notes (canvas annotations)
// ---------------------------------------------------------------------------

export type StickyNoteColor = 'yellow' | 'blue' | 'green' | 'pink' | 'purple'

export interface StickyNote {
  id: string
  text: string
  position: { x: number; y: number }
  size: { width: number; height: number }
  color: StickyNoteColor
}

// ---------------------------------------------------------------------------
// Variables
// ---------------------------------------------------------------------------

export interface WorkflowVariable {
  name: string
  type: 'string' | 'number' | 'boolean' | 'array' | 'object'
  defaultValue: unknown
  description?: string
}

// ---------------------------------------------------------------------------
// Workflow
// ---------------------------------------------------------------------------

export interface Workflow {
  id: string
  name: string
  description: string
  icon: IconConfig
  tags: string[]
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  variables: WorkflowVariable[]
  stickyNotes?: StickyNote[]
  viewport: { x: number; y: number; zoom: number }
  defaultView: 'list' | 'canvas'
  errorHandling: 'stop' | 'continue' | 'ask'
  maxRetries: number
  timeoutMs?: number
  createdAt: string
  updatedAt: string
  lastRunAt?: string
  lastRunStatus?: 'success' | 'error' | 'cancelled'
  runCount: number
}

// ---------------------------------------------------------------------------
// Execution Log
// ---------------------------------------------------------------------------

export interface ExecutionLogEntry {
  nodeId: string
  nodeLabel: string
  nodeType: string
  status: WorkflowNodeStatus
  startedAt: string
  /** Duration in milliseconds */
  duration: number
  /** Epoch timestamp (Date.now()) */
  timestamp: number
  output?: string
  error?: string
}
