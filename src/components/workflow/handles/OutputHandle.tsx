// ---------------------------------------------------------------------------
// FrostDeck  -  Styled Output Handle (right side of node)
// ---------------------------------------------------------------------------

import { Handle, Position } from '@xyflow/react'
import { cn } from '@/lib/utils'

export interface OutputHandleProps {
  id: string
  label?: string
  /** Top offset as percentage for stacking multiple handles */
  topPercent?: string
  className?: string
}

export function OutputHandle({ id, label, topPercent, className }: OutputHandleProps) {
  return (
    <Handle
      type="source"
      position={Position.Right}
      id={id}
      title={label}
      style={topPercent ? { top: topPercent } : undefined}
      className={cn('deck-port', className)}
    />
  )
}
