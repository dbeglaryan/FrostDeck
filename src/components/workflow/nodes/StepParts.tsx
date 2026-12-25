// ---------------------------------------------------------------------------
// FrostDeck  -  Parts every step on the canvas shares
// ---------------------------------------------------------------------------

import type { ReactNode } from 'react'
import * as icons from 'lucide-react'
import { cn } from '@/lib/utils'
import { getCategoryLabel } from '@/design-system/colors'
import { getNodeDefinition } from '@/constants/node-definitions'
import type { WorkflowNodeStatus } from '@/types/workflow.types'

function getLucideIcon(name: string): icons.LucideIcon | null {
  const icon = (icons as Record<string, unknown>)[name]
  return typeof icon === 'object' && icon !== null ? (icon as icons.LucideIcon) : null
}

// A colour never speaks alone, so every state has its word.
const statusWords: Record<Exclude<WorkflowNodeStatus, 'idle'>, { label: string; className: string }> = {
  queued: { label: 'Waiting', className: 'text-text-3' },
  running: { label: 'Running', className: 'text-text' },
  success: { label: 'Done', className: 'text-ok' },
  error: { label: 'Problem', className: 'text-danger' },
  skipped: { label: 'Skipped', className: 'text-text-3' },
  paused: { label: 'Paused', className: 'text-warn' },
}

export function formatNodeDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`
  const seconds = ms / 1000
  if (seconds < 60) return `${seconds.toFixed(1)} s`
  return `${Math.floor(seconds / 60)} min ${Math.floor(seconds % 60)} s`
}

interface StepKindProps {
  nodeType: string
  category: string
  status: WorkflowNodeStatus
  selected?: boolean
  duration?: number
  queuePosition?: number
  breakpoint?: boolean
  pinned?: boolean
  children?: ReactNode
}

/** The quiet first line of a step: what kind it is, and how it went. */
export function StepKind({
  nodeType,
  category,
  status,
  selected,
  duration,
  queuePosition,
  breakpoint,
  pinned,
  children,
}: StepKindProps) {
  const definition = getNodeDefinition(nodeType)
  const Icon = definition ? getLucideIcon(definition.icon) : null
  const word = status === 'idle' ? null : statusWords[status]
  const done = status === 'success' || status === 'error'

  return (
    <div className="flex items-center gap-1.5 text-small text-text-2">
      {Icon && <Icon className={cn('fr-icon fr-icon-small', selected && 'text-accent')} aria-hidden />}
      <span className="truncate" title={nodeType}>{getCategoryLabel(category)}</span>
      {breakpoint && (
        <span className="flex items-center gap-1 text-danger" title="The run stops here">
          <icons.CircleDot className="size-3" aria-hidden /> Stop
        </span>
      )}
      {pinned && (
        <span className="flex items-center gap-1 text-warn" title="Uses a pinned result">
          <icons.Pin className="size-3" aria-hidden /> Pinned
        </span>
      )}
      <span className="ml-auto flex shrink-0 items-center gap-1.5">
        {word && (
          <span className={cn('flex items-center gap-1', word.className)}>
            {status === 'running' && <icons.Loader2 className="size-3 animate-spin text-accent" aria-hidden />}
            {status === 'success' && <icons.Check className="size-3" aria-hidden />}
            {status === 'error' && <icons.TriangleAlert className="size-3" aria-hidden />}
            {status === 'queued' && queuePosition != null ? `${word.label}, ${queuePosition}` : word.label}
            {done && duration != null && duration > 0 && (
              <span className="tabular-nums text-text-3">{formatNodeDuration(duration)}</span>
            )}
          </span>
        )}
        {children}
      </span>
    </div>
  )
}
