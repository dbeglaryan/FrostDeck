import type { Edge, Node } from '@xyflow/react'
import { nodeDefinitions } from '@/constants/node-definitions'
import type { BaseNodeData } from '@/components/workflow/nodes/BaseNode'
import type { StickyNoteData } from '@/components/workflow/nodes/StickyNoteNode'
import type { WorkflowEdgeData } from '@/components/workflow/edges/WorkflowEdge'
import type {
  StickyNoteColor,
  WorkflowEdge as WFEdge,
  WorkflowNode,
  WorkflowNodeStatus,
} from '@/types/workflow.types'

export interface WorkflowCanvasNodeState {
  nodeStatuses: Record<string, WorkflowNodeStatus>
  breakpoints: string[]
  nodeErrors: Record<string, string>
  nodeDurations: Record<string, number>
  queuePositions: Record<string, number>
}

const logicTypes = new Set(['if-else', 'loop', 'try-catch', 'switch-case'])
const triggerTypes = new Set(
  nodeDefinitions.filter((definition) => definition.isTrigger).map((definition) => definition.type),
)

export function toRFNode(
  node: WorkflowNode,
  state: WorkflowCanvasNodeState,
): Node<BaseNodeData> | Node<StickyNoteData> {
  if (node.category === 'annotation') {
    return {
      id: node.id,
      type: 'sticky-note',
      position: node.position,
      ...(node.measured ? { measured: node.measured } : {}),
      data: {
        text: (node.config.text as string) ?? '',
        noteColor: (node.config.noteColor as StickyNoteColor) ?? 'yellow',
        noteWidth: (node.config.noteWidth as number) ?? 200,
        noteHeight: (node.config.noteHeight as number) ?? 150,
      },
    }
  }

  let rfType: 'trigger' | 'logic' | 'action' = 'action'
  if (triggerTypes.has(node.type)) rfType = 'trigger'
  else if (logicTypes.has(node.type)) rfType = 'logic'

  return {
    id: node.id,
    type: rfType,
    position: node.position,
    ...(node.measured ? { measured: node.measured } : {}),
    data: {
      nodeType: node.type,
      category: node.category,
      label: node.label,
      description: node.description,
      config: node.config,
      collapsed: node.collapsed,
      disabled: node.disabled,
      breakpoint: node.breakpoint,
      comment: node.comment,
      status: state.nodeStatuses[node.id] ?? node.status ?? 'idle',
      hasBreakpoint: state.breakpoints.includes(node.id),
      outputPreview: node.outputPreview,
      errorMessage: state.nodeErrors[node.id],
      executionDuration: state.nodeDurations[node.id],
      queuePosition: state.queuePositions[node.id],
    },
  }
}

export function toRFEdge(
  edge: WFEdge,
  nodeStatuses: Record<string, WorkflowNodeStatus>,
): Edge<WorkflowEdgeData> {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: edge.type === 'addNode' ? 'addNode' : 'workflow',
    data: {
      label: edge.label,
      animated: edge.animated,
      sourceStatus: nodeStatuses[edge.source],
      targetStatus: nodeStatuses[edge.target],
    },
  }
}

export function getMinimapNodeColor(node: Node): string {
  const status = (node.data as BaseNodeData | undefined)?.status
  if (status === 'success' || status === 'running') return 'var(--fr-accent)'
  if (status === 'error') return 'var(--fr-danger)'
  return 'var(--fr-control)'
}

export function formatElapsedTime(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  const seconds = Math.floor(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const remainSec = seconds % 60
  return `${minutes}m ${remainSec}s`
}
