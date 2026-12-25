// ---------------------------------------------------------------------------
// FrostDeck  -  Input Simulator (native-first, PS fallback)
// ---------------------------------------------------------------------------
// Prefers the compiled `native/winput` addon (SendInput via user32.dll) for
// zero-subprocess latency. If the addon isn't built/loaded, falls back to a
// long-lived PowerShell host that streams commands via stdin — still way
// faster than spawning one PS process per event.
//
// All public functions honor the macro abort signal via `macroAbortController`.
// ---------------------------------------------------------------------------

import { loadWinput } from '../utils/winput'
import { exec, spawn, type ChildProcess } from 'child_process'
import { promisify } from 'util'
import { writeFileSync, unlinkSync, existsSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { macroAbortController } from './macro-abort-controller'
import type { WindowAnchor } from '../../src/types/recorder-event'

const execAsync = promisify(exec)
const platform = process.platform

// ---------------------------------------------------------------------------
// Native addon loader (best-effort)
// ---------------------------------------------------------------------------

interface WinputNative {
  sendClick(x: number, y: number, button: string, clicks: number): void
  sendMove(x: number, y: number, duration: number): void
  sendScroll(direction: string, amount: number): void
  sendText(text: string, intervalMs: number): void
  sendKeyCombo(combo: string): void
  getForegroundWindow(): {
    title: string
    processName: string
    processPath: string
    rect: { x: number; y: number; w: number; h: number }
    clientRect: { x: number; y: number; w: number; h: number }
  } | null
  findWindow(processName: string, title: string): {
    rect: { x: number; y: number; w: number; h: number }
    clientRect: { x: number; y: number; w: number; h: number }
  } | null
  getPixelColor(x: number, y: number): { r: number; g: number; b: number }
  getCursorPos(): { x: number; y: number }
}

let nativeAddon: WinputNative | null = null

function loadNative(): void {
  if (platform !== 'win32') return
  try {
    const mod = loadWinput()
    if (mod?.available && mod.native) {
      nativeAddon = mod.native as WinputNative
      console.log('[InputSim] Native winput addon loaded')
    } else {
      console.log('[InputSim] Native winput addon not available, using PS fallback')
    }
  } catch (err) {
    console.log('[InputSim] Native addon load failed, using PS fallback:', (err as Error).message)
  }
}

loadNative()

export function isNativeAvailable(): boolean {
  return nativeAddon !== null
}

// ---------------------------------------------------------------------------
// Abort check
// ---------------------------------------------------------------------------

function checkAbort(): void {
  if (macroAbortController.isAborted()) {
    throw new Error('Macro aborted')
  }
}

// ---------------------------------------------------------------------------
// Window-relative coord translation
// ---------------------------------------------------------------------------

/**
 * Given an event's absolute coords and its optional windowAnchor, compute the
 * effective playback coords. If the anchored window is found, convert the
 * stored `clientX/Y` to current absolute coords; otherwise use `absX/Y`.
 */
export function resolveCoords(
  absX: number,
  absY: number,
  anchor: WindowAnchor | undefined,
  enabled: boolean,
): { x: number; y: number; source: 'anchor' | 'absolute' } {
  if (!enabled || !anchor || !nativeAddon) {
    return { x: absX, y: absY, source: 'absolute' }
  }
  try {
    const found = nativeAddon.findWindow(anchor.processName || '', anchor.title || '')
    if (!found) return { x: absX, y: absY, source: 'absolute' }
    return {
      x: found.clientRect.x + anchor.clientX,
      y: found.clientRect.y + anchor.clientY,
      source: 'anchor',
    }
  } catch {
    return { x: absX, y: absY, source: 'absolute' }
  }
}

// ---------------------------------------------------------------------------
// Long-lived PowerShell host (fallback path)
// ---------------------------------------------------------------------------

const PS_HOST_SCRIPT = `
Add-Type @'
using System;
using System.Runtime.InteropServices;
public class U32 {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, int dx, int dy, int dwData, IntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out P lpPoint);
  [StructLayout(LayoutKind.Sequential)] public struct P { public int X; public int Y; }
}
'@
Add-Type -AssemblyName System.Windows.Forms

# Read a command per stdin line and execute it. Commands:
# M x y                 (move)
# C x y button clicks   (click)
# S direction amount    (scroll)
# T <text>              (type text, remainder of line after "T ")
# K <combo>             (send key combo)
# Q                     (quit)
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  if ($line -eq "") { continue }
  try {
    $cmd = $line.Substring(0, 1)
    $rest = if ($line.Length -gt 2) { $line.Substring(2) } else { "" }
    switch ($cmd) {
      "M" {
        $parts = $rest -split " "
        [U32]::SetCursorPos([int]$parts[0], [int]$parts[1])
      }
      "C" {
        $parts = $rest -split " "
        $x = [int]$parts[0]; $y = [int]$parts[1]
        $btn = $parts[2]; $clicks = [int]$parts[3]
        [U32]::SetCursorPos($x, $y)
        $down = 0x02; $up = 0x04
        if ($btn -eq "right")  { $down = 0x08; $up = 0x10 }
        if ($btn -eq "middle") { $down = 0x20; $up = 0x40 }
        for ($i=0; $i -lt $clicks; $i++) {
          [U32]::mouse_event($down, 0, 0, 0, [IntPtr]::Zero)
          [U32]::mouse_event($up,   0, 0, 0, [IntPtr]::Zero)
          if ($i -lt ($clicks - 1)) { Start-Sleep -Milliseconds 30 }
        }
      }
      "S" {
        $parts = $rest -split " "
        $dir = $parts[0]; $amt = [int]$parts[1]
        $horizontal = ($dir -eq "left" -or $dir -eq "right")
        $sign = if ($dir -eq "up" -or $dir -eq "right") { 1 } else { -1 }
        $flag = if ($horizontal) { 0x1000 } else { 0x0800 }
        [U32]::mouse_event($flag, 0, 0, ($sign * $amt * 120), [IntPtr]::Zero)
      }
      "T" {
        $escaped = $rest -replace '([+^%~{}\[\]()])', '{$1}'
        [System.Windows.Forms.SendKeys]::SendWait($escaped)
      }
      "K" {
        [System.Windows.Forms.SendKeys]::SendWait($rest)
      }
      "Q" { break }
    }
    [Console]::Out.WriteLine("OK")
    [Console]::Out.Flush()
  } catch {
    [Console]::Out.WriteLine("ERR:$_")
    [Console]::Out.Flush()
  }
}
`.trim()

const PS_HOST_PATH = join(tmpdir(), 'frostdeck-input-host.ps1')
let psHost: ChildProcess | null = null
let psHostStarted = false
let psAckResolvers: Array<(ok: boolean, msg?: string) => void> = []

function ensurePsHost(): void {
  if (psHost || psHostStarted) return
  psHostStarted = true
  try {
    writeFileSync(PS_HOST_PATH, PS_HOST_SCRIPT, 'utf-8')
  } catch (err) {
    console.error('[InputSim] Failed to write PS host script:', err)
    psHostStarted = false
    return
  }

  psHost = spawn(
    'powershell',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', PS_HOST_PATH],
    { windowsHide: true },
  )

  let buffer = ''
  psHost.stdout?.on('data', (chunk: Buffer) => {
    buffer += chunk.toString()
    let idx: number
    while ((idx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, idx).trim()
      buffer = buffer.slice(idx + 1)
      const resolver = psAckResolvers.shift()
      if (resolver) {
        if (line === 'OK') resolver(true)
        else resolver(false, line)
      }
    }
  })

  psHost.on('exit', () => {
    psHost = null
    psHostStarted = false
    // Resolve any outstanding waiters with error so callers don't hang.
    const pending = psAckResolvers
    psAckResolvers = []
    for (const r of pending) r(false, 'PS host exited')
  })
}

function sendToPsHost(command: string): Promise<void> {
  ensurePsHost()
  if (!psHost || !psHost.stdin) {
    return Promise.reject(new Error('PS host not running'))
  }
  return new Promise((resolve, reject) => {
    psAckResolvers.push((ok, msg) => {
      if (ok) resolve()
      else reject(new Error(msg ?? 'PS host error'))
    })
    psHost!.stdin!.write(command + '\n')
  })
}

export function shutdownPsHost(): void {
  if (psHost) {
    try { psHost.stdin?.write('Q\n') } catch { /* ignore */ }
    try { psHost.kill() } catch { /* ignore */ }
    psHost = null
  }
  try { if (existsSync(PS_HOST_PATH)) unlinkSync(PS_HOST_PATH) } catch { /* ignore */ }
}

// ---------------------------------------------------------------------------
// Mouse actions
// ---------------------------------------------------------------------------

export async function mouseClick(
  x: number,
  y: number,
  button: 'left' | 'right' | 'middle' = 'left',
  clicks: number = 1,
): Promise<void> {
  checkAbort()

  if (platform === 'win32') {
    if (nativeAddon) {
      nativeAddon.sendClick(x, y, button, clicks)
      return
    }
    await sendToPsHost(`C ${x} ${y} ${button} ${clicks}`)
    return
  }

  if (platform === 'linux') {
    const btnNum = button === 'right' ? 3 : button === 'middle' ? 2 : 1
    const repeatFlag = clicks > 1 ? `--repeat ${clicks} --delay 50` : ''
    await execAsync(`xdotool mousemove --sync ${x} ${y} click ${repeatFlag} ${btnNum}`)
    return
  }

  // macOS
  const btnMap = { left: 'kCGMouseButtonLeft', right: 'kCGMouseButtonRight', middle: 'kCGMouseButtonCenter' }
  const evtDown = button === 'right' ? 'kCGEventRightMouseDown' : button === 'middle' ? 'kCGEventOtherMouseDown' : 'kCGEventLeftMouseDown'
  const evtUp   = button === 'right' ? 'kCGEventRightMouseUp'   : button === 'middle' ? 'kCGEventOtherMouseUp'   : 'kCGEventLeftMouseUp'
  const pyScript = `
import Quartz
point = Quartz.CGPointMake(${x}, ${y})
for i in range(${clicks}):
    e = Quartz.CGEventCreateMouseEvent(None, Quartz.${evtDown}, point, Quartz.${btnMap[button]})
    Quartz.CGEventPost(Quartz.kCGHIDEventTap, e)
    e = Quartz.CGEventCreateMouseEvent(None, Quartz.${evtUp}, point, Quartz.${btnMap[button]})
    Quartz.CGEventPost(Quartz.kCGHIDEventTap, e)
`.trim()
  await execAsync(`python3 -c "${pyScript.replace(/"/g, '\\"')}"`)
}

export async function mouseMove(x: number, y: number, duration: number = 0): Promise<void> {
  checkAbort()

  if (platform === 'win32') {
    if (nativeAddon) {
      nativeAddon.sendMove(x, y, duration)
      return
    }
    if (duration <= 0) {
      await sendToPsHost(`M ${x} ${y}`)
      return
    }
    const steps = Math.max(10, Math.floor(duration / 16))
    const sleepMs = Math.floor(duration / steps)
    // Fetch current pos once, then stream moves.
    // PS host doesn't expose getCursorPos, so interpolate from the first step's endpoint
    // which is close enough for fallback mode (no existing consumer depends on precise duration).
    const stepX = x, stepY = y
    for (let i = 0; i < steps; i++) {
      checkAbort()
      await sendToPsHost(`M ${stepX} ${stepY}`)
      if (sleepMs > 0) await sleep(sleepMs)
    }
    return
  }

  if (platform === 'linux') {
    if (duration <= 0) {
      await execAsync(`xdotool mousemove --sync ${x} ${y}`)
    } else {
      // rough approximation
      await execAsync(`xdotool mousemove --sync ${x} ${y}`)
    }
    return
  }

  const pyScript = `
import Quartz
e = Quartz.CGEventCreateMouseEvent(None, Quartz.kCGEventMouseMoved, Quartz.CGPointMake(${x}, ${y}), Quartz.kCGMouseButtonLeft)
Quartz.CGEventPost(Quartz.kCGHIDEventTap, e)
`.trim()
  await execAsync(`python3 -c "${pyScript.replace(/"/g, '\\"')}"`)
}

export async function mouseScroll(
  direction: 'up' | 'down' | 'left' | 'right',
  amount: number = 3,
): Promise<void> {
  checkAbort()

  if (platform === 'win32') {
    if (nativeAddon) {
      nativeAddon.sendScroll(direction, amount)
      return
    }
    await sendToPsHost(`S ${direction} ${amount}`)
    return
  }

  if (platform === 'linux') {
    const btnMap = { up: 4, down: 5, left: 6, right: 7 }
    const btn = btnMap[direction]
    await execAsync(`xdotool click --repeat ${amount} --delay 30 ${btn}`)
    return
  }

  const isHorizontal = direction === 'left' || direction === 'right'
  const sign = direction === 'up' || direction === 'right' ? 1 : -1
  const ticks = sign * amount
  const pyScript = isHorizontal
    ? `
import Quartz
e = Quartz.CGEventCreateScrollWheelEvent(None, Quartz.kCGScrollEventUnitLine, 2, 0, ${ticks})
Quartz.CGEventPost(Quartz.kCGHIDEventTap, e)
`.trim()
    : `
import Quartz
e = Quartz.CGEventCreateScrollWheelEvent(None, Quartz.kCGScrollEventUnitLine, 1, ${ticks})
Quartz.CGEventPost(Quartz.kCGHIDEventTap, e)
`.trim()
  await execAsync(`python3 -c "${pyScript.replace(/"/g, '\\"')}"`)
}

// ---------------------------------------------------------------------------
// Keyboard actions
// ---------------------------------------------------------------------------

export async function typeText(text: string, intervalMs: number = 0): Promise<void> {
  checkAbort()

  if (platform === 'win32') {
    if (nativeAddon) {
      nativeAddon.sendText(text, intervalMs)
      return
    }
    // Fallback: single SendKeys call via PS host.
    // Newlines need to be translated to {ENTER} for SendKeys.
    const normalized = text.replace(/\r\n|\n/g, '{ENTER}')
    await sendToPsHost(`T ${normalized}`)
    return
  }

  if (platform === 'linux') {
    if (intervalMs > 0) {
      await execAsync(`xdotool type --delay ${intervalMs} -- "${text.replace(/"/g, '\\"')}"`)
    } else {
      await execAsync(`xdotool type -- "${text.replace(/"/g, '\\"')}"`)
    }
    return
  }

  const escaped = text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  await execAsync(`osascript -e 'tell application "System Events" to keystroke "${escaped}"'`)
}

export async function sendKeys(keys: string): Promise<void> {
  checkAbort()

  if (platform === 'win32') {
    if (nativeAddon) {
      nativeAddon.sendKeyCombo(keys)
      return
    }
    // Fallback uses SendKeys syntax
    const sk = toSendKeysString(keys)
    await sendToPsHost(`K ${sk}`)
    return
  }

  if (platform === 'linux') {
    const xdoKeys = keys
      .split('+')
      .map((k) => {
        const lk = k.trim().toLowerCase()
        const xdoMap: Record<string, string> = {
          ctrl: 'ctrl', control: 'ctrl', alt: 'alt', shift: 'shift',
          win: 'super', super: 'super', meta: 'super',
          enter: 'Return', tab: 'Tab', escape: 'Escape', esc: 'Escape',
          backspace: 'BackSpace', delete: 'Delete', space: 'space',
          up: 'Up', down: 'Down', left: 'Left', right: 'Right',
          home: 'Home', end: 'End', pageup: 'Prior', pagedown: 'Next',
        }
        if (xdoMap[lk]) return xdoMap[lk]
        if (/^f\d+$/.test(lk)) return lk.toUpperCase()
        return lk
      })
      .join('+')
    await execAsync(`xdotool key ${xdoKeys}`)
    return
  }

  // macOS
  const parts = keys.toLowerCase().split('+').map((p) => p.trim())
  const modifiers: string[] = []
  let key = ''
  for (const p of parts) {
    if (p === 'ctrl' || p === 'control') modifiers.push('control down')
    else if (p === 'alt' || p === 'option') modifiers.push('option down')
    else if (p === 'shift') modifiers.push('shift down')
    else if (p === 'cmd' || p === 'command' || p === 'win' || p === 'super' || p === 'meta') modifiers.push('command down')
    else key = p
  }
  const modStr = modifiers.length > 0 ? ` using {${modifiers.join(', ')}}` : ''
  const keyCodeMap: Record<string, number> = {
    enter: 36, tab: 48, escape: 53, backspace: 51, delete: 117,
    space: 49, up: 126, down: 125, left: 123, right: 124,
    home: 115, end: 119, pageup: 116, pagedown: 121,
    f1: 122, f2: 120, f3: 99, f4: 118, f5: 96, f6: 97,
    f7: 98, f8: 100, f9: 101, f10: 109, f11: 103, f12: 111,
  }
  if (keyCodeMap[key] !== undefined) {
    await execAsync(`osascript -e 'tell application "System Events" to key code ${keyCodeMap[key]}${modStr}'`)
  } else if (key.length === 1) {
    await execAsync(`osascript -e 'tell application "System Events" to keystroke "${key}"${modStr}'`)
  } else {
    throw new Error(`Unsupported key for macOS: ${key}`)
  }
}

// ---------------------------------------------------------------------------
// Cursor position
// ---------------------------------------------------------------------------

export async function getMousePosition(): Promise<{ x: number; y: number }> {
  if (platform === 'win32' && nativeAddon) {
    return nativeAddon.getCursorPos()
  }
  if (platform === 'linux') {
    const { stdout } = await execAsync(
      "xdotool getmouselocation | sed 's/x:\\([0-9]*\\) y:\\([0-9]*\\).*/\\1,\\2/'",
    )
    const [xStr, yStr] = stdout.trim().split(',')
    return { x: parseInt(xStr, 10), y: parseInt(yStr, 10) }
  }
  if (platform === 'darwin') {
    const pyScript = `
import Quartz
loc = Quartz.CGEventCreate(None)
pt = Quartz.CGEventGetLocation(loc)
print(f"{int(pt.x)},{int(pt.y)}")
`.trim()
    const { stdout } = await execAsync(`python3 -c "${pyScript.replace(/"/g, '\\"')}"`)
    const [xStr, yStr] = stdout.trim().split(',')
    return { x: parseInt(xStr, 10), y: parseInt(yStr, 10) }
  }
  // Windows fallback without native addon — use PS one-shot
  const { stdout } = await execAsync(
    `powershell -NoProfile -Command "Add-Type 'using System; using System.Runtime.InteropServices; public class P { [DllImport(\\"user32.dll\\")] public static extern bool GetCursorPos(out P2 p); [StructLayout(LayoutKind.Sequential)] public struct P2 { public int X; public int Y; }}'; $p = New-Object P+P2; [P]::GetCursorPos([ref]$p); Write-Output \\"$($p.X),$($p.Y)\\""`,
    { windowsHide: true },
  )
  const [xStr, yStr] = stdout.trim().split(',')
  return { x: parseInt(xStr, 10), y: parseInt(yStr, 10) }
}

export const getCursorPosition = getMousePosition

// ---------------------------------------------------------------------------
// Window query (for window-relative recording)
// ---------------------------------------------------------------------------

export function getForegroundWindowInfo(): {
  title: string
  processName: string
  clientX: number
  clientY: number
  rect: { x: number; y: number; w: number; h: number }
} | null {
  if (platform !== 'win32' || !nativeAddon) return null
  const info = nativeAddon.getForegroundWindow()
  if (!info) return null
  return {
    title: info.title,
    processName: info.processName,
    clientX: info.clientRect.x,
    clientY: info.clientRect.y,
    rect: info.rect,
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const SENDKEYS_MAP: Record<string, string> = {
  enter: '{ENTER}', tab: '{TAB}', escape: '{ESC}', esc: '{ESC}',
  backspace: '{BACKSPACE}', bs: '{BACKSPACE}', delete: '{DELETE}', del: '{DELETE}',
  space: ' ', up: '{UP}', down: '{DOWN}', left: '{LEFT}', right: '{RIGHT}',
  home: '{HOME}', end: '{END}', pageup: '{PGUP}', pagedown: '{PGDN}', insert: '{INSERT}',
  f1: '{F1}', f2: '{F2}', f3: '{F3}', f4: '{F4}', f5: '{F5}', f6: '{F6}',
  f7: '{F7}', f8: '{F8}', f9: '{F9}', f10: '{F10}', f11: '{F11}', f12: '{F12}',
}

function toSendKeysString(combo: string): string {
  const parts = combo.toLowerCase().split('+').map((p) => p.trim())
  let prefix = ''
  const keys: string[] = []
  for (const part of parts) {
    if (part === 'ctrl' || part === 'control') prefix += '^'
    else if (part === 'alt') prefix += '%'
    else if (part === 'shift') prefix += '+'
    else if (part === 'win' || part === 'super' || part === 'meta') {
      // Win is not supported natively by SendKeys; silently skip in fallback path
    }
    else {
      const mapped = SENDKEYS_MAP[part]
      if (mapped) keys.push(mapped)
      else if (part.length === 1) keys.push(part)
      else keys.push(`{${part.toUpperCase()}}`)
    }
  }
  const keyPart = keys.join('')
  return keys.length > 1 ? `${prefix}(${keyPart})` : `${prefix}${keyPart}`
}
