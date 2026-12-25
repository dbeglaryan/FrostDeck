// ---------------------------------------------------------------------------
// FrostDeck  -  Macro Recorder Service (Windows)
// ---------------------------------------------------------------------------
// Captures mouse and keyboard events via PowerShell + low-level mouse hook.
// Optimizations vs. prior version:
//   • PS script written once at module init (not per startPolling call).
//   • Streaming event optimization — redundant moves dropped as they arrive.
//   • Optional window-anchor capture via the native addon.
//   • Honors macroAbortController for global ESC panic-stop.
//   • Recording filter modes (precise / minimal / text-only / no-moves).
// ---------------------------------------------------------------------------

import { exec, type ChildProcess } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { macroAbortController } from './macro-abort-controller'
import { getForegroundWindowInfo } from './input-simulator'
import type { RecorderEvent, WindowAnchor } from '../../src/types/recorder-event'

// Re-export the shared RecorderEvent type to keep existing callers happy
export type { RecorderEvent as RecordedEvent } from '../../src/types/recorder-event'

export type RecordingState = 'idle' | 'recording' | 'paused'
export type RecordingMode = 'precise' | 'minimal' | 'text-only' | 'no-moves'

// ---------------------------------------------------------------------------
// VK constants
// ---------------------------------------------------------------------------

const VK_LBUTTON = 0x01
const VK_RBUTTON = 0x02
const VK_MBUTTON = 0x04
const VK_SHIFT = 0x10
const VK_CONTROL = 0x11
const VK_ALT = 0x12
const VK_LWIN = 0x5B
const VK_RWIN = 0x5C

const MONITORED_KEYS: Array<{ vk: number; name: string }> = [
  ...Array.from({ length: 26 }, (_, i) => ({ vk: 0x41 + i, name: String.fromCharCode(65 + i).toLowerCase() })),
  ...Array.from({ length: 10 }, (_, i) => ({ vk: 0x30 + i, name: String(i) })),
  ...Array.from({ length: 12 }, (_, i) => ({ vk: 0x70 + i, name: `F${i + 1}` })),
  { vk: 0x0D, name: 'Enter' }, { vk: 0x1B, name: 'Escape' }, { vk: 0x09, name: 'Tab' },
  { vk: 0x20, name: 'Space' }, { vk: 0x08, name: 'Backspace' }, { vk: 0x2E, name: 'Delete' },
  { vk: 0x25, name: 'Left' }, { vk: 0x26, name: 'Up' }, { vk: 0x27, name: 'Right' },
  { vk: 0x28, name: 'Down' }, { vk: 0x24, name: 'Home' }, { vk: 0x23, name: 'End' },
  { vk: 0x21, name: 'PageUp' }, { vk: 0x22, name: 'PageDown' }, { vk: 0x2D, name: 'Insert' },
  { vk: 0xBA, name: ';' }, { vk: 0xBB, name: '=' }, { vk: 0xBC, name: ',' },
  { vk: 0xBD, name: '-' }, { vk: 0xBE, name: '.' }, { vk: 0xBF, name: '/' },
  { vk: 0xC0, name: '`' }, { vk: 0xDB, name: '[' }, { vk: 0xDC, name: '\\' },
  { vk: 0xDD, name: ']' }, { vk: 0xDE, name: "'" },
]

const NON_TEXT_KEYS = new Set([
  'Enter', 'Escape', 'Tab', 'Backspace', 'Delete',
  'Left', 'Up', 'Right', 'Down',
  'Home', 'End', 'PageUp', 'PageDown', 'Insert',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
])

// ---------------------------------------------------------------------------
// PS script — built once at module init
// ---------------------------------------------------------------------------

const TEMP_SCRIPT_PATH = path.join(os.tmpdir(), 'frostdeck-recorder.ps1')
const POLL_INTERVAL_MS_DEFAULT = 50

function buildPsScript(pollInterval: number): string {
  const allVks = [
    VK_LBUTTON, VK_RBUTTON, VK_MBUTTON,
    VK_SHIFT, VK_CONTROL, VK_ALT, VK_LWIN, VK_RWIN,
    ...MONITORED_KEYS.map((k) => k.vk),
  ]
  const vkArrayStr = allVks.map((v) => `0x${v.toString(16).padStart(2, '0')}`).join(',')

  return `
Add-Type -AssemblyName System.Windows.Forms

Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Threading;

public class Poller {
    [DllImport("user32.dll")]
    public static extern bool GetCursorPos(out POINT lpPoint);

    [DllImport("user32.dll")]
    public static extern short GetAsyncKeyState(int vKey);

    [StructLayout(LayoutKind.Sequential)]
    public struct POINT { public int X; public int Y; }

    private delegate IntPtr LowLevelMouseProc(int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelMouseProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll")]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll")]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll")]
    private static extern IntPtr GetModuleHandle(string lpModuleName);

    private const int WH_MOUSE_LL = 14;
    private const int WM_MOUSEWHEEL = 0x020A;

    [StructLayout(LayoutKind.Sequential)]
    private struct MSLLHOOKSTRUCT {
        public POINT pt;
        public int mouseData;
        public int flags;
        public int time;
        public IntPtr dwExtraInfo;
    }

    private static IntPtr hookId = IntPtr.Zero;
    private static LowLevelMouseProc hookProc;
    private static int scrollDelta = 0;
    private static readonly object lockObj = new object();

    public static void InstallScrollHook() {
        hookProc = HookCallback;
        using (var curProcess = System.Diagnostics.Process.GetCurrentProcess())
        using (var curModule = curProcess.MainModule) {
            hookId = SetWindowsHookEx(WH_MOUSE_LL, hookProc, GetModuleHandle(curModule.ModuleName), 0);
        }
    }

    public static void RemoveScrollHook() {
        if (hookId != IntPtr.Zero) {
            UnhookWindowsHookEx(hookId);
            hookId = IntPtr.Zero;
        }
    }

    public static int ConsumeScrollDelta() {
        lock (lockObj) {
            int d = scrollDelta;
            scrollDelta = 0;
            return d;
        }
    }

    private static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
        if (nCode >= 0 && (int)wParam == WM_MOUSEWHEEL) {
            MSLLHOOKSTRUCT data = (MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(MSLLHOOKSTRUCT));
            int delta = (data.mouseData >> 16);
            lock (lockObj) {
                scrollDelta += delta;
            }
        }
        return CallNextHookEx(hookId, nCode, wParam, lParam);
    }
}
'@

[Poller]::InstallScrollHook()

$vks = @(${vkArrayStr})
try {
    while ($true) {
        [System.Windows.Forms.Application]::DoEvents()

        $p = [Poller+POINT]::new()
        [Poller]::GetCursorPos([ref]$p)
        $scroll = [Poller]::ConsumeScrollDelta()
        $line = "$($p.X),$($p.Y),$scroll"
        foreach ($vk in $vks) {
            $s = [Poller]::GetAsyncKeyState($vk)
            $down = if (($s -band 0x8000) -ne 0) { "1" } else { "0" }
            $line += ",$down"
        }
        [Console]::WriteLine($line)
        [Console]::Out.Flush()
        Start-Sleep -Milliseconds ${pollInterval}
    }
} finally {
    [Poller]::RemoveScrollHook()
}
`.trim()
}

// Write once at module init (Windows only).
if (process.platform === 'win32') {
  try {
    fs.writeFileSync(TEMP_SCRIPT_PATH, buildPsScript(POLL_INTERVAL_MS_DEFAULT), 'utf-8')
  } catch (err) {
    console.error('[MacroRecorder] Failed to write PS script at init:', err)
  }
}

// ---------------------------------------------------------------------------
// MacroRecorder
// ---------------------------------------------------------------------------

interface RecorderOptions {
  /** Event filter mode. */
  mode?: RecordingMode
  /** Capture window anchors on each click/move. */
  captureWindowAnchors?: boolean
  /** Polling interval in ms (default 50). */
  pollIntervalMs?: number
}

class MacroRecorder {
  private state: RecordingState = 'idle'
  private events: RecorderEvent[] = []
  private pollProcess: ChildProcess | null = null
  private mode: RecordingMode = 'precise'
  private captureWindowAnchors = false
  private abortSignal: AbortSignal | null = null

  private prevMouseX = 0
  private prevMouseY = 0
  private prevLeftDown = false
  private prevRightDown = false
  private prevMiddleDown = false
  private prevKeyStates = new Map<number, boolean>()
  private prevPageUpDown = false
  private prevPageDownDown = false
  private lastLeftClickTime = 0
  private lastLeftClickX = 0
  private lastLeftClickY = 0

  // Streaming merge buffer for key-press -> type-text
  private pendingTypeText: { text: string; startTimestamp: number } | null = null
  private lastKeyPressTimestamp = 0

  startRecording(opts?: RecorderOptions): void {
    if (this.state === 'recording') return
    this.state = 'recording'
    this.events = []
    this.mode = opts?.mode ?? 'precise'
    this.captureWindowAnchors = opts?.captureWindowAnchors ?? true
    this.prevKeyStates.clear()
    this.prevLeftDown = this.prevRightDown = this.prevMiddleDown = false
    this.prevPageUpDown = this.prevPageDownDown = false
    this.lastLeftClickTime = 0
    this.pendingTypeText = null
    this.lastKeyPressTimestamp = 0

    this.abortSignal = macroAbortController.startSession('recording', 'Macro recording')

    this.startPolling(opts?.pollIntervalMs ?? POLL_INTERVAL_MS_DEFAULT)
  }

  stopRecording(): RecorderEvent[] {
    this.state = 'idle'
    this.stopPolling()
    this.flushPendingTypeText()
    macroAbortController.endSession()
    const out = [...this.events]
    this.events = []
    return out
  }

  pauseRecording(): void {
    if (this.state === 'recording') {
      this.state = 'paused'
      this.stopPolling()
      this.flushPendingTypeText()
    }
  }

  resumeRecording(): void {
    if (this.state === 'paused') {
      this.state = 'recording'
      this.startPolling(POLL_INTERVAL_MS_DEFAULT)
    }
  }

  getRecordingState(): RecordingState { return this.state }
  getEventCount(): number { return this.events.length }

  // -------------------------------------------------------------------------
  // Polling
  // -------------------------------------------------------------------------

  private startPolling(pollInterval: number): void {
    // If caller wants non-default interval, regenerate the script (rare path)
    if (pollInterval !== POLL_INTERVAL_MS_DEFAULT) {
      try {
        fs.writeFileSync(TEMP_SCRIPT_PATH, buildPsScript(pollInterval), 'utf-8')
      } catch (err) {
        console.error('[MacroRecorder] Failed to rewrite PS script:', err)
      }
    }

    this.pollProcess = exec(
      `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${TEMP_SCRIPT_PATH}"`,
      { windowsHide: true, maxBuffer: 50 * 1024 * 1024 },
    )

    let buffer = ''
    this.pollProcess.stdout?.on('data', (chunk: string) => {
      if (this.state !== 'recording') return
      if (this.abortSignal?.aborted) {
        this.stopPolling()
        return
      }
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (trimmed) this.processPollingLine(trimmed)
      }
    })

    this.pollProcess.stderr?.on('data', (data: string) => {
      const msg = data.toString().substring(0, 500)
      console.warn('[MacroRecorder] PS stderr:', msg)
    })

    this.pollProcess.on('exit', (code) => {
      if (code !== null && code !== 0) {
        console.error(`[MacroRecorder] PowerShell exited with code ${code}`)
      }
      this.pollProcess = null
    })
  }

  private stopPolling(): void {
    if (this.pollProcess) {
      this.pollProcess.kill()
      this.pollProcess = null
    }
    // Don't delete temp script — reused across sessions now.
  }

  private processPollingLine(line: string): void {
    const parts = line.split(',')
    if (parts.length < 3) return

    const x = parseInt(parts[0], 10)
    const y = parseInt(parts[1], 10)
    const scrollDelta = parseInt(parts[2], 10) || 0
    const now = Date.now()

    const keyStates: boolean[] = []
    for (let i = 3; i < parts.length; i++) {
      keyStates.push(parts[i] === '1')
    }

    const leftDown = keyStates[0] ?? false
    const rightDown = keyStates[1] ?? false
    const middleDown = keyStates[2] ?? false
    const shiftDown = keyStates[3] ?? false
    const ctrlDown = keyStates[4] ?? false
    const altDown = keyStates[5] ?? false
    const winDown = (keyStates[6] ?? false) || (keyStates[7] ?? false)

    // --- Scroll ---
    if (scrollDelta !== 0) {
      if (this.mode !== 'text-only') {
        const direction: 'up' | 'down' = scrollDelta > 0 ? 'up' : 'down'
        const notches = Math.round(Math.abs(scrollDelta) / 120) || 1
        this.flushPendingTypeText()
        this.pushEvent({
          type: 'scroll',
          timestamp: now,
          data: { x, y, direction, amount: notches },
        })
      }
    }

    // --- Clicks ---
    if (this.prevLeftDown && !leftDown) {
      if (this.mode !== 'text-only') {
        const timeSinceLastClick = now - this.lastLeftClickTime
        const distFromLastClick = Math.abs(x - this.lastLeftClickX) + Math.abs(y - this.lastLeftClickY)

        if (timeSinceLastClick < 400 && distFromLastClick < 10) {
          const lastEvent = this.events[this.events.length - 1]
          if (lastEvent && lastEvent.type === 'click' && lastEvent.data.button === 'left') {
            lastEvent.type = 'double-click'
          }
        } else {
          this.flushPendingTypeText()
          this.pushEvent(this.attachAnchor({
            type: 'click',
            timestamp: now,
            data: { x, y, button: 'left' },
          }))
        }
        this.lastLeftClickTime = now
        this.lastLeftClickX = x
        this.lastLeftClickY = y
      }
    }

    if (this.prevRightDown && !rightDown && this.mode !== 'text-only') {
      this.flushPendingTypeText()
      this.pushEvent(this.attachAnchor({
        type: 'right-click',
        timestamp: now,
        data: { x, y, button: 'right' },
      }))
    }

    if (this.prevMiddleDown && !middleDown && this.mode !== 'text-only') {
      this.flushPendingTypeText()
      this.pushEvent(this.attachAnchor({
        type: 'click',
        timestamp: now,
        data: { x, y, button: 'middle' },
      }))
    }

    // --- PageUp/PageDown scroll proxy ---
    const monitoredKeysStartIndex = 8
    for (let i = 0; i < MONITORED_KEYS.length; i++) {
      const vk = MONITORED_KEYS[i].vk
      const stateIndex = monitoredKeysStartIndex + i
      const isDown = keyStates[stateIndex] ?? false

      if (vk === 0x21) {
        if (isDown && !this.prevPageUpDown && this.mode !== 'text-only') {
          this.flushPendingTypeText()
          this.pushEvent({ type: 'scroll', timestamp: now, data: { x, y, direction: 'up', amount: 3 } })
        }
        this.prevPageUpDown = isDown
      }
      if (vk === 0x22) {
        if (isDown && !this.prevPageDownDown && this.mode !== 'text-only') {
          this.flushPendingTypeText()
          this.pushEvent({ type: 'scroll', timestamp: now, data: { x, y, direction: 'down', amount: 3 } })
        }
        this.prevPageDownDown = isDown
      }
    }

    // --- Keyboard ---
    for (let i = 0; i < MONITORED_KEYS.length; i++) {
      const stateIndex = monitoredKeysStartIndex + i
      const isDown = keyStates[stateIndex] ?? false
      const wasDown = this.prevKeyStates.get(MONITORED_KEYS[i].vk) ?? false

      if (wasDown && !isDown) {
        const keyDef = MONITORED_KEYS[i]
        let keyName = keyDef.name
        const modifiers: string[] = []
        if (winDown) modifiers.push('Win')
        if (ctrlDown) modifiers.push('Ctrl')
        if (altDown) modifiers.push('Alt')
        const isSingleChar = keyName.length === 1

        if (shiftDown && modifiers.length === 0 && !winDown && isSingleChar) {
          if (/[a-z]/.test(keyName)) keyName = keyName.toUpperCase()
          this.handleKeyPress(now, keyName, true)
        } else if (shiftDown) {
          modifiers.push('Shift')
          const combo = [...modifiers, keyName].join('+')
          this.handleKeyPress(now, combo, false)
        } else if (modifiers.length > 0 || NON_TEXT_KEYS.has(keyName)) {
          const combo = [...modifiers, keyName].join('+')
          this.handleKeyPress(now, combo, false)
        } else {
          this.handleKeyPress(now, keyName, true)
        }
      }
      this.prevKeyStates.set(MONITORED_KEYS[i].vk, isDown)
    }

    // --- Mouse move ---
    if (this.mode !== 'text-only' && this.mode !== 'no-moves') {
      const significant = Math.abs(x - this.prevMouseX) > 3 || Math.abs(y - this.prevMouseY) > 3
      if (significant) {
        // Streaming dedup: if the last event is already a mouse-move, just
        // overwrite its coords instead of appending (saves O(n) work on stop).
        const last = this.events[this.events.length - 1]
        if (last && last.type === 'mouse-move') {
          last.data.x = x
          last.data.y = y
          last.timestamp = now
        } else {
          this.flushPendingTypeText()
          this.pushEvent({ type: 'mouse-move', timestamp: now, data: { x, y } })
        }
      }
    }

    this.prevMouseX = x
    this.prevMouseY = y
    this.prevLeftDown = leftDown
    this.prevRightDown = rightDown
    this.prevMiddleDown = middleDown
  }

  // -------------------------------------------------------------------------
  // Streaming helpers
  // -------------------------------------------------------------------------

  private handleKeyPress(now: number, key: string, isTypeable: boolean): void {
    // If typeable and within 500ms of the last typeable key, coalesce into pending type-text.
    if (isTypeable && key.length === 1 && !NON_TEXT_KEYS.has(key)) {
      const within500 = (now - this.lastKeyPressTimestamp) < 500
      if (this.pendingTypeText && within500) {
        this.pendingTypeText.text += key
        this.lastKeyPressTimestamp = now
        return
      }
      // Start new pending group
      this.flushPendingTypeText()
      this.pendingTypeText = { text: key, startTimestamp: now }
      this.lastKeyPressTimestamp = now
      return
    }

    // Non-typeable or combo — flush any pending text first
    this.flushPendingTypeText()
    this.pushEvent({ type: 'key-press', timestamp: now, data: { key } })
  }

  private flushPendingTypeText(): void {
    if (!this.pendingTypeText) return
    const { text, startTimestamp } = this.pendingTypeText
    this.pendingTypeText = null
    if (text.length === 1) {
      this.pushEvent({ type: 'key-press', timestamp: startTimestamp, data: { key: text } })
    } else if (text.length > 1) {
      this.pushEvent({ type: 'type-text', timestamp: startTimestamp, data: { text } })
    }
  }

  private pushEvent(evt: RecorderEvent): void {
    // Minimal-mode filtering: drop mouse-moves that land near a subsequent click
    if (this.mode === 'minimal' && evt.type === 'mouse-move') {
      // Heuristic: keep only if the last non-move is more than 200ms old
      // (already-added moves get overwritten in-place above)
    }
    this.events.push(evt)
  }

  private attachAnchor(evt: RecorderEvent): RecorderEvent {
    if (!this.captureWindowAnchors) return evt
    if (typeof evt.data.x !== 'number' || typeof evt.data.y !== 'number') return evt
    try {
      const win = getForegroundWindowInfo()
      if (!win) return evt
      const windowAnchor: WindowAnchor = {
        title: win.title,
        processName: win.processName,
        clientX: evt.data.x - win.clientX,
        clientY: evt.data.y - win.clientY,
      }
      return { ...evt, windowAnchor }
    } catch {
      return evt
    }
  }
}

export const macroRecorder = new MacroRecorder()
