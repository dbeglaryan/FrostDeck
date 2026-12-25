// ---------------------------------------------------------------------------
// FrostDeck  -  UI State Store
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { nanoid } from 'nanoid'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Toast {
  id: string
  title: string
  description?: string
  variant: 'default' | 'success' | 'error' | 'warning'
  duration?: number
}

interface DragState {
  isDragging: boolean
  draggedTileId: string | null
}

interface UIState {
  // NOTE: sidebarCollapsed lives in `settingsStore` so it persists across
  // restarts. Do not re-add it here.
  commandPaletteOpen: boolean
  aiTileBuilderOpen: boolean
  selectedTileIds: string[]
  dragState: DragState
  activeModal: string | null
  toasts: Toast[]
  notificationCount: number
}

interface UIActions {
  toggleCommandPalette: () => void
  setCommandPaletteOpen: (open: boolean) => void

  setAiTileBuilderOpen: (open: boolean) => void

  selectTile: (id: string) => void
  deselectTile: (id: string) => void
  toggleTileSelection: (id: string) => void
  clearSelection: () => void

  setDragState: (state: Partial<DragState>) => void

  openModal: (modalId: string) => void
  closeModal: () => void

  addToast: (toast: Omit<Toast, 'id'>) => string
  removeToast: (id: string) => void

  setNotificationCount: (count: number) => void
  incrementNotifications: () => void
  clearNotifications: () => void
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useUIStore = create<UIState & UIActions>()(
  immer((set) => ({
    // -- State --
    commandPaletteOpen: false,
    aiTileBuilderOpen: false,
    selectedTileIds: [],
    dragState: { isDragging: false, draggedTileId: null },
    activeModal: null,
    toasts: [],
    notificationCount: 0,

    // -- Command Palette --
    toggleCommandPalette: () =>
      set((s) => {
        s.commandPaletteOpen = !s.commandPaletteOpen
      }),
    setCommandPaletteOpen: (open) =>
      set((s) => {
        s.commandPaletteOpen = open
      }),

    setAiTileBuilderOpen: (open) =>
      set((s) => {
        s.aiTileBuilderOpen = open
      }),

    // -- Tile Selection (array-backed, behaves like a Set) --
    selectTile: (id) =>
      set((s) => {
        if (!s.selectedTileIds.includes(id)) {
          s.selectedTileIds.push(id)
        }
      }),
    deselectTile: (id) =>
      set((s) => {
        const idx = s.selectedTileIds.indexOf(id)
        if (idx !== -1) s.selectedTileIds.splice(idx, 1)
      }),
    toggleTileSelection: (id) =>
      set((s) => {
        const idx = s.selectedTileIds.indexOf(id)
        if (idx === -1) {
          s.selectedTileIds.push(id)
        } else {
          s.selectedTileIds.splice(idx, 1)
        }
      }),
    clearSelection: () =>
      set((s) => {
        s.selectedTileIds = []
      }),

    // -- Drag --
    setDragState: (partial) =>
      set((s) => {
        Object.assign(s.dragState, partial)
      }),

    // -- Modals --
    openModal: (modalId) =>
      set((s) => {
        s.activeModal = modalId
      }),
    closeModal: () =>
      set((s) => {
        s.activeModal = null
      }),

    // -- Toasts --
    addToast: (toast) => {
      const id = nanoid(8)
      set((s) => {
        s.toasts.push({ ...toast, id })
      })
      return id
    },
    removeToast: (id) =>
      set((s) => {
        const idx = s.toasts.findIndex((t) => t.id === id)
        if (idx !== -1) s.toasts.splice(idx, 1)
      }),

    // -- Notifications --
    setNotificationCount: (count) =>
      set((s) => {
        s.notificationCount = count
      }),
    incrementNotifications: () =>
      set((s) => {
        s.notificationCount += 1
      }),
    clearNotifications: () =>
      set((s) => {
        s.notificationCount = 0
      }),
  }))
)
