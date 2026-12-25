// ---------------------------------------------------------------------------
// FrostDeck  -  Notes Widget
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react'
import type { Tile } from '@/types'
import { useTileStore } from '@/stores/tileStore'

interface NotesWidgetProps {
  tile: Tile
}

export function NotesWidget({ tile }: NotesWidgetProps) {
  const updateTile = useTileStore((s) => s.updateTile)
  const [value, setValue] = useState(() => (tile.config.notes as string) ?? '')

  const handleBlur = useCallback(() => {
    if (value !== (tile.config.notes ?? '')) {
      updateTile(tile.id, tile.pageId, {
        config: { ...tile.config, notes: value },
      })
    }
  }, [value, tile, updateTile])

  return (
    <textarea
      className="h-full w-full resize-none border-none bg-transparent p-3 font-mono text-small leading-relaxed text-text placeholder:text-text-3 focus:outline-none"
      placeholder="Click to add notes..."
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={handleBlur}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    />
  )
}
