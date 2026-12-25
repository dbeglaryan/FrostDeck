// ---------------------------------------------------------------------------
// FrostDeck  -  Reduced Motion Hook
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react'
import { useSettingsStore } from '@/stores/settingsStore'

/**
 * Returns `true` when either the OS-level `prefers-reduced-motion: reduce`
 * media query is active **or** the in-app `reduceMotion` setting is enabled.
 */
export function useReducedMotion(): boolean {
  const appSetting = useSettingsStore((s) => s.settings.reduceMotion)

  const [osPrefers, setOsPrefers] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const handler = (e: MediaQueryListEvent) => setOsPrefers(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  return appSetting || osPrefers
}
