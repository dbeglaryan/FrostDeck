// ---------------------------------------------------------------------------
// FrostDeck  -  Webhook Store
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { nanoid } from 'nanoid'
import type { Webhook } from '@/types'
import { persistOrNotify } from '@/lib/persist-error'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type { AuthType, HttpMethod } from '@/types'
export type WebhookConfig = Webhook

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

interface WebhookState {
  webhooks: WebhookConfig[]
  _initialized: boolean
}

interface WebhookActions {
  init: () => Promise<void>
  addWebhook: (data: Omit<WebhookConfig, 'id' | 'createdAt' | 'updatedAt'>) => WebhookConfig
  updateWebhook: (id: string, updates: Partial<Omit<WebhookConfig, 'id' | 'createdAt'>>) => void
  deleteWebhook: (id: string) => void
  testWebhook: (id: string) => Promise<void>
}

export const useWebhookStore = create<WebhookState & WebhookActions>()(
  immer((set, get) => ({
    webhooks: [],
    _initialized: false,

    init: async () => {
      if (get()._initialized) return
      try {
        const rows = await window.api.webhooks.getAll().catch(() => [])
        set((state) => {
          state.webhooks = rows
          state._initialized = true
        })
      } catch (err) {
        console.error('Failed to load webhooks from database:', err)
        set((state) => { state._initialized = true })
      }
    },

    addWebhook: (data) => {
      const now = new Date().toISOString()
      const webhook: WebhookConfig = {
        id: nanoid(),
        ...data,
        createdAt: now,
        updatedAt: now,
      }
      set((state) => {
        state.webhooks.push(webhook)
      })
      persistOrNotify(window.api.webhooks.create(webhook), 'Failed to save webhook')
      return webhook
    },

    updateWebhook: (id, updates) => {
      const updatedAt = new Date().toISOString()
      set((state) => {
        const index = state.webhooks.findIndex((w) => w.id === id)
        if (index !== -1) {
          Object.assign(state.webhooks[index], updates, { updatedAt })
        }
      })
      persistOrNotify(window.api.webhooks.update(id, { ...updates, updatedAt }), 'Failed to save webhook update')
    },

    deleteWebhook: (id) => {
      set((state) => {
        state.webhooks = state.webhooks.filter((w) => w.id !== id)
      })
      persistOrNotify(window.api.webhooks.delete(id), 'Failed to delete webhook')
    },

    testWebhook: async (id) => {
      const webhook = get().webhooks.find((w) => w.id === id)
      if (!webhook) return

      try {
        // Fire the request in the MAIN process: it resolves the credential from
        // the vault, builds the auth header, and persists lastTestedAt/lastStatus.
        // The plaintext credential never enters the renderer.
        const result = await window.api.webhooks.test(id)

        const updatedAt = new Date().toISOString()
        set((state) => {
          const w = state.webhooks.find((w) => w.id === id)
          if (w) {
            w.lastTestedAt = updatedAt
            w.lastStatus = result.status
            w.updatedAt = updatedAt
          }
        })
      } catch (err) {
        console.error('[Webhook Test] Request failed:', err)
        const updatedAt = new Date().toISOString()
        set((state) => {
          const w = state.webhooks.find((w) => w.id === id)
          if (w) {
            w.lastTestedAt = updatedAt
            w.lastStatus = 0
            w.updatedAt = updatedAt
          }
        })
        persistOrNotify(window.api.webhooks.update(id, { lastTestedAt: updatedAt, lastStatus: 0, updatedAt }), 'Failed to save webhook test result')
      }
    },
  }))
)
