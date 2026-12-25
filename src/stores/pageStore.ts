// ---------------------------------------------------------------------------
// FrostDeck  -  Page Store  (with database persistence)
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { nanoid } from 'nanoid'
import type { Page, IconConfig } from '@/types'
import { persistOrNotify } from '@/lib/persist-error'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface PageState {
  pages: Page[]
  activePageId: string | null
  isLoading: boolean
  _initialized: boolean
}

interface PageActions {
  init: () => Promise<void>
  setActivePage: (id: string) => void
  addPage: (name: string, icon?: IconConfig) => Page
  updatePage: (id: string, updates: Partial<Omit<Page, 'id' | 'createdAt'>>) => void
  deletePage: (id: string) => void
  reorderPages: (orderedIds: string[]) => void
  setPages: (pages: Page[]) => void
  setLoading: (loading: boolean) => void
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createPage(name: string, order: number, icon?: IconConfig): Page {
  const now = new Date().toISOString()
  return {
    id: nanoid(12),
    name,
    icon: icon ?? { type: 'lucide', value: 'LayoutGrid' },
    order,
    locked: false,
    createdAt: now,
    updatedAt: now,
  }
}

export const defaultHomePage = createPage('Home', 0, { type: 'lucide', value: 'Home' })

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const usePageStore = create<PageState & PageActions>()(
  immer((set, get) => ({
    // -- State --
    pages: [defaultHomePage],
    activePageId: defaultHomePage.id,
    isLoading: false,
    _initialized: false,

    // -- Actions --

    init: async () => {
      if (get()._initialized) return
      try {
        set((s) => { s.isLoading = true })
        const pages: Page[] = await window.api.pages.getAll()
        set((s) => {
          s.pages = pages.length > 0 ? pages : [defaultHomePage]
          s.activePageId = s.pages[0]?.id ?? null
          s.isLoading = false
          s._initialized = true
        })
      } catch (err) {
        console.error('Failed to load pages from database:', err)
        set((s) => { s.isLoading = false; s._initialized = true })
      }
    },

    setActivePage: (id) =>
      set((s) => {
        if (s.pages.some((p) => p.id === id)) {
          s.activePageId = id
        }
      }),

    addPage: (name, icon) => {
      const page = createPage(name, get().pages.length, icon)
      set((s) => {
        s.pages.push(page)
      })
      persistOrNotify(window.api.pages.create(page), 'Failed to save page')
      return page
    },

    updatePage: (id, updates) => {
      set((s) => {
        const page = s.pages.find((p) => p.id === id)
        if (page) {
          Object.assign(page, updates, { updatedAt: new Date().toISOString() })
        }
      })
      persistOrNotify(
        window.api.pages.update(id, { ...updates, updatedAt: new Date().toISOString() }),
        'Failed to save page update',
      )
    },

    deletePage: (id) => {
      set((s) => {
        const idx = s.pages.findIndex((p) => p.id === id)
        if (idx === -1) return

        s.pages.splice(idx, 1)

        // Re-index order
        s.pages.forEach((p, i) => {
          p.order = i
        })

        // If we deleted the active page, fall back to the first page
        if (s.activePageId === id) {
          s.activePageId = s.pages[0]?.id ?? null
        }
      })
      persistOrNotify(window.api.pages.delete(id), 'Failed to delete page')
    },

    reorderPages: (orderedIds) => {
      set((s) => {
        const lookup = new Map(s.pages.map((p) => [p.id, p]))
        const reordered: Page[] = []
        for (const id of orderedIds) {
          const page = lookup.get(id)
          if (page) {
            page.order = reordered.length
            page.updatedAt = new Date().toISOString()
            reordered.push(page)
          }
        }
        s.pages = reordered
      })
      persistOrNotify(window.api.pages.reorder(orderedIds), 'Failed to save page order')
    },

    setPages: (pages) =>
      set((s) => {
        s.pages = pages
        if (!pages.some((p) => p.id === s.activePageId)) {
          s.activePageId = pages[0]?.id ?? null
        }
      }),

    setLoading: (loading) =>
      set((s) => {
        s.isLoading = loading
      }),
  }))
)
