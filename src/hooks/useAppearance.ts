// ---------------------------------------------------------------------------
// FrostDeck  -  Appearance settings
// ---------------------------------------------------------------------------
//
// FrostDeck has one dark look. Two settings change it, for people who need more
// contrast or less transparency. Each is an attribute on <html> that
// src/styles/globals.css reads. Mount this once, at the root of the app.
// ---------------------------------------------------------------------------

import { useEffect } from 'react'
import { useSettingsStore } from '@/stores/settingsStore'

export function useAppearance(): void {
  const highContrast = useSettingsStore((s) => s.settings.highContrast)
  const reduceTransparency = useSettingsStore((s) => s.settings.reduceTransparency)

  useEffect(() => {
    const root = document.documentElement
    root.toggleAttribute('data-contrast', highContrast)
    if (highContrast) root.setAttribute('data-contrast', 'more')
    root.toggleAttribute('data-reduce-transparency', reduceTransparency)
    if (reduceTransparency) root.setAttribute('data-reduce-transparency', 'true')
  }, [highContrast, reduceTransparency])
}
