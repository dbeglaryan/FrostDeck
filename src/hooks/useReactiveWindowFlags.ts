// ---------------------------------------------------------------------------
// FrostDeck  -  Reactive window-behavior flags
// ---------------------------------------------------------------------------
//
// Subscribes to the settings store and mirrors certain flags into native
// BrowserWindow state via IPC. Keeps `settings.alwaysOnTop` and the real
// `BrowserWindow.setAlwaysOnTop()` in sync without requiring a restart.
//
// Mount once at the root of the app, alongside `useReactiveTheme()`.
// ---------------------------------------------------------------------------

import { useEffect } from 'react'
import { useSettingsStore } from '@/stores/settingsStore'

export function useReactiveWindowFlags(): void {
  useEffect(() => {
    // Apply current flags immediately.
    const current = useSettingsStore.getState().settings
    window.api?.window?.setAlwaysOnTop?.(!!current.alwaysOnTop)

    // Subscribe to future changes.
    const unsubscribe = useSettingsStore.subscribe((state, prev) => {
      if (state.settings.alwaysOnTop !== prev.settings.alwaysOnTop) {
        window.api?.window?.setAlwaysOnTop?.(!!state.settings.alwaysOnTop)
      }
    })
    return () => unsubscribe()
  }, [])
}
