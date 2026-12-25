// ---------------------------------------------------------------------------
// FrostDeck  -  Snippet Store
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { nanoid } from 'nanoid'
import type { Snippet } from '@/types'
import { persistOrNotify } from '@/lib/persist-error'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type { Snippet, SnippetLanguage } from '@/types'

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

interface SnippetState {
  snippets: Snippet[]
  _initialized: boolean
}

interface SnippetActions {
  init: () => Promise<void>
  addSnippet: (data: Omit<Snippet, 'id' | 'createdAt' | 'updatedAt'>) => Snippet
  updateSnippet: (id: string, updates: Partial<Omit<Snippet, 'id' | 'createdAt'>>) => void
  deleteSnippet: (id: string) => void
  getAll: () => Snippet[]
}

export const useSnippetStore = create<SnippetState & SnippetActions>()(
  immer((set, get) => ({
    snippets: [],
    _initialized: false,

    init: async () => {
      if (get()._initialized) return
      try {
        const rows = await window.api.snippets.getAll().catch(() => [])
        set((state) => {
          state.snippets = rows
          state._initialized = true
        })
      } catch (err) {
        console.error('Failed to load snippets from database:', err)
        set((state) => { state._initialized = true })
      }
    },

    addSnippet: (data) => {
      const now = new Date().toISOString()
      const snippet: Snippet = {
        id: nanoid(),
        ...data,
        createdAt: now,
        updatedAt: now,
      }
      set((state) => {
        state.snippets.push(snippet)
      })
      persistOrNotify(window.api.snippets.create(snippet), 'Failed to save snippet')
      return snippet
    },

    updateSnippet: (id, updates) => {
      const updatedAt = new Date().toISOString()
      set((state) => {
        const index = state.snippets.findIndex((s) => s.id === id)
        if (index !== -1) {
          Object.assign(state.snippets[index], updates, { updatedAt })
        }
      })
      persistOrNotify(window.api.snippets.update(id, { ...updates, updatedAt }), 'Failed to save snippet update')
    },

    deleteSnippet: (id) => {
      set((state) => {
        state.snippets = state.snippets.filter((s) => s.id !== id)
      })
      persistOrNotify(window.api.snippets.delete(id), 'Failed to delete snippet')
    },

    getAll: () => get().snippets,
  }))
)
