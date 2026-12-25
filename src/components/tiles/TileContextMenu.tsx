// ---------------------------------------------------------------------------
// FrostDeck  -  Tile Context Menu
// ---------------------------------------------------------------------------

import { useCallback, type ReactNode } from 'react'
import {
  Pencil, Copy, Trash2,
  ArrowRightLeft, RectangleHorizontal,
} from 'lucide-react'
import type { Tile, TileSize } from '@/types'
import { useTileStore } from '@/stores/tileStore'
import { usePageStore } from '@/stores/pageStore'
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
  ContextMenuCheckboxItem,
} from '@/components/ui'

// ---------------------------------------------------------------------------
// Size options
// ---------------------------------------------------------------------------

const SIZE_OPTIONS: { value: TileSize; label: string }[] = [
  { value: '1x1', label: '1 x 1' },
  { value: '2x1', label: '2 x 1' },
  { value: '1x2', label: '1 x 2' },
  { value: '2x2', label: '2 x 2' },
  { value: '3x1', label: '3 x 1' },
  { value: '3x2', label: '3 x 2' },
  { value: '4x1', label: '4 x 1' },
]

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TileContextMenuProps {
  tile: Tile
  children: ReactNode
  onEdit: (tile: Tile) => void
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function TileContextMenu({ tile, children, onEdit }: TileContextMenuProps) {
  const updateTile = useTileStore((s) => s.updateTile)
  const deleteTile = useTileStore((s) => s.deleteTile)
  const duplicateTile = useTileStore((s) => s.duplicateTile)
  const moveTileToPage = useTileStore((s) => s.moveTileToPage)
  const pages = usePageStore((s) => s.pages)

  const otherPages = pages.filter((p) => p.id !== tile.pageId)

  const handleDuplicate = useCallback(() => {
    duplicateTile(tile.id, tile.pageId)
  }, [tile.id, tile.pageId, duplicateTile])

  const handleDelete = useCallback(() => {
    deleteTile(tile.id, tile.pageId)
  }, [tile.id, tile.pageId, deleteTile])

  const handleToggleFavorite = useCallback(() => {
    updateTile(tile.id, tile.pageId, { favorite: !tile.favorite })
  }, [tile.id, tile.pageId, tile.favorite, updateTile])

  const handleToggleConfirm = useCallback(() => {
    updateTile(tile.id, tile.pageId, { confirmBeforeRun: !tile.confirmBeforeRun })
  }, [tile.id, tile.pageId, tile.confirmBeforeRun, updateTile])

  const handleSizeChange = useCallback(
    (size: TileSize) => {
      updateTile(tile.id, tile.pageId, { size })
    },
    [tile.id, tile.pageId, updateTile]
  )

  const handleMoveTo = useCallback(
    (toPageId: string) => {
      moveTileToPage(tile.id, tile.pageId, toPageId)
    },
    [tile.id, tile.pageId, moveTileToPage]
  )

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        {/* Action group */}
        <ContextMenuItem icon={<Pencil />} onSelect={() => onEdit(tile)}>
          Edit
        </ContextMenuItem>
        <ContextMenuItem icon={<Copy />} onSelect={handleDuplicate}>
          Duplicate
        </ContextMenuItem>

        {/* Move to page submenu */}
        {otherPages.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger icon={<ArrowRightLeft />}>
              Move to page
            </ContextMenuSubTrigger>
            <ContextMenuSubContent>
              {otherPages.map((page) => (
                <ContextMenuItem key={page.id} onSelect={() => handleMoveTo(page.id)}>
                  {page.name}
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}

        <ContextMenuSeparator />

        {/* Toggle items */}
        <ContextMenuCheckboxItem
          checked={tile.favorite}
          onCheckedChange={handleToggleFavorite}
        >
          {tile.favorite ? 'Unfavorite' : 'Favorite'}
        </ContextMenuCheckboxItem>
        <ContextMenuCheckboxItem
          checked={tile.confirmBeforeRun}
          onCheckedChange={handleToggleConfirm}
        >
          Confirm before run
        </ContextMenuCheckboxItem>

        <ContextMenuSeparator />

        {/* Size submenu */}
        <ContextMenuSub>
          <ContextMenuSubTrigger icon={<RectangleHorizontal />}>
            Size
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            {SIZE_OPTIONS.map((opt) => (
              <ContextMenuCheckboxItem
                key={opt.value}
                checked={tile.size === opt.value}
                onCheckedChange={() => handleSizeChange(opt.value)}
              >
                {opt.label}
              </ContextMenuCheckboxItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>

        <ContextMenuSeparator />

        {/* Danger zone */}
        <ContextMenuItem
          icon={<Trash2 />}
          onSelect={handleDelete}
          className="text-danger focus:text-danger"
        >
          Delete
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
