// ---------------------------------------------------------------------------
// FrostDeck  -  AddNodeEdge  (edge with "+" button at midpoint on hover)
// ---------------------------------------------------------------------------

import { memo, useState, useCallback } from 'react'
import {
  getSmoothStepPath,
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  type Edge,
} from '@xyflow/react'
import { Plus, X } from 'lucide-react'
import { useWorkflowStore } from '@/stores/workflowStore'
import type { WorkflowEdgeData } from './WorkflowEdge'

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function AddNodeEdgeInner({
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
}: EdgeProps<Edge<WorkflowEdgeData>>) {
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

  const label = data?.label

  const handleAddNode = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      // Dispatch a custom event for the canvas to handle inserting a node
      const event = new CustomEvent('workflow:insert-node', {
        detail: {
          edgeId: id,
          position: { x: labelX, y: labelY },
        },
      })
      window.dispatchEvent(event)
    },
    [id, labelX, labelY]
  )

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
          stroke: hovered || selected ? 'var(--fr-text)' : 'var(--fr-control)',
          strokeWidth: 1.5,
          strokeDasharray: '3 5',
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
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY - 16}px)`,
            }}
          >
            {label}
          </div>
        )}

        {/* Add node button on hover */}
        {hovered && (
          <div
            className="absolute flex items-center gap-1.5 pointer-events-auto"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
          >
            <button
              onClick={handleAddNode}
              className="flex size-6 items-center justify-center rounded-full bg-accent text-on-accent hover:bg-accent-hover"
              aria-label="Add a step here"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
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

export const AddNodeEdge = memo(AddNodeEdgeInner)
