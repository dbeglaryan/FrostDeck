// ---------------------------------------------------------------------------
// FrostDeck  -  Sortable Tile Wrapper (dnd-kit integration)
// ---------------------------------------------------------------------------

import React, { type MouseEvent } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Tile as TileType } from '@/types'
import { Tile, type TileStatus } from './Tile'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SortableTileProps {
  tile: TileType
  isSelected: boolean
  status?: TileStatus
  onSelect: (id: string, e: MouseEvent) => void
  onExecute: (tile: TileType) => void
  /** Optional callback to open the tile editor (triggered by double-click) */
  onEdit?: (tile: TileType) => void
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function SortableTileComponent({
  tile,
  isSelected,
  status,
  onSelect,
  onExecute,
  onEdit,
}: SortableTileProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tile.id })

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 50 : undefined,
  }

  return (
    <div ref={setNodeRef} style={style} className="h-full" {...attributes} {...listeners}>
      <Tile
        tile={tile}
        isSelected={isSelected}
        status={status}
        onSelect={onSelect}
        onExecute={onExecute}
        onEdit={onEdit}
      />
    </div>
  )
}

export const SortableTile = React.memo(SortableTileComponent, (prev, next) => {
  return (
    prev.tile.id === next.tile.id &&
    prev.tile.updatedAt === next.tile.updatedAt &&
    prev.isSelected === next.isSelected &&
    prev.status === next.status
  )
})
