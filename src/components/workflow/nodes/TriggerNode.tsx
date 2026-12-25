// ---------------------------------------------------------------------------
// FrostDeck  -  TriggerNode  (entry point / trigger node)
// ---------------------------------------------------------------------------

import { memo, useMemo } from 'react'
import { type NodeProps, type Node } from '@xyflow/react'
import { getNodeDefinition } from '@/constants/node-definitions'
import type { BaseNodeData } from './BaseNode'
import { StepKind } from './StepParts'
import { OutputHandle } from '@/components/workflow/handles/OutputHandle'
import type { WorkflowNodeStatus } from '@/types/workflow.types'

// ---------------------------------------------------------------------------
// Config preview helpers
// ---------------------------------------------------------------------------

function getTriggerInfo(nodeType: string, config: Record<string, unknown>): string {
  switch (nodeType) {
    case 'manual-trigger':
      return 'Click to start'
    case 'schedule-trigger':
      return 'Runs from the Scheduler page'
    case 'webhook-trigger':
      return config.path ? `${config.method ?? 'POST'} ${config.path}` : 'No path set'
    case 'hotkey-trigger':
      return config.keys ? String(config.keys) : 'No hotkey set'
    case 'file-trigger':
      return config.path ? String(config.path) : 'No path set'
    default:
      return ''
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

type TriggerNodeProps = NodeProps<Node<BaseNodeData>>

function TriggerNodeInner({ data, selected }: TriggerNodeProps) {
  const definition = useMemo(() => getNodeDefinition(data.nodeType), [data.nodeType])

  const status: WorkflowNodeStatus = data.status ?? 'idle'
  const hasBreakpoint = (data as BaseNodeData).hasBreakpoint || data.breakpoint
  const triggerInfo = getTriggerInfo(data.nodeType, data.config)

  return (
    <div
      role="article"
      aria-label={`${data.label} (${data.nodeType}), ${status}`}
      data-selected={selected || undefined}
      data-status={status}
      data-disabled={data.disabled || undefined}
      className="deck-step"
      title={status === 'error' && data.errorMessage ? data.errorMessage : undefined}
    >
      <StepKind
        nodeType={data.nodeType}
        category={data.category}
        status={status}
        selected={selected}
        duration={data.executionDuration}
        queuePosition={data.queuePosition}
        breakpoint={hasBreakpoint}
      />
      <span className="mt-1.5 block truncate text-body font-semibold">{data.label}</span>

      {(triggerInfo || (!data.collapsed && data.description)) && (
        <p className="truncate text-small text-text-2">{triggerInfo || data.description}</p>
      )}

      {/* Output handles (triggers have no inputs) */}
      {definition?.outputs.map((output, i) => {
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
    </div>
  )
}

export const TriggerNode = memo(TriggerNodeInner)
