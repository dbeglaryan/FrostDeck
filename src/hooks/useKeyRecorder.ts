// ---------------------------------------------------------------------------
// FrostDeck  -  useKeyRecorder Hook
// Captures keyboard input (modifiers + key) for hotkey/shortcut configuration.
// Used by KeyboardConfig (send-keys) and TriggerConfig (hotkey-trigger).
// ---------------------------------------------------------------------------

import { useState, useEffect, useCallback, useRef } from 'react'

/** Normalize raw keyboard event key names to friendly labels */
function normalizeKeyName(key: string): string {
  const map: Record<string, string> = {
    ' ': 'Space',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    Escape: 'Esc',
    Control: '',
    Shift: '',
    Alt: '',
    Meta: '',
  }
  if (key in map) return map[key]
  if (key.length === 1) return key.toUpperCase()
  return key
}

export interface UseKeyRecorderOptions {
  /** Called when a key combination is captured */
  onCapture: (keys: string) => void
  /** If true, allow capturing multi-key sequences separated by space */
  multiKey?: boolean
}

export interface UseKeyRecorderReturn {
  isRecording: boolean
  startRecording: () => void
  stopRecording: () => void
  toggleRecording: () => void
}

export function useKeyRecorder({
  onCapture,
  multiKey = false,
}: UseKeyRecorderOptions): UseKeyRecorderReturn {
  const [isRecording, setIsRecording] = useState(false)
  const keysRef = useRef<string[]>([])

  const startRecording = useCallback(() => {
    keysRef.current = []
    setIsRecording(true)
  }, [])

  const stopRecording = useCallback(() => {
    setIsRecording(false)
    if (keysRef.current.length > 0) {
      onCapture(keysRef.current.join(' '))
      keysRef.current = []
    }
  }, [onCapture])

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording()
    } else {
      startRecording()
    }
  }, [isRecording, startRecording, stopRecording])

  useEffect(() => {
    if (!isRecording) return

    const handler = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()

      // Ignore lone modifier presses
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return

      // Build modifier string
      const parts: string[] = []
      if (e.ctrlKey) parts.push('Ctrl')
      if (e.altKey) parts.push('Alt')
      if (e.shiftKey) parts.push('Shift')
      if (e.metaKey) parts.push('Win')

      const keyName = normalizeKeyName(e.key)
      if (keyName) parts.push(keyName)

      const combo = parts.join('+')
      if (!combo) return

      if (multiKey) {
        keysRef.current.push(combo)
        onCapture(keysRef.current.join(' '))
      } else {
        keysRef.current = [combo]
        onCapture(combo)
        setIsRecording(false)
      }
    }

    window.addEventListener('keydown', handler, true)
    return () => window.removeEventListener('keydown', handler, true)
  }, [isRecording, multiKey, onCapture])

  return { isRecording, startRecording, stopRecording, toggleRecording }
}
