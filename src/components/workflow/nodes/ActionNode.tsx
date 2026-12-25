// ---------------------------------------------------------------------------
// FrostDeck  -  ActionNode  (standard action node)
// ---------------------------------------------------------------------------

import { memo, useMemo } from 'react'
import { type NodeProps, type Node } from '@xyflow/react'
import { BaseNode, type BaseNodeData } from './BaseNode'

// ---------------------------------------------------------------------------
// Config preview helpers
// ---------------------------------------------------------------------------

function getConfigPreview(nodeType: string, config: Record<string, unknown>): string {
  switch (nodeType) {
    case 'click':
      return `Click at ${config.x ?? 0}, ${config.y ?? 0} (${config.button ?? 'left'})`
    case 'mouse-move':
      return `Move to ${config.x ?? 0}, ${config.y ?? 0}`
    case 'scroll':
      return `Scroll ${config.direction ?? 'down'} x${config.amount ?? 3}`
    case 'type-text':
      return config.text ? `Type: "${String(config.text).slice(0, 30)}"` : 'No text set'
    case 'send-keys':
      return config.keys ? String(config.keys) : 'No keys set'
    case 'wait':
      return `Wait ${config.duration ?? 1000}ms`
    case 'wait-random':
      return `Wait ${config.min ?? 500}-${config.max ?? 2000}ms`
    case 'open-program':
      return config.path ? String(config.path).split(/[\\/]/).pop() ?? '' : 'No program set'
    case 'open-url':
      return config.url ? String(config.url).slice(0, 40) : 'No URL set'
    case 'run-script':
      return config.script ? `${String(config.shell ?? 'powershell')}: ${String(config.script).slice(0, 30)}` : 'No script set'
    case 'clipboard-copy':
      return config.text ? `Copy: "${String(config.text).slice(0, 30)}"` : 'Copy clipboard'
    case 'clipboard-paste':
      return 'Read clipboard'
    case 'set-variable':
      return config.name ? `${config.name} = ${String(config.value ?? '').slice(0, 20)}` : 'No variable set'
    case 'transform-data':
      return config.expression ? String(config.expression).slice(0, 35) : 'No expression'
    case 'parse-json':
      return config.path ? `Path: ${config.path}` : 'Parse JSON'
    case 'http-request':
      return config.url ? `${config.method ?? 'GET'} ${String(config.url).slice(0, 30)}` : 'No URL set'
    case 'webhook-send':
      return config.url ? String(config.url).slice(0, 35) : 'No URL set'
    case 'read-file':
      return config.path ? String(config.path).split(/[\\/]/).pop() ?? '' : 'No file set'
    case 'write-file':
      return config.path ? String(config.path).split(/[\\/]/).pop() ?? '' : 'No file set'
    case 'copy-file':
      return config.source ? `Copy ${String(config.source).split(/[\\/]/).pop() ?? ''}` : 'No source set'
    case 'notification':
      return config.message ? String(config.message).slice(0, 35) : 'No message set'
    case 'log-output':
      return config.message ? `[${config.level ?? 'info'}] ${String(config.message).slice(0, 25)}` : 'No message set'
    case 'write-output':
      return config.key ? `${config.key}: ${String(config.value ?? '').slice(0, 20)}` : 'No key set'
    default:
      return ''
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

type ActionNodeProps = NodeProps<Node<BaseNodeData>>

function ActionNodeInner(props: ActionNodeProps) {
  const { data } = props
  const preview = useMemo(
    () => getConfigPreview(data.nodeType, data.config),
    [data.nodeType, data.config]
  )

  return (
    <BaseNode {...props}>
      <p className="text-small text-text-3 leading-relaxed truncate">
        {preview || data.description}
      </p>
    </BaseNode>
  )
}

export const ActionNode = memo(ActionNodeInner)
