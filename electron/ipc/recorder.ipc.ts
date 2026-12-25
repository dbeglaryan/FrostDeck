// ---------------------------------------------------------------------------
// FrostDeck  -  Macro Recorder IPC Handlers
// ---------------------------------------------------------------------------

import { app, ipcMain, BrowserWindow, screen } from 'electron'
import { join } from 'path'
import { macroRecorder, type RecordingMode } from '../services/macro-recorder'
import { convertEventsToNodes } from '../services/macro-converter'
import * as inputSim from '../services/input-simulator'
import { macroAbortController } from '../services/macro-abort-controller'
import { isTrustedSender } from '../utils/ipc-validation'
import * as macrosRepo from '../db/repositories/macros.repo'
import { registerMacroHotkeys } from '../services/hotkey-manager'
import { safeJsonParse } from '../utils/safe-json'
import type { RecorderEvent } from '../../src/types/recorder-event'

let recorderOverlayWindow: BrowserWindow | null = null
let recordingStartTime = 0

function getMainWindow(): BrowserWindow | undefined {
  return BrowserWindow.getAllWindows().find(
    (w) => !w.isDestroyed() && w !== recorderOverlayWindow,
  )
}

function refreshMacroHotkeys(): void {
  try {
    const all = macrosRepo.getAllMacros()
    registerMacroHotkeys(
      all.map((m) => ({ id: m.id, hotkey: m.hotkey ?? null })),
    )
  } catch (err) {
    console.error('[Recorder] Failed to refresh macro hotkeys:', err)
  }
}

export function registerRecorderIPC(): void {
  // Register initial macro hotkeys on startup
  refreshMacroHotkeys()

  ipcMain.handle('recorder:start', (event, opts?: { mode?: RecordingMode; captureWindowAnchors?: boolean }) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    recordingStartTime = Date.now()
    macroRecorder.startRecording(opts)
  })

  ipcMain.handle('recorder:stop', (event) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    const events = macroRecorder.stopRecording()
    const result = convertEventsToNodes(events as Parameters<typeof convertEventsToNodes>[0])
    return { ...result, rawEvents: events }
  })

  ipcMain.handle('recorder:pause', () => { macroRecorder.pauseRecording() })
  ipcMain.handle('recorder:resume', () => { macroRecorder.resumeRecording() })
  ipcMain.handle('recorder:state', () => macroRecorder.getRecordingState())
  ipcMain.handle('recorder:get-elapsed', () => Date.now() - recordingStartTime)

  // Manual abort (status-bar stop button / ESC panic key)
  ipcMain.handle('macro:abort', (event) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    macroAbortController.abort()
  })

  ipcMain.handle('macro:get-active-session', () => {
    return macroAbortController.getActiveSession()
  })

  ipcMain.handle('macro:is-aborted', () => {
    return macroAbortController.isAborted()
  })

  // Image anchor: capture a screen region (for "Anchor to image" in editor)
  ipcMain.handle('macro:capture-region', async (event, opts: { x: number; y: number; w: number; h: number }) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    const { captureScreenRegion } = await import('../services/image-anchor')
    return captureScreenRegion(opts.x, opts.y, opts.w, opts.h)
  })

  // Image anchor: find a template on the current screen
  ipcMain.handle('macro:find-image-anchor', async (event, opts: { base64: string; threshold: number }) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    const { findImageAnchor } = await import('../services/image-anchor')
    return findImageAnchor(opts.base64, opts.threshold)
  })

  ipcMain.handle('macro:refresh-hotkeys', (event) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted sender')
    refreshMacroHotkeys()
  })

  // ---------------------------------------------------------------------------
  // Replay (single event) — honors window anchors
  // ---------------------------------------------------------------------------

  ipcMain.handle('recorder:replay-event', async (_event, evt: RecorderEvent, opts?: { useWindowAnchors?: boolean }) => {
    const absX = Number(evt.data.x ?? 0)
    const absY = Number(evt.data.y ?? 0)
    const useAnchor = opts?.useWindowAnchors ?? true
    const { x, y } = inputSim.resolveCoords(absX, absY, evt.windowAnchor, useAnchor)

    switch (evt.type) {
      case 'click':
        await inputSim.mouseClick(x, y, (evt.data.button as 'left' | 'right') ?? 'left')
        break
      case 'double-click':
        await inputSim.mouseClick(x, y, 'left', 2)
        break
      case 'right-click':
        await inputSim.mouseClick(x, y, 'right')
        break
      case 'mouse-move':
        await inputSim.mouseMove(x, y)
        break
      case 'type-text':
        await inputSim.typeText(String(evt.data.text ?? ''), 0)
        break
      case 'key-press':
        await inputSim.sendKeys(String(evt.data.key ?? ''))
        break
      case 'scroll':
        await inputSim.mouseScroll(
          (evt.data.direction as 'up' | 'down') ?? 'down',
          Number(evt.data.amount ?? 3),
        )
        break
      case 'run-macro': {
        // Nested macro — look up and play recursively
        const nestedId = String(evt.data.macroId ?? '')
        if (!nestedId) break
        const macro = macrosRepo.getMacroById(nestedId)
        if (!macro) break
        const nestedEvents = safeJsonParse<RecorderEvent[]>(macro.eventsJson, [])
        for (const nestedEvt of nestedEvents) {
          if (macroAbortController.isAborted()) break
          // Recurse through the same playback path
          await replayOne(nestedEvt, useAnchor)
        }
        break
      }
    }
  })

  // -------------------------------------------------------------------------
  // Recording overlay window
  // -------------------------------------------------------------------------

  ipcMain.handle('recorder:show-overlay', (_event, htmlContent: string) => {
    if (recorderOverlayWindow && !recorderOverlayWindow.isDestroyed()) {
      recorderOverlayWindow.close()
    }

    const display = screen.getPrimaryDisplay()
    const overlayWidth = 280
    const overlayHeight = 64

    recorderOverlayWindow = new BrowserWindow({
      width: overlayWidth,
      height: overlayHeight,
      x: Math.floor((display.workAreaSize.width - overlayWidth) / 2),
      y: 12,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      resizable: false,
      skipTaskbar: true,
      hasShadow: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        preload: join(__dirname, '../preload/overlay.js'),
      },
    })

    recorderOverlayWindow.setIgnoreMouseEvents(false)
    recorderOverlayWindow.loadURL(
      `data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`,
    )

    recorderOverlayWindow.on('closed', () => {
      recorderOverlayWindow = null
    })
  })

  // New overlay-command channel (replaces the document.title hack)
  ipcMain.on('recorder:overlay-command', (_event, cmd: 'stop' | 'pause' | 'resume') => {
    const main = getMainWindow()
    if (!main || main.isDestroyed()) return

    if (cmd === 'stop') {
      main.webContents.send('recorder:overlay-stop')
    } else if (cmd === 'pause') {
      macroRecorder.pauseRecording()
      main.webContents.send('recorder:overlay-pause')
    } else if (cmd === 'resume') {
      macroRecorder.resumeRecording()
      main.webContents.send('recorder:overlay-resume')
    }
  })

  ipcMain.handle('recorder:close-overlay', () => {
    if (recorderOverlayWindow && !recorderOverlayWindow.isDestroyed()) {
      recorderOverlayWindow.close()
      recorderOverlayWindow = null
    }
  })

  ipcMain.handle('recorder:minimize-main', () => {
    const main = getMainWindow()
    main?.minimize()
  })

  ipcMain.handle('recorder:restore-main', () => {
    const main = getMainWindow()
    if (main) {
      main.restore()
      main.show()
      main.focus()
    }
  })
}

// ---------------------------------------------------------------------------
// Helpers used by run-macro replay
// ---------------------------------------------------------------------------

async function replayOne(evt: RecorderEvent, useAnchor: boolean): Promise<void> {
  const absX = Number(evt.data.x ?? 0)
  const absY = Number(evt.data.y ?? 0)
  const { x, y } = inputSim.resolveCoords(absX, absY, evt.windowAnchor, useAnchor)

  switch (evt.type) {
    case 'click':
      await inputSim.mouseClick(x, y, (evt.data.button as 'left' | 'right') ?? 'left'); break
    case 'double-click':
      await inputSim.mouseClick(x, y, 'left', 2); break
    case 'right-click':
      await inputSim.mouseClick(x, y, 'right'); break
    case 'mouse-move':
      await inputSim.mouseMove(x, y); break
    case 'type-text':
      await inputSim.typeText(String(evt.data.text ?? ''), 0); break
    case 'key-press':
      await inputSim.sendKeys(String(evt.data.key ?? '')); break
    case 'scroll':
      await inputSim.mouseScroll(
        (evt.data.direction as 'up' | 'down') ?? 'down',
        Number(evt.data.amount ?? 3),
      ); break
  }
}

// Suppress unused variable warning for app import in some electron contexts
void app
