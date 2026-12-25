// ---------------------------------------------------------------------------
// FrostDeck  -  Macro Abort Controller (singleton)
// ---------------------------------------------------------------------------
// Single source of truth for whether a macro recording/playback session is
// active and cancellable. Wired to:
//   - panic key (hotkey-manager.ts)
//   - status-bar stop button (IPC channel 'macro:abort')
//   - macro-recorder.ts (honors signal on each polling tick)
//   - input-simulator.ts (honors signal before each native call)
//   - input-automation-executor.ts (isAborted() wires to this)
// ---------------------------------------------------------------------------

import { BrowserWindow } from 'electron'

export type SessionKind = 'recording' | 'playback'

export interface ActiveSession {
  kind: SessionKind
  startedAt: number
  label: string
  /** For CSV runs / multi-row progress */
  progress?: { done: number; total: number }
}

type Listener = (session: ActiveSession | null) => void

class MacroAbortController {
  private session: ActiveSession | null = null
  private abortController: AbortController | null = null
  private listeners = new Set<Listener>()

  startSession(kind: SessionKind, label: string): AbortSignal {
    // If an existing session is running, abort it first (defensive)
    if (this.session) {
      this.abort()
    }
    this.abortController = new AbortController()
    this.session = { kind, startedAt: Date.now(), label }
    this.emit()
    return this.abortController.signal
  }

  abort(): void {
    if (this.abortController) {
      try { this.abortController.abort() } catch { /* ignore */ }
    }
    this.abortController = null
    this.session = null
    this.emit()
  }

  endSession(): void {
    // Normal end-of-session (not user-initiated abort)
    this.abortController = null
    this.session = null
    this.emit()
  }

  updateProgress(done: number, total: number): void {
    if (!this.session) return
    this.session.progress = { done, total }
    this.emit()
  }

  getSignal(): AbortSignal | null {
    return this.abortController?.signal ?? null
  }

  isActive(): boolean {
    return this.session !== null
  }

  isAborted(): boolean {
    return this.abortController?.signal.aborted ?? false
  }

  getActiveSession(): ActiveSession | null {
    return this.session
  }

  onChange(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private emit(): void {
    const current = this.session
    for (const l of this.listeners) {
      try { l(current) } catch { /* ignore */ }
    }
    // Broadcast to all renderer windows
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        try {
          win.webContents.send('macro:session-change', current)
        } catch { /* ignore */ }
      }
    }
  }
}

export const macroAbortController = new MacroAbortController()
