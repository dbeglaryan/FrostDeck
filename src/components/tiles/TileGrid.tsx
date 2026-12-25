// ---------------------------------------------------------------------------
// FrostDeck  -  Tile Grid (drag-and-drop enabled)
// ---------------------------------------------------------------------------

import React, { useState, useCallback, useMemo, useRef, useEffect, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Trash2, XCircle } from 'lucide-react'
import {
  DndContext,
  DragOverlay,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
} from '@dnd-kit/sortable'
import type { Tile as TileType } from '@/types'
import { useTileStore } from '@/stores/tileStore'
import { useUIStore } from '@/stores/uiStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { cn } from '@/lib/utils'
import { listItemVariants, transitions } from '@/design-system/animations'
import { SortableTile } from './SortableTile'
import { Tile, TILE_SPANS } from './Tile'
import { TileContextMenu } from './TileContextMenu'
import { AddTileButton } from './AddTileButton'

// ---------------------------------------------------------------------------
// Lasso helpers
// ---------------------------------------------------------------------------

interface LassoRect {
  x: number
  y: number
  width: number
  height: number
}

function rectsIntersect(a: LassoRect, b: DOMRect): boolean {
  return !(
    a.x + a.width < b.left ||
    a.x > b.right ||
    a.y + a.height < b.top ||
    a.y > b.bottom
  )
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TileGridProps {
  pageId: string
  onAddTile: () => void
  onEditTile: (tile: TileType) => void
  /** Optional search query to filter visible tiles */
  searchQuery?: string
  /** Override the number of grid columns (3 | 4 | 6 | 8). Defaults to auto-fill. */
  columns?: number
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function TileGrid({ pageId, onAddTile, onEditTile, searchQuery = '', columns }: TileGridProps) {
  // Track setTimeout IDs to prevent memory leaks
  const statusTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  // Cleanup all pending timers on unmount
  useEffect(() => {
    return () => {
      statusTimersRef.current.forEach((timer) => clearTimeout(timer))
      statusTimersRef.current.clear()
    }
  }, [])

  const tilesMap = useTileStore((s) => s.tiles)
  const tileStatuses = useTileStore((s) => s.tileStatuses)
  const allTiles = useMemo(() => {
    const arr = tilesMap[pageId]
    if (!arr || arr.length === 0) return []
    return arr.slice().sort((a, b) => a.order - b.order)
  }, [tilesMap, pageId])

  const tiles = useMemo(() => {
    if (!searchQuery.trim()) return allTiles
    const q = searchQuery.trim().toLowerCase()
    return allTiles.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    )
  }, [allTiles, searchQuery])
  const reorderTiles = useTileStore((s) => s.reorderTiles)
  const selectedTileIds = useUIStore((s) => s.selectedTileIds) // array of primitives, stable with immer unless mutated
  const toggleTileSelection = useUIStore((s) => s.toggleTileSelection)
  const setDragState = useUIStore((s) => s.setDragState)
  const gridGap = useSettingsStore((s) => s.settings.gridGap)
  const gridZoom = useSettingsStore((s) => s.settings.gridZoom)
  const reduceMotion = useSettingsStore((s) => s.settings.reduceMotion)

  const [activeDragId, setActiveDragId] = useState<string | null>(null)

  // -- Sensors ---------------------------------------------------------------
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  // -- Drag handlers ---------------------------------------------------------
  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const id = event.active.id as string
      setActiveDragId(id)
      setDragState({ isDragging: true, draggedTileId: id })
    },
    [setDragState]
  )

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      setActiveDragId(null)
      setDragState({ isDragging: false, draggedTileId: null })

      if (over && active.id !== over.id) {
        const tileIds = tiles.map((t) => t.id)
        const oldIndex = tileIds.indexOf(active.id as string)
        const newIndex = tileIds.indexOf(over.id as string)
        if (oldIndex !== -1 && newIndex !== -1) {
          const reordered = [...tileIds]
          reordered.splice(oldIndex, 1)
          reordered.splice(newIndex, 0, active.id as string)
          reorderTiles(pageId, reordered)
        }
      }
    },
    [tiles, pageId, reorderTiles, setDragState]
  )

  const handleDragCancel = useCallback(() => {
    setActiveDragId(null)
    setDragState({ isDragging: false, draggedTileId: null })
  }, [setDragState])

  // -- Tile action handlers --------------------------------------------------
  const handleSelect = useCallback(
    (id: string, _e: MouseEvent) => {
      toggleTileSelection(id)
    },
    [toggleTileSelection]
  )

  // Tile types that are visual-only and should NOT execute or show status
  const NON_EXECUTABLE_TYPES = new Set([
    'widget-clock', 'widget-system', 'widget-weather', 'widget-notes', 'widget-countdown',
    'widget-webpage', 'group', 'separator',
  ])

  const handleExecute = useCallback(async (tile: TileType) => {
    // Skip non-executable tile types (widgets, groups, separators)
    if (NON_EXECUTABLE_TYPES.has(tile.type)) return

    // Confirm-before-run gate. Destructive tiles (shutdown, empty recycle bin,
    // delete scripts) are flagged with confirmBeforeRun and must NOT fire
    // instantly — previously this flag was stored but never enforced anywhere.
    if (tile.confirmBeforeRun) {
      const ok = window.confirm(`Run "${tile.name}"?\n\nThis tile is set to ask for confirmation before running.`)
      if (!ok) return
    }

    if (import.meta.env.DEV) console.log('[FrostDeck] Execute tile:', tile.name, tile.type, tile.config)
    const { setTileStatus } = useTileStore.getState()
    setTileStatus(tile.id, 'running')
    const startedAt = new Date().toISOString()
    const start = Date.now()

    try {
      const result = await window.api.tile.execute({
        type: tile.type,
        config: tile.config as Record<string, unknown>,
      })
      const duration = Date.now() - start

      setTileStatus(tile.id, result.success ? 'success' : 'error')

      if (result.success) {
        if (import.meta.env.DEV) console.log('[FrostDeck] Tile executed successfully:', tile.name, result.output ?? '')
        // Clipboard feedback for snippet tiles
        if (tile.type === 'snippet') {
          useUIStore.getState().addToast({
            title: 'Copied to clipboard',
            description: tile.name,
            variant: 'success',
            duration: 2000,
          })
        }
      } else {
        if (import.meta.env.DEV) console.error('[FrostDeck] Tile execution failed:', tile.name, result.error)
        // Show error toast for any failed tile
        useUIStore.getState().addToast({
          title: `${tile.name} failed`,
          description: result.error?.slice(0, 120) ?? 'Unknown error',
          variant: 'error',
          duration: 4000,
        })
      }

      // Record history entry
      window.api.history.add({
        id: crypto.randomUUID(),
        tileId: tile.id,
        tileName: tile.name,
        tileType: tile.type,
        status: result.success ? 'success' : 'error',
        startedAt,
        duration,
        output: result.output,
        error: result.error,
      }).catch(() => {})
    } catch (err) {
      const duration = Date.now() - start
      setTileStatus(tile.id, 'error')
      if (import.meta.env.DEV) console.error('[FrostDeck] Tile execution threw:', tile.name, err)

      window.api.history.add({
        id: crypto.randomUUID(),
        tileId: tile.id,
        tileName: tile.name,
        tileType: tile.type,
        status: 'error',
        startedAt,
        duration,
        error: String(err),
      }).catch(() => {})
    }

    // Clear status after 2 seconds (tracked for cleanup)
    const timerId = setTimeout(() => setTileStatus(tile.id, 'idle'), 2000)
    statusTimersRef.current.set(tile.id, timerId)
  }, [])

  // -- Lasso selection --------------------------------------------------------
  const gridContainerRef = useRef<HTMLDivElement>(null)
  const tileElementRefs = useRef<Map<string, HTMLDivElement>>(new Map())
  const selectTile = useUIStore((s) => s.selectTile)
  const clearSelection = useUIStore((s) => s.clearSelection)
  const deleteTile = useTileStore((s) => s.deleteTile)

  const [isLassoing, setIsLassoing] = useState(false)
  const [lassoStart, setLassoStart] = useState({ x: 0, y: 0 })
  const [lassoEnd, setLassoEnd] = useState({ x: 0, y: 0 })

  const lassoRect = useMemo<LassoRect | null>(() => {
    if (!isLassoing) return null
    const x = Math.min(lassoStart.x, lassoEnd.x)
    const y = Math.min(lassoStart.y, lassoEnd.y)
    const width = Math.abs(lassoEnd.x - lassoStart.x)
    const height = Math.abs(lassoEnd.y - lassoStart.y)
    return { x, y, width, height }
  }, [isLassoing, lassoStart, lassoEnd])

  const handleGridMouseDown = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      // Only start lasso on left-click on empty grid space (not on a tile)
      if (e.button !== 0) return
      const target = e.target as HTMLElement
      // Check if the click is directly on the grid container, not on a tile
      if (target !== gridContainerRef.current) return

      // Clear selection when clicking empty space without Ctrl
      if (!e.ctrlKey && !e.metaKey) {
        clearSelection()
      }

      setIsLassoing(true)
      setLassoStart({ x: e.clientX, y: e.clientY })
      setLassoEnd({ x: e.clientX, y: e.clientY })
    },
    [clearSelection],
  )

  useEffect(() => {
    if (!isLassoing) return

    const handleMouseMove = (e: globalThis.MouseEvent) => {
      setLassoEnd({ x: e.clientX, y: e.clientY })
    }

    const handleMouseUp = () => {
      // Calculate which tiles intersect the lasso rectangle
      if (lassoRect && (lassoRect.width > 5 || lassoRect.height > 5)) {
        tileElementRefs.current.forEach((el, tileId) => {
          const tileRect = el.getBoundingClientRect()
          if (rectsIntersect(lassoRect, tileRect)) {
            selectTile(tileId)
          }
        })
      }
      setIsLassoing(false)
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isLassoing, lassoRect, selectTile])

  const setTileRef = useCallback((tileId: string, el: HTMLDivElement | null) => {
    if (el) {
      tileElementRefs.current.set(tileId, el)
    } else {
      tileElementRefs.current.delete(tileId)
    }
  }, [])

  // -- Floating action bar handlers ------------------------------------------
  const handleDeleteSelected = useCallback(() => {
    if (selectedTileIds.length === 0) return
    const ok = window.confirm(`Delete ${selectedTileIds.length} selected tile${selectedTileIds.length !== 1 ? 's' : ''}?`)
    if (!ok) return
    const idsToDelete = [...selectedTileIds]
    clearSelection()
    for (const id of idsToDelete) {
      deleteTile(id, pageId)
    }
  }, [selectedTileIds, clearSelection, deleteTile, pageId])

  // -- Grid column sizing ----------------------------------------------------
  const columnSize = Math.round((120 * gridZoom) / 100)

  // -- Derived ---------------------------------------------------------------
  const tileIds = useMemo(() => tiles.map((t) => t.id), [tiles])
  const draggedTile = activeDragId ? tiles.find((t) => t.id === activeDragId) : null

  return (
    <div className="relative">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <SortableContext items={tileIds} strategy={rectSortingStrategy}>
          <motion.div
            ref={gridContainerRef}
            onMouseDown={handleGridMouseDown}
            initial={reduceMotion ? 'animate' : 'initial'}
            animate="animate"
            exit="exit"
            className="grid"
            style={{
              gap: gridGap,
              gridTemplateColumns: columns
                ? `repeat(${columns}, minmax(0, 1fr))`
                : `repeat(auto-fill, minmax(${Math.max(columnSize * 1.5, 180)}px, 1fr))`,
              gridAutoRows: `${columnSize}px`,
              gridAutoFlow: 'row dense',
              contain: 'style',
            }}
          >
            {tiles.map((tile) => {
              const tileStyle: React.CSSProperties = {
                gridColumn: `span ${TILE_SPANS[tile.size][0]}`,
                gridRow: `span ${TILE_SPANS[tile.size][1]}`,
              }
              const tileContent = (
                <TileContextMenu tile={tile} onEdit={onEditTile}>
                  <div className="h-full">
                    <SortableTile
                      tile={tile}
                      isSelected={selectedTileIds.includes(tile.id)}
                      status={tileStatuses[tile.id] ?? 'idle'}
                      onSelect={handleSelect}
                      onExecute={handleExecute}
                      onEdit={onEditTile}
                    />
                  </div>
                </TileContextMenu>
              )

              // When reduceMotion is on, skip the framer-motion wrapper entirely
              // to avoid per-tile motion overhead on large dashboards.
              if (reduceMotion) {
                return (
                  <div
                    key={tile.id}
                    className="overflow-visible"
                    style={{
                      ...tileStyle,
                      // CSS-native lazy rendering: browser skips layout/paint for
                      // off-screen tiles. Works seamlessly with DnD because the
                      // DOM node is still present (just not rendered).
                      contentVisibility: 'auto',
                      containIntrinsicSize: `${columnSize * TILE_SPANS[tile.size][0]}px ${columnSize * TILE_SPANS[tile.size][1]}px`,
                    }}
                    ref={(el) => setTileRef(tile.id, el)}
                  >
                    {tileContent}
                  </div>
                )
              }

              return (
                <motion.div
                  key={tile.id}
                  variants={listItemVariants}
                  className="overflow-visible"
                  style={{
                    ...tileStyle,
                    contentVisibility: 'auto',
                    containIntrinsicSize: `${columnSize * TILE_SPANS[tile.size][0]}px ${columnSize * TILE_SPANS[tile.size][1]}px`,
                  }}
                  ref={(el) => setTileRef(tile.id, el)}
                >
                  {tileContent}
                </motion.div>
              )
            })}

            {/* Add tile button */}
            <motion.div variants={reduceMotion ? undefined : listItemVariants}>
              <AddTileButton onClick={onAddTile} />
            </motion.div>
          </motion.div>
        </SortableContext>

        {/* Drag overlay rendered in a portal */}
        {createPortal(
          <DragOverlay dropAnimation={null}>
            {draggedTile ? (
              <div
                style={{
                  width: columnSize * TILE_SPANS[draggedTile.size][0] + gridGap * (TILE_SPANS[draggedTile.size][0] - 1),
                  height: columnSize * TILE_SPANS[draggedTile.size][1] + gridGap * (TILE_SPANS[draggedTile.size][1] - 1),
                  boxShadow: 'var(--fr-shadow) var(--fr-shade)',
                  borderRadius: 'var(--fr-corner-panel)',
                  pointerEvents: 'none',
                }}
              >
                <Tile
                  tile={draggedTile}
                  isSelected={false}
                  onSelect={() => {}}
                  onExecute={() => {}}
                />
              </div>
            ) : null}
          </DragOverlay>,
          document.body
        )}
      </DndContext>

      {/* Lasso selection rectangle */}
      {lassoRect && isLassoing && createPortal(
        <div
          className="pointer-events-none fixed z-[9999]"
          style={{
            left: lassoRect.x,
            top: lassoRect.y,
            width: lassoRect.width,
            height: lassoRect.height,
            border: '1px solid var(--fr-control)',
            background: 'var(--fr-hover)',
            borderRadius: 2,
          }}
        />,
        document.body,
      )}

      {/* Floating action bar for multi-select */}
      <AnimatePresence>
        {selectedTileIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={transitions.fast}
            className={cn(
              'fixed bottom-8 left-1/2 -translate-x-1/2 z-50',
              'flex items-center gap-3 px-4 py-2.5',
              'rounded-panel',
              'bg-frost',
              'border border-edge',
              'shadow-over',
            )}
          >
            <span className="text-note font-medium text-text">
              {selectedTileIds.length} selected
            </span>
            <div className="w-px h-5 bg-line" />
            <button
              onClick={handleDeleteSelected}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-control',
                'text-note font-medium',
                'text-danger',
                'hover:bg-hover',
                'transition-colors duration-120',
              )}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
            <button
              onClick={clearSelection}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-control',
                'text-note font-medium',
                'text-text-2',
                'hover:bg-hover',
                'transition-colors duration-120',
              )}
            >
              <XCircle className="h-3.5 w-3.5" />
              Deselect all
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
