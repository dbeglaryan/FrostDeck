// ---------------------------------------------------------------------------
// FrostDeck  -  WorkflowEdge  (custom smooth-step edge with labels)
// ---------------------------------------------------------------------------

import { memo, useState } from 'react'
import {
  getSmoothStepPath,
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  type Edge,
} from '@xyflow/react'
import { X } from 'lucide-react'
import { useWorkflowStore } from '@/stores/workflowStore'
import type { WorkflowNodeStatus } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WorkflowEdgeData extends Record<string, unknown> {
  label?: string
  animated?: boolean
  sourceStatus?: WorkflowNodeStatus
  targetStatus?: WorkflowNodeStatus
}

export type WorkflowRFEdge = Edge<WorkflowEdgeData>

// ---------------------------------------------------------------------------
// Derive label from sourceHandle when no explicit label is set
// ---------------------------------------------------------------------------

function deriveHandleLabel(sourceHandle?: string): string | undefined {
  if (!sourceHandle) return undefined
  if (sourceHandle === 'success') return 'Success'
  if (sourceHandle === 'catch' || sourceHandle === 'error') return 'Catch'
  if (sourceHandle === 'true') return 'True'
  if (sourceHandle === 'false') return 'False'
  if (sourceHandle === 'default') return 'Default'
  const caseMatch = sourceHandle.match(/^case-(\d+)$/)
  if (caseMatch) return `Case ${caseMatch[1]}`
  return undefined
}

// ---------------------------------------------------------------------------
// How a line looks: whole when it ran, dashed when it did not
// ---------------------------------------------------------------------------

type EdgeState = 'waiting' | 'running' | 'ran' | 'problem'

function getEdgeState(source?: WorkflowNodeStatus, target?: WorkflowNodeStatus): EdgeState {
  if (source === 'error' || target === 'error') return 'problem'
  if (target === 'running') return 'running'
  if (source === 'success' && target === 'success') return 'ran'
  return 'waiting'
}

const edgeStroke: Record<EdgeState, string> = {
  waiting: 'var(--fr-control)',
  running: 'var(--fr-accent)',
  ran: 'var(--fr-accent)',
  problem: 'var(--fr-danger)',
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function WorkflowEdgeInner({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
  style,
  sourceHandleId,
}: EdgeProps<WorkflowRFEdge>) {
  const [hovered, setHovered] = useState(false)
  const deleteEdge = useWorkflowStore((s) => s.deleteEdge)

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    borderRadius: 8,
  })

  // Use explicit label if set, otherwise derive from sourceHandle
  const label = data?.label ?? deriveHandleLabel(sourceHandleId ?? undefined)


  const state = getEdgeState(data?.sourceStatus, data?.targetStatus)
  const dashed = state === 'waiting' || state === 'running'

  return (
    <>
      {/* Invisible wide path for hover detection */}
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      />

      {/* Visible edge */}
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: state === 'waiting' && (hovered || selected) ? 'var(--fr-text)' : edgeStroke[state],
          strokeWidth: 1.5,
          strokeDasharray: dashed ? '3 5' : undefined,
          transition: 'stroke var(--fr-time-fast)',
          ...style,
        }}
      />

      <EdgeLabelRenderer>
        {/* Edge label badge */}
        {label && (
          <div
            className="pointer-events-none absolute rounded-check border border-edge bg-over px-1.5 text-small text-text-2"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
          >
            {label}
          </div>
        )}

        {/* Delete button on hover */}
        {hovered && (
          <div
            className="absolute flex items-center justify-center pointer-events-auto"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY + (label ? 16 : 0)}px)`,
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
          >
            <button
              onClick={(e) => {
                e.stopPropagation()
                deleteEdge(id)
              }}
              className="flex size-6 items-center justify-center rounded-full border border-edge bg-over text-danger hover:border-danger"
              aria-label="Remove this line"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  )
}

export const WorkflowEdge = memo(WorkflowEdgeInner)
