// ---------------------------------------------------------------------------
// FrostDeck  -  Core Tile Component
// ---------------------------------------------------------------------------

import React, { useCallback, useRef, useState, type MouseEvent } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, Loader2, TriangleAlert, Pencil, Copy, Pin, PinOff } from 'lucide-react'
import type { Tile as TileType, TileSize } from '@/types'
import { cn } from '@/lib/utils'
import { transitions } from '@/design-system/animations'
import { useTileStore } from '@/stores/tileStore'
import { TileIcon } from './TileIcon'
import type { TileIconSize } from './TileIcon'
import { ClockWidget } from './widgets/ClockWidget'
import { SystemMonitorWidget } from './widgets/SystemMonitorWidget'
import { NotesWidget } from './widgets/NotesWidget'
import { CountdownWidget } from './widgets/CountdownWidget'
import { WebpageWidget } from './widgets/WebpageWidget'
import { WeatherWidget } from './widgets/WeatherWidget'

// ---------------------------------------------------------------------------
// Size helpers
// ---------------------------------------------------------------------------

/** Map TileSize to CSS grid span values [colSpan, rowSpan] */
export const TILE_SPANS: Record<TileSize, [number, number]> = {
  '1x1': [1, 1],
  '2x1': [2, 1],
  '1x2': [1, 2],
  '2x2': [2, 2],
  '3x1': [3, 1],
  '3x2': [3, 2],
  '4x1': [4, 1],
}

function iconSizeForTile(size: TileSize): TileIconSize {
  const [cols, rows] = TILE_SPANS[size]
  if (cols >= 3 || rows >= 2) return 'lg'
  if (cols === 2) return 'md'
  return 'md'
}

/** Every tile got this colour before a tile could have none, so nobody chose it. */
const FORMER_DEFAULT = '#7c3aed'

function isWide(size: TileSize): boolean {
  const [cols] = TILE_SPANS[size]
  return cols >= 2
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type TileStatus = 'idle' | 'running' | 'success' | 'error'

export interface TileProps {
  tile: TileType
  isSelected: boolean
  status?: TileStatus
  style?: React.CSSProperties
  className?: string
  onSelect: (id: string, e: MouseEvent) => void
  onExecute: (tile: TileType) => void
  /** Optional callback to open the tile editor (triggered by double-click) */
  onEdit?: (tile: TileType) => void
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function TileComponent({
  tile,
  isSelected,
  status = 'idle',
  style,
  className,
  onSelect,
  onExecute,
  onEdit,
}: TileProps) {
  const ref = useRef<HTMLDivElement>(null)
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Quick-actions overlay shown after 500ms hover. Avoids cluttering the
  // resting state but gives power users a faster path than right-click.
  const [showQuickActions, setShowQuickActions] = useState(false)
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleMouseEnter = useCallback(() => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    hoverTimerRef.current = setTimeout(() => setShowQuickActions(true), 500)
  }, [])

  const handleMouseLeave = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
    setShowQuickActions(false)
  }, [])

  // -- Handlers (single-click / double-click differentiation) ----------------
  const handleClick = useCallback(
    (e: MouseEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) {
        // Multi-select bypass — execute immediately
        if (clickTimerRef.current) {
          clearTimeout(clickTimerRef.current)
          clickTimerRef.current = null
        }
        onSelect(tile.id, e)
        return
      }

      if (clickTimerRef.current) {
        // Second click arrived before timer fired — treat as double-click
        clearTimeout(clickTimerRef.current)
        clickTimerRef.current = null
        if (onEdit) {
          onEdit(tile)
        }
      } else {
        // First click — set a timer; if it fires without a second click, execute
        clickTimerRef.current = setTimeout(() => {
          clickTimerRef.current = null
          // Don't execute non-executable tiles (widgets, groups, separators)
          if (!isNonExecutable) {
            onExecute(tile)
          }
        }, 250)
      }
    },
    [tile, onSelect, onExecute, onEdit]
  )

  // -- Derived state ---------------------------------------------------------
  const wide = isWide(tile.size)

  const isSeparator = tile.type === 'separator'
  const isNonExecutable = isSeparator || tile.type === 'group' || tile.type.startsWith('widget-')

  return (
    <motion.div
      ref={ref}
      layout
      transition={transitions.fast}
      data-status={status}
      data-selected={isSelected || undefined}
      onMouseEnter={isSeparator ? undefined : handleMouseEnter}
      onMouseLeave={isSeparator ? undefined : handleMouseLeave}
      onClick={isSeparator ? undefined : handleClick}
      className={cn(
        'group relative h-full select-none',
        isSeparator ? 'cursor-default' : 'deck-tile cursor-pointer',
        className
      )}
      style={style}
    >
      {/* Content */}
      {tile.type === 'separator' ? (
        <div className="relative z-[1] flex h-full items-center px-3">
          <div className="relative w-full flex items-center">
            {/* Horizontal line */}
            <div
              className="absolute inset-x-0 top-1/2 -translate-y-1/2"
              style={{ borderTop: '1px solid var(--fr-line)' }}
            />
            {/* Optional label pill */}
            {tile.name && (
              <span
                className={cn(
                  'relative z-[1] mx-auto',
                  'bg-clear px-2.5 text-small text-text-3',
                )}
              >
                {tile.name}
              </span>
            )}
          </div>
        </div>
      ) : tile.type === 'widget-clock' ? (
        <div className="relative z-[1] h-full">
          <ClockWidget tile={tile} />
        </div>
      ) : tile.type === 'widget-system' ? (
        <div className="relative z-[1] h-full">
          <SystemMonitorWidget tile={tile} />
        </div>
      ) : tile.type === 'widget-notes' ? (
        <div className="relative z-[1] h-full">
          <NotesWidget tile={tile} />
        </div>
      ) : tile.type === 'widget-countdown' ? (
        <div className="relative z-[1] h-full">
          <CountdownWidget tile={tile} />
        </div>
      ) : tile.type === 'widget-weather' ? (
        <div className="relative z-[1] h-full">
          <WeatherWidget tile={tile} />
        </div>
      ) : tile.type === 'widget-webpage' ? (
        <div className="relative z-[1] h-full">
          <WebpageWidget config={tile.config} />
        </div>
      ) : (
      <div
        className={cn(
          'relative z-[1] flex h-full p-3',
          wide
            ? 'flex-row items-center gap-3'
            : 'flex-col items-center justify-center gap-2'
        )}
      >
        {/* Icon */}
        <div
          className={cn(
            'flex shrink-0 items-center justify-center',
            wide ? 'w-10 h-10' : ''
          )}
        >
          <TileIcon
            icon={tile.icon}
            size={iconSizeForTile(tile.size)}
            className="text-text"
            tileType={tile.type}
            tileTarget={tile.config.target as string | undefined}
          />
        </div>

        {/* Text */}
        <div className={cn('min-w-0', wide ? 'flex-1' : 'w-full text-center')}>
          <p
            className={cn(
              'truncate font-medium text-text',
              wide ? 'text-note' : 'text-small'
            )}
          >
            {tile.name}
          </p>
          {tile.description && wide && (
            <p className="truncate text-small text-text-3 mt-0.5">
              {tile.description}
            </p>
          )}
        </div>
      </div>
      )}

      {/* Selected checkmark badge */}
      {isSelected && (
        <Check className="absolute right-2 top-2 z-20 size-4 text-accent" strokeWidth={2.5} aria-label="Picked" />
      )}

      {/* Favorite indicator */}
      {tile.favorite && !isSelected && !showQuickActions && (
        <div className="absolute top-1.5 right-1.5 z-20 text-text-3" title="Pinned">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
          </svg>
        </div>
      )}

      {/* Quick actions overlay (hover-revealed after 500ms) */}
      <AnimatePresence>
        {showQuickActions && !isSelected && !isSeparator && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={transitions.fast}
            className="absolute top-1 right-1 z-30 flex items-center gap-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            {onEdit && (
              <button
                aria-label="Edit tile"
                title="Edit"
                onClick={(e) => {
                  e.stopPropagation()
                  onEdit(tile)
                }}
                className="flex size-6 items-center justify-center rounded-check border border-edge bg-over text-text-2 hover:border-control hover:text-text"
              >
                <Pencil size={12} />
              </button>
            )}
            <button
              aria-label="Duplicate tile"
              title="Duplicate"
              onClick={(e) => {
                e.stopPropagation()
                useTileStore.getState().duplicateTile(tile.id, tile.pageId)
              }}
              className="flex size-6 items-center justify-center rounded-check border border-edge bg-over text-text-2 hover:border-control hover:text-text"
            >
              <Copy size={12} />
            </button>
            <button
              aria-label={tile.favorite ? 'Unpin tile' : 'Pin tile'}
              title={tile.favorite ? 'Unpin' : 'Pin'}
              onClick={(e) => {
                e.stopPropagation()
                useTileStore.getState().updateTile(tile.id, tile.pageId, { favorite: !tile.favorite })
              }}
              className={cn(
                'flex size-6 items-center justify-center rounded-check border border-edge bg-over hover:border-control hover:text-text',
                tile.favorite ? 'text-accent' : 'text-text-2',
              )}
            >
              {tile.favorite ? <PinOff size={12} /> : <Pin size={12} />}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* How the last run went, in words */}
      {!isSeparator && status !== 'idle' && (
        <span
          role="status"
          className={cn(
            'absolute bottom-1.5 left-1.5 z-10 flex items-center gap-1 rounded-check bg-over px-1.5 text-small',
            status === 'success' ? 'text-ok' : status === 'error' ? 'text-danger' : 'text-text'
          )}
        >
          {status === 'running' && <Loader2 className="size-3 animate-spin text-accent" aria-hidden />}
          {status === 'success' && <Check className="size-3" aria-hidden />}
          {status === 'error' && <TriangleAlert className="size-3" aria-hidden />}
          {status === 'running' ? 'Running' : status === 'success' ? 'Done' : 'Problem'}
        </span>
      )}

      {/* The colour the person chose for this tile: a small dot, so it stays theirs and stays quiet */}
      {tile.color && tile.color !== FORMER_DEFAULT && !isSeparator && (
        <span
          className="absolute left-2 top-2 z-10 size-2 rounded-full"
          style={{ backgroundColor: tile.color }}
          aria-hidden
        />
      )}
    </motion.div>
  )
}

// ---------------------------------------------------------------------------
// Memoized export with custom comparator
// ---------------------------------------------------------------------------

export const Tile = React.memo(TileComponent, (prev, next) => {
  return (
    prev.tile.id === next.tile.id &&
    prev.tile.updatedAt === next.tile.updatedAt &&
    prev.tile.color === next.tile.color &&
    prev.isSelected === next.isSelected &&
    prev.status === next.status &&
    prev.style === next.style &&
    prev.className === next.className &&
    prev.onEdit === next.onEdit
  )
})
