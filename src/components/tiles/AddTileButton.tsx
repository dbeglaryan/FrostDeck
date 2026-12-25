// ---------------------------------------------------------------------------
// FrostDeck  -  Add Tile Button
// ---------------------------------------------------------------------------

import { motion } from 'framer-motion'
import { Plus } from 'lucide-react'
import { transitions } from '@/design-system/animations'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AddTileButtonProps {
  onClick: () => void
  className?: string
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function AddTileButton({ onClick, className }: AddTileButtonProps) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      transition={transitions.fast}
      className={cn(
        'group flex flex-col items-center justify-center gap-2 cursor-pointer',
        'rounded-control aspect-square',
        'border-2 border-dashed',
        'border-edge',
        'hover:border-control',
        'bg-transparent',
        'hover:bg-hover',
        'transition-colors duration-200',
        className
      )}
    >
      <div
        className={cn(
          'flex h-10 w-10 items-center justify-center rounded-full',
          'bg-frost',
          'group-hover:bg-hover',
          'transition-colors duration-200'
        )}
      >
        <Plus
          size={20}
          className="text-text-3 group-hover:text-accent transition-colors duration-200"
        />
      </div>
      <span className="text-small text-text-3 group-hover:text-accent transition-colors duration-200">
        Add tile
      </span>
    </motion.button>
  )
}
