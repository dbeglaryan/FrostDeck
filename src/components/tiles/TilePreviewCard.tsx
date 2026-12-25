// ---------------------------------------------------------------------------
// FrostDeck  -  Tile Preview Card (live preview inside TileEditor)
// ---------------------------------------------------------------------------
// Mirrors the look of a real dashboard tile so the user sees exactly what
// their tile will look like as they fill out the form. The preview's
// aspect ratio reflects the chosen TileSize (1×1 square vs 4×1 wide strip
// vs 1×2 tall etc.) so size changes are visually obvious.
// ---------------------------------------------------------------------------

import type { IconConfig, TileSize, TileType } from '@/types'
import { TileIcon } from './TileIcon'
import { cn } from '@/lib/utils'

interface TilePreviewCardProps {
  name: string
  description: string
  type: TileType
  target: string
  icon: IconConfig
  size: TileSize
  color: string
}

// ---------------------------------------------------------------------------
// Size math: fit the selected aspect ratio inside a bounded box so the
// preview stays header-sized but still communicates the tile's real shape.
// ---------------------------------------------------------------------------

const SIZE_GRID: Record<TileSize, { cols: number; rows: number }> = {
  '1x1': { cols: 1, rows: 1 },
  '2x1': { cols: 2, rows: 1 },
  '1x2': { cols: 1, rows: 2 },
  '2x2': { cols: 2, rows: 2 },
  '3x1': { cols: 3, rows: 1 },
  '3x2': { cols: 3, rows: 2 },
  '4x1': { cols: 4, rows: 1 },
}

const MAX_W = 170
const MAX_H = 92

/** Compute the visual pixel dimensions of the preview for a given tile size. */
function previewDims(size: TileSize): { w: number; h: number } {
  const { cols, rows } = SIZE_GRID[size] ?? SIZE_GRID['1x1']
  const aspect = cols / rows // width ÷ height
  // First try: fill the max width, let height fall out
  let w = MAX_W
  let h = Math.round(w / aspect)
  // If that exceeds the max height (tall tiles like 1×2), cap by height instead
  if (h > MAX_H) {
    h = MAX_H
    w = Math.round(h * aspect)
  }
  return { w, h }
}

export function TilePreviewCard({ name, description, type, target, icon, size, color }: TilePreviewCardProps) {
  const isSeparator = type === 'separator'
  const displayName = name.trim() || (isSeparator ? '' : 'Untitled tile')

  if (isSeparator) {
    return (
      <div className="flex items-center gap-3 w-[170px]">
        <span className="h-px flex-1 bg-line" />
        {displayName && (
          <span className="text-small text-text-3">
            {displayName}
          </span>
        )}
        <span className="h-px flex-1 bg-line" />
      </div>
    )
  }

  const { w, h } = previewDims(size)

  // Adapt the interior layout when the tile is thin (short height) or narrow
  // (tiny width). The real rendered tile does the same at these sizes.
  const isThin = h < 58     // e.g. 4x1, 3x1 — single-line horizontal layout
  const isNarrow = w < 70   // e.g. 1x2 — stacked icon + name, no description

  // Scale the icon swatch in proportion to the preview size
  const iconBoxPx = isThin ? 22 : isNarrow ? 24 : 28

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={cn(
          'relative rounded-panel border overflow-hidden',
          'bg-over',
          'border-edge',
          'transition-[width,height]',
        )}
        style={{
          width: w,
          height: h,
          boxShadow: '0 2px 10px -4px rgba(0,0,0,0.15)',
        }}
      >
        {/* Color accent rail (matches the real Tile component) */}
        <div
          className="absolute left-0 top-0 bottom-0 w-[3px]"
          style={{ background: color }}
        />

        {isThin ? (
          // Wide-and-short: icon left, name right, single line
          <div className="flex items-center h-full gap-2 px-2 pl-3">
            <div
              className="shrink-0 rounded-small flex items-center justify-center"
              style={{ width: iconBoxPx, height: iconBoxPx, background: `${color}18`, color }}
            >
              <TileIcon icon={icon} size="xs" tileType={type} tileTarget={target} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-small font-medium text-text truncate">
                {displayName}
              </div>
            </div>
          </div>
        ) : isNarrow ? (
          // Tall-and-narrow: icon top, name below, centered
          <div className="flex flex-col items-center justify-center h-full gap-1 px-1 pt-2">
            <div
              className="shrink-0 rounded-small flex items-center justify-center"
              style={{ width: iconBoxPx, height: iconBoxPx, background: `${color}18`, color }}
            >
              <TileIcon icon={icon} size="xs" tileType={type} tileTarget={target} />
            </div>
            <div className="text-small font-medium text-text truncate max-w-full text-center">
              {displayName}
            </div>
          </div>
        ) : (
          // Default: icon top-left, name + description bottom
          <div className="flex flex-col h-full p-2.5 pl-3 gap-1 justify-between">
            <div
              className="shrink-0 rounded-small flex items-center justify-center"
              style={{ width: iconBoxPx, height: iconBoxPx, background: `${color}18`, color }}
            >
              <TileIcon icon={icon} size="sm" tileType={type} tileTarget={target} />
            </div>
            <div className="min-w-0">
              <div className="text-small font-medium text-text truncate leading-tight">
                {displayName}
              </div>
              {description && (
                <div className="text-small text-text-3 truncate leading-tight mt-0.5">
                  {description}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 text-small text-text-3">
        <span>{size}</span>
        <span className="opacity-40">·</span>
        <span>{type.replace('-', ' ')}</span>
      </div>
    </div>
  )
}
