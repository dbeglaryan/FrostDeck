// ---------------------------------------------------------------------------
// FrostDeck  -  Macro Playback Store
// ---------------------------------------------------------------------------
// Tracks whether a macro is currently being played (so the StatusBar can show
// a red Stop pill). Synced with the main-process abort controller via the
// 'macro:session-change' IPC channel.
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'

export type SessionKind = 'recording' | 'playback'

export interface ActiveSession {
  kind: SessionKind
  startedAt: number
  label: string
  progress?: { done: number; total: number }
}

interface MacroPlaybackState {
  activeSession: ActiveSession | null
}

interface MacroPlaybackActions {
  setActiveSession: (session: ActiveSession | null) => void
  abort: () => Promise<void>
}

export const useMacroPlaybackStore = create<MacroPlaybackState & MacroPlaybackActions>()(
  immer((set) => ({
    activeSession: null,

    setActiveSession: (session) =>
      set((s) => {
        s.activeSession = session
      }),

    abort: async () => {
      try {
        const api = (window as Window & { api?: { macros?: { abort?: () => Promise<void> } } }).api
        if (api?.macros?.abort) {
          await api.macros.abort()
        }
      } catch (err) {
        console.error('[MacroPlayback] Abort failed:', err)
      }
    },
  }))
)
