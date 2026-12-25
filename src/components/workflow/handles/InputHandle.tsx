// ---------------------------------------------------------------------------
// FrostDeck  -  Styled Input Handle (left side of node)
// ---------------------------------------------------------------------------

import { Handle, Position } from '@xyflow/react'
import { cn } from '@/lib/utils'

export interface InputHandleProps {
  id: string
  label?: string
  /** Top offset as percentage for stacking multiple handles */
  topPercent?: string
  className?: string
}

export function InputHandle({ id, label, topPercent, className }: InputHandleProps) {
  return (
    <Handle
      type="target"
      position={Position.Left}
      id={id}
      title={label}
      style={topPercent ? { top: topPercent } : undefined}
      className={cn('deck-port', className)}
    />
  )
}
