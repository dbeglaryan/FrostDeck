// ---------------------------------------------------------------------------
// FrostDeck  -  Global Hotkey Manager
// ---------------------------------------------------------------------------
// Manages:
//   - app-level global shortcuts (toggle window, command palette, quick record)
//   - panic key (Escape by default) — registered only while a macro session is
//     active, so ESC stays usable for normal apps
//   - per-macro hotkeys — bind any shortcut to play a specific macro
// ---------------------------------------------------------------------------

import { globalShortcut, BrowserWindow } from 'electron'
import * as settingsRepo from '../db/repositories/settings.repo'
import { macroAbortController } from './macro-abort-controller'
import { RateLimiter } from '../utils/rate-limiter'

// Currently registered accelerators grouped by purpose
const registered = {
  app: [] as string[],
  panic: [] as string[],
  macro: new Map<string, string>(), // accelerator -> macroId
}

// Rate limiter for macro hotkey triggers: max 5 plays per 10s per accelerator
const macroTriggerLimiters = new Map<string, RateLimiter>()

let win: BrowserWindow | null = null

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

const DEFAULT_TOGGLE = 'CommandOrControl+Space'
const DEFAULT_COMMAND_PALETTE = 'CommandOrControl+Shift+K'
const DEFAULT_QUICK_RECORD = 'CommandOrControl+Shift+R'
const DEFAULT_PANIC = 'Escape'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function safeRegister(accelerator: string, callback: () => void, bucket: 'app' | 'panic'): boolean {
  try {
    if (globalShortcut.isRegistered(accelerator)) return false
    const ok = globalShortcut.register(accelerator, callback)
    if (ok) registered[bucket].push(accelerator)
    return ok
  } catch (err) {
    console.error(`Failed to register hotkey "${accelerator}":`, err)
    return false
  }
}

function unregisterBucket(bucket: 'app' | 'panic'): void {
  for (const accel of registered[bucket]) {
    try { globalShortcut.unregister(accel) } catch { /* ignore */ }
  }
  registered[bucket] = []
}

function unregisterAllMacroHotkeys(): void {
  for (const accel of registered.macro.keys()) {
    try { globalShortcut.unregister(accel) } catch { /* ignore */ }
  }
  registered.macro.clear()
}

// ---------------------------------------------------------------------------
// Panic key (ESC) — registered only while a macro session is active
// ---------------------------------------------------------------------------

function registerPanicKey(): void {
  if (registered.panic.length > 0) return
  const panicKey =
    (settingsRepo.getSetting('hotkeyPanic') as string | undefined) ?? DEFAULT_PANIC
  safeRegister(panicKey, () => {
    console.log('[Hotkey] Panic key pressed, aborting macro session')
    macroAbortController.abort()
  }, 'panic')
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function registerGlobalHotkeys(mainWindow: BrowserWindow): void {
  win = mainWindow

  unregisterBucket('app')
  unregisterBucket('panic')

  const toggleKey =
    (settingsRepo.getSetting('hotkeyToggle') as string | undefined) ?? DEFAULT_TOGGLE
  const commandPaletteKey =
    (settingsRepo.getSetting('hotkeyCommandPalette') as string | undefined) ?? DEFAULT_COMMAND_PALETTE
  const quickRecordKey =
    (settingsRepo.getSetting('hotkeyQuickRecord') as string | undefined) ?? DEFAULT_QUICK_RECORD

  safeRegister(toggleKey, () => {
    if (!win) return
    if (win.isVisible()) {
      win.hide()
    } else {
      win.show()
      win.focus()
    }
  }, 'app')

  safeRegister(commandPaletteKey, () => {
    if (!win) return
    win.show(); win.focus()
    win.webContents.send('hotkey:command-palette')
  }, 'app')

  safeRegister(quickRecordKey, () => {
    if (!win) return
    win.show(); win.focus()
    win.webContents.send('hotkey:quick-record')
  }, 'app')

  // Wire the panic key to the abort controller lifecycle — register on session
  // start, unregister on session end. This way Escape stays usable normally.
  macroAbortController.onChange((session) => {
    if (session) registerPanicKey()
    else unregisterBucket('panic')
  })
}

export function reregisterHotkeys(): void {
  if (win) registerGlobalHotkeys(win)
}

/**
 * Register / re-register hotkeys for all macros that have a `hotkey` set.
 * Call after creating/updating/deleting any macro.
 */
export function registerMacroHotkeys(
  macros: Array<{ id: string; hotkey?: string | null }>,
): void {
  unregisterAllMacroHotkeys()

  for (const m of macros) {
    if (!m.hotkey) continue
    try {
      if (globalShortcut.isRegistered(m.hotkey)) continue
      const ok = globalShortcut.register(m.hotkey, () => {
        let limiter = macroTriggerLimiters.get(m.hotkey!)
        if (!limiter) {
          limiter = new RateLimiter()
          macroTriggerLimiters.set(m.hotkey!, limiter)
        }
        if (!limiter.check(5, 10_000)) {
          console.warn(`[Hotkey] Macro hotkey rate-limited: ${m.hotkey}`)
          return
        }
        if (!win) return
        win.webContents.send('hotkey:macro-play', m.id)
      })
      if (ok) registered.macro.set(m.hotkey, m.id)
    } catch (err) {
      console.error(`Failed to register macro hotkey "${m.hotkey}":`, err)
    }
  }
}

export function unregisterAllHotkeys(): void {
  unregisterBucket('app')
  unregisterBucket('panic')
  unregisterAllMacroHotkeys()
}
