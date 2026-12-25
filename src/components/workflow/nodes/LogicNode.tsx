// ---------------------------------------------------------------------------
// FrostDeck  -  LogicNode  (if/else, switch, try-catch)
// ---------------------------------------------------------------------------

import { memo, useMemo } from 'react'
import { type NodeProps, type Node } from '@xyflow/react'
import { getNodeDefinition } from '@/constants/node-definitions'
import type { BaseNodeData } from './BaseNode'
import { StepKind } from './StepParts'
import { InputHandle } from '@/components/workflow/handles/InputHandle'
import { OutputHandle } from '@/components/workflow/handles/OutputHandle'
import type { WorkflowNodeStatus } from '@/types/workflow.types'

function getConditionPreview(nodeType: string, config: Record<string, unknown>): string {
  switch (nodeType) {
    case 'if-else':
      return config.condition
        ? `if ${String(config.condition).slice(0, 30)} ${config.operator ?? '=='} ${String(config.value ?? '').slice(0, 15)}`
        : 'No condition set'
    case 'loop':
      return config.mode === 'count'
        ? `Loop ${config.count ?? 5} times`
        : `Loop over items`
    case 'try-catch':
      return config.retries ? `Retries: ${config.retries}` : 'No retries'
    case 'switch-case':
      return config.expression
        ? `Switch on: ${String(config.expression).slice(0, 25)}`
        : 'No expression set'
    default:
      return ''
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

type LogicNodeProps = NodeProps<Node<BaseNodeData>>

function LogicNodeInner({ data, selected }: LogicNodeProps) {
  const definition = useMemo(() => getNodeDefinition(data.nodeType), [data.nodeType])

  const status: WorkflowNodeStatus = data.status ?? 'idle'
  const hasBreakpoint = (data as BaseNodeData).hasBreakpoint || data.breakpoint
  const conditionPreview = getConditionPreview(data.nodeType, data.config)

  const outputs = definition?.outputs ?? []
  const inputs = definition?.inputs ?? []

  return (
    <div
      role="article"
      aria-label={`${data.label} (${data.nodeType}), ${status}`}
      data-selected={selected || undefined}
      data-status={status}
      data-disabled={data.disabled || undefined}
      className="deck-step"
      style={{ minHeight: Math.max(0, outputs.length * 26 + 14), paddingInlineEnd: outputs.length > 1 && !data.collapsed ? 64 : undefined }}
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

      {!data.collapsed && conditionPreview && (
        <p className="truncate text-small text-text-2">{conditionPreview}</p>
      )}


      {/* Input handles */}
      {inputs.map((input, i) => {
        const total = inputs.length
        const pct = total === 1 ? '50%' : `${((i + 1) / (total + 1)) * 100}%`
        return (
          <InputHandle
            key={input.id}
            id={input.id}
            label={input.label}
            topPercent={pct}
          />
        )
      })}

      {/* Output handles - spread vertically */}
      {!data.collapsed &&
        outputs.length > 1 &&
        outputs.map((output, i) => (
          <span
            key={output.id}
            className="absolute right-3 -translate-y-1/2 text-small text-text-2"
            style={{ top: `${((i + 1) / (outputs.length + 1)) * 100}%` }}
          >
            {output.label}
          </span>
        ))}
      {outputs.map((output, i) => {
        const total = outputs.length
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

export const LogicNode = memo(LogicNodeInner)
