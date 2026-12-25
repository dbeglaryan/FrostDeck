// ---------------------------------------------------------------------------
// FrostDeck  -  Settings Store  (with database persistence)
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import type { AppSettings } from '@/types'
import { persistOrNotify } from '@/lib/persist-error'

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

const defaultSettings: AppSettings = {
  sidebarPosition: 'left',
  sidebarCollapsed: false,
  gridGap: 12,
  gridZoom: 100,
  tileGridColumns: 6,
  showGridOverlay: false,
  globalHotkey: 'CommandOrControl+Shift+Space',
  minimizeToTray: true,
  startWithOS: false,
  alwaysOnTop: false,
  webhookBindLan: false,
  webhookAuthToken: '',
  showInTaskbar: true,
  language: 'en',
  reduceMotion: false,
  reduceTransparency: false,
  highContrast: false,
  defaultTileSize: '1x1',
  confirmBeforeRun: false,
  defaultScriptTimeout: 30,
  notifyOnCompletion: true,
  hotkeyToggle: 'CommandOrControl+Space',
  hotkeyCommandPalette: 'CommandOrControl+Shift+K',
  hotkeyQuickRecord: 'CommandOrControl+Shift+R',
  onboardingCompleted: false,
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SettingsState {
  settings: AppSettings
  _initialized: boolean
}

interface SettingsActions {
  init: () => Promise<void>
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void
  resetSettings: () => void
  setSettings: (settings: Partial<AppSettings>) => void
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useSettingsStore = create<SettingsState & SettingsActions>()(
  immer((set, get) => ({
    settings: { ...defaultSettings },
    _initialized: false,

    init: async () => {
      if (get()._initialized) return
      try {
        const stored: Record<string, unknown> = await window.api.settings.getAll()
        if (stored && typeof stored === 'object') {
          set((s) => {
            // Merge stored settings over defaults so any new keys get defaults
            for (const key of Object.keys(stored)) {
              if (key in s.settings) {
                ;(s.settings as Record<string, unknown>)[key] = stored[key]
              }
            }
            s._initialized = true
          })
        } else {
          set((s) => { s._initialized = true })
        }
      } catch (err) {
        console.error('Failed to load settings from database:', err)
        set((s) => { s._initialized = true })
      }
    },

    updateSetting: (key, value) => {
      set((s) => {
        ;(s.settings as AppSettings)[key] = value
      })
      persistOrNotify(window.api.settings.set(String(key), value), 'Failed to save setting')
    },

    resetSettings: () => {
      set((s) => {
        s.settings = { ...defaultSettings }
      })
      // Persist all defaults
      for (const [key, value] of Object.entries(defaultSettings)) {
        persistOrNotify(window.api.settings.set(key, value), 'Failed to save reset setting')
      }
    },

    setSettings: (partial) =>
      set((s) => {
        Object.assign(s.settings, partial)
      }),
  }))
)

export { defaultSettings }
