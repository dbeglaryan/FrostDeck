// ---------------------------------------------------------------------------
// FrostDeck  -  Tile Store  (with undo / redo + database persistence)
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { nanoid } from 'nanoid'
import type { Tile, TileType, TileSize, IconConfig } from '@/types'
import { persistOrNotify } from '@/lib/persist-error'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Serialisable snapshot used for undo / redo */
type TileSnapshot = Record<string, Tile[]>

interface TileState {
  /** Tiles keyed by pageId */
  tiles: Record<string, Tile[]>
  /** Undo history */
  _undoStack: TileSnapshot[]
  /** Redo history */
  _redoStack: TileSnapshot[]
  _initialized: boolean
  tileStatuses: Record<string, 'idle' | 'running' | 'success' | 'error'>
}

interface TileActions {
  // Init
  init: () => Promise<void>

  // CRUD
  addTile: (
    pageId: string,
    data: {
      type: TileType
      name: string
      description?: string
      icon?: IconConfig
      size?: TileSize
      color?: string
      config?: Record<string, unknown>
      tags?: string[]
    }
  ) => Tile
  updateTile: (tileId: string, pageId: string, updates: Partial<Omit<Tile, 'id' | 'pageId' | 'createdAt'>>) => void
  deleteTile: (tileId: string, pageId: string) => void
  reorderTiles: (pageId: string, orderedIds: string[]) => void
  duplicateTile: (tileId: string, pageId: string) => Tile | null
  moveTileToPage: (tileId: string, fromPageId: string, toPageId: string) => void

  // Batch helpers
  setTilesForPage: (pageId: string, tiles: Tile[]) => void

  // Undo / redo
  pushSnapshot: () => void
  undo: () => void
  redo: () => void
  canUndo: () => boolean
  canRedo: () => boolean
  setTileStatus: (tileId: string, status: 'idle' | 'running' | 'success' | 'error') => void
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const MAX_UNDO = 50

function cloneSnapshot(tiles: Record<string, Tile[]>): TileSnapshot {
  const out: TileSnapshot = {}
  for (const [pageId, list] of Object.entries(tiles)) {
    out[pageId] = list.map((t) => ({ ...t, tags: [...t.tags] }))
  }
  return out
}

// ---------------------------------------------------------------------------
// Selectors
// ---------------------------------------------------------------------------

/** Use outside of selectors — for use in useMemo, not directly in useTileStore */
export function getTilesForPage(tiles: Record<string, Tile[]>, pageId: string): Tile[] {
  const arr = tiles[pageId]
  if (!arr || arr.length === 0) return EMPTY_TILES
  return arr.slice().sort((a, b) => a.order - b.order)
}

const EMPTY_TILES: Tile[] = []

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useTileStore = create<TileState & TileActions>()(
  immer((set, get) => ({
    tiles: {},
    _undoStack: [],
    _redoStack: [],
    _initialized: false,
    tileStatuses: {},

    // -----------------------------------------------------------------------
    // Init
    // -----------------------------------------------------------------------

    init: async () => {
      if (get()._initialized) return
      try {
        const allTiles = await window.api.tiles.getAll().catch((): TileSnapshot => ({}))
        // The preload sends pageId — but we want ALL tiles grouped.
        // If the IPC returns an array (per-page), we handle that.
        // If it returns a Record (all tiles), use directly.
        if (allTiles && typeof allTiles === 'object' && !Array.isArray(allTiles)) {
          set((s) => {
            s.tiles = allTiles
            s._initialized = true
          })
        } else {
          set((s) => { s._initialized = true })
        }
      } catch (err) {
        console.error('Failed to load tiles from database:', err)
        set((s) => { s._initialized = true })
      }
    },

    // -----------------------------------------------------------------------
    // CRUD
    // -----------------------------------------------------------------------

    addTile: (pageId, data) => {
      const now = new Date().toISOString()
      const existing = get().tiles[pageId] ?? []
      const tile: Tile = {
        id: nanoid(12),
        pageId,
        type: data.type,
        name: data.name,
        description: data.description ?? '',
        icon: data.icon ?? { type: 'lucide', value: 'Zap' },
        size: data.size ?? '1x1',
        color: data.color ?? '',
        order: existing.length,
        config: data.config ?? {},
        tags: data.tags ?? [],
        favorite: false,
        confirmBeforeRun: false,
        disabled: false,
        createdAt: now,
        updatedAt: now,
      }

      get().pushSnapshot()
      set((s) => {
        if (!s.tiles[pageId]) s.tiles[pageId] = []
        s.tiles[pageId].push(tile)
      })

      persistOrNotify(window.api.tiles.create(tile), 'Failed to save tile')
      return tile
    },

    updateTile: (tileId, pageId, updates) => {
      get().pushSnapshot()
      set((s) => {
        const list = s.tiles[pageId]
        if (!list) return
        const tile = list.find((t) => t.id === tileId)
        if (tile) {
          Object.assign(tile, updates, { updatedAt: new Date().toISOString() })
        }
      })
      persistOrNotify(
        window.api.tiles.update(tileId, { ...updates, updatedAt: new Date().toISOString() }),
        'Failed to save tile update',
      )
    },

    deleteTile: (tileId, pageId) => {
      get().pushSnapshot()
      set((s) => {
        const list = s.tiles[pageId]
        if (!list) return
        const idx = list.findIndex((t) => t.id === tileId)
        if (idx !== -1) {
          list.splice(idx, 1)
          list.forEach((t, i) => {
            t.order = i
          })
        }
      })
      persistOrNotify(window.api.tiles.delete(tileId), 'Failed to delete tile')
    },

    reorderTiles: (pageId, orderedIds) => {
      get().pushSnapshot()
      set((s) => {
        const list = s.tiles[pageId]
        if (!list) return
        const lookup = new Map(list.map((t) => [t.id, t]))
        const reordered: Tile[] = []
        for (const id of orderedIds) {
          const tile = lookup.get(id)
          if (tile) {
            tile.order = reordered.length
            tile.updatedAt = new Date().toISOString()
            reordered.push(tile)
          }
        }
        s.tiles[pageId] = reordered
      })
      persistOrNotify(window.api.tiles.reorder(pageId, orderedIds), 'Failed to save tile order')
    },

    duplicateTile: (tileId, pageId) => {
      const list = get().tiles[pageId]
      if (!list) return null
      const source = list.find((t) => t.id === tileId)
      if (!source) return null

      const now = new Date().toISOString()
      const clone: Tile = {
        ...source,
        id: nanoid(12),
        name: `${source.name} (copy)`,
        order: list.length,
        tags: [...source.tags],
        config: { ...source.config },
        createdAt: now,
        updatedAt: now,
      }

      get().pushSnapshot()
      set((s) => {
        if (!s.tiles[pageId]) s.tiles[pageId] = []
        s.tiles[pageId].push(clone)
      })

      persistOrNotify(window.api.tiles.create(clone), 'Failed to save duplicated tile')
      return clone
    },

    moveTileToPage: (tileId, fromPageId, toPageId) => {
      get().pushSnapshot()
      const movedTile: Tile | undefined = (() => {
        const list = get().tiles[fromPageId]
        return list?.find((t) => t.id === tileId)
      })()

      set((s) => {
        const fromList = s.tiles[fromPageId]
        if (!fromList) return
        const idx = fromList.findIndex((t) => t.id === tileId)
        if (idx === -1) return

        const [tile] = fromList.splice(idx, 1)
        // Re-index the source page
        fromList.forEach((t, i) => {
          t.order = i
        })

        // Add to destination
        if (!s.tiles[toPageId]) s.tiles[toPageId] = []
        tile.pageId = toPageId
        tile.order = s.tiles[toPageId].length
        tile.updatedAt = new Date().toISOString()
        s.tiles[toPageId].push(tile)
      })

      if (movedTile) {
        persistOrNotify(
          window.api.tiles.update(tileId, { pageId: toPageId, updatedAt: new Date().toISOString() }),
          'Failed to save tile move',
        )
      }
    },

    setTilesForPage: (pageId, tiles) =>
      set((s) => {
        s.tiles[pageId] = tiles
      }),

    // -----------------------------------------------------------------------
    // Undo / Redo
    // -----------------------------------------------------------------------

    pushSnapshot: () =>
      set((s) => {
        s._undoStack.push(cloneSnapshot(s.tiles))
        if (s._undoStack.length > MAX_UNDO) {
          s._undoStack.shift()
        }
        // Any new mutation clears the redo stack
        s._redoStack = []
      }),

    undo: () =>
      set((s) => {
        const prev = s._undoStack.pop()
        if (!prev) return
        s._redoStack.push(cloneSnapshot(s.tiles))
        s.tiles = prev
      }),

    redo: () =>
      set((s) => {
        const next = s._redoStack.pop()
        if (!next) return
        s._undoStack.push(cloneSnapshot(s.tiles))
        s.tiles = next
      }),

    canUndo: () => get()._undoStack.length > 0,
    canRedo: () => get()._redoStack.length > 0,

    setTileStatus: (tileId, status) =>
      set((s) => {
        s.tileStatuses[tileId] = status
      }),
  }))
)
