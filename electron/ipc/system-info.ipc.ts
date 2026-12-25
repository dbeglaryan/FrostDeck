// ---------------------------------------------------------------------------
// FrostDeck  -  System Info IPC
// ---------------------------------------------------------------------------
// Picker-oriented IPC handlers:
//   - windows:list        → every visible top-level window
//   - processes:list      → running processes (Top N by CPU)
//   - screen:sample-pixel → RGB of a pixel at (x,y) — EyeDropper fallback
//
// All handlers are cross-platform safe: they return an empty array (or a
// neutral response) when the underlying OS call isn't available rather than
// throwing, so the UI can render a "no results" state instead of crashing.
// ---------------------------------------------------------------------------

import { ipcMain, desktopCapturer, screen, nativeImage } from 'electron'
import { defineTrustedHandler } from './_handler'
import { spawn } from 'child_process'
import * as os from 'os'

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function runPowerShell(script: string, timeoutMs = 10_000): Promise<string> {
  return new Promise((resolve) => {
    const child = spawn(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { shell: false, windowsHide: true },
    )
    let stdout = ''
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      resolve('')
    }, timeoutMs)
    child.stdout?.on('data', (b: Buffer) => { stdout += b.toString() })
    child.on('error', () => { clearTimeout(timer); resolve('') })
    child.on('close', () => { clearTimeout(timer); resolve(stdout.trim()) })
  })
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WindowListEntry {
  id: number
  title: string
  processName: string
  bounds: { x: number; y: number; width: number; height: number }
  pid: number
  iconDataUri?: string
}

export interface ProcessListEntry {
  pid: number
  name: string
  cpu?: number
  memory?: number
}

export interface PixelSample {
  hex: string
  r: number
  g: number
  b: number
}

// ---------------------------------------------------------------------------
// windows:list
// ---------------------------------------------------------------------------

async function listWindows(): Promise<WindowListEntry[]> {
  if (process.platform !== 'win32') return []
  const script = `Get-Process | Where-Object { $_.MainWindowTitle } | Select-Object Id,ProcessName,MainWindowTitle,@{N='Handle';E={$_.MainWindowHandle}} | ConvertTo-Json -Compress`
  const out = await runPowerShell(script)
  if (!out) return []
  try {
    const parsed = JSON.parse(out)
    const arr = Array.isArray(parsed) ? parsed : [parsed]
    return arr
      .map((item: Record<string, unknown>): WindowListEntry => ({
        id: Number(item.Handle ?? 0),
        title: String(item.MainWindowTitle ?? ''),
        processName: String(item.ProcessName ?? ''),
        pid: Number(item.Id ?? 0),
        bounds: { x: 0, y: 0, width: 0, height: 0 },
      }))
      .filter((w) => w.title)
  } catch {
    return []
  }
}

// ---------------------------------------------------------------------------
// processes:list
// ---------------------------------------------------------------------------

async function listProcesses(): Promise<ProcessListEntry[]> {
  if (process.platform === 'win32') {
    const script = `Get-Process | Select-Object Name,Id,CPU,WorkingSet64 | ConvertTo-Json -Compress`
    const out = await runPowerShell(script)
    if (!out) return []
    try {
      const parsed = JSON.parse(out)
      const arr = Array.isArray(parsed) ? parsed : [parsed]
      return arr
        .map((item: Record<string, unknown>): ProcessListEntry => ({
          pid: Number(item.Id ?? 0),
          name: String(item.Name ?? ''),
          cpu: typeof item.CPU === 'number' ? item.CPU : undefined,
          memory: typeof item.WorkingSet64 === 'number' ? item.WorkingSet64 : undefined,
        }))
        .filter((p) => p.pid > 0)
        .sort((a, b) => (b.cpu ?? 0) - (a.cpu ?? 0))
        .slice(0, 200)
    } catch {
      return []
    }
  }

  // macOS / Linux — ps(1). `-o` output: pid, comm, pcpu, rss (KB).
  return new Promise((resolve) => {
    const child = spawn('ps', ['-axo', 'pid=,comm=,pcpu=,rss='], {
      shell: false,
      windowsHide: true,
    })
    let stdout = ''
    const timer = setTimeout(() => { try { child.kill() } catch { /* ignore */ } resolve([]) }, 5_000)
    child.stdout?.on('data', (b: Buffer) => { stdout += b.toString() })
    child.on('error', () => { clearTimeout(timer); resolve([]) })
    child.on('close', () => {
      clearTimeout(timer)
      const lines = stdout.split(/\r?\n/).filter(Boolean)
      const rows: ProcessListEntry[] = []
      for (const line of lines) {
        const m = line.trim().match(/^(\d+)\s+(\S.*?)\s+([\d.]+)\s+(\d+)\s*$/)
        if (!m) continue
        rows.push({
          pid: Number(m[1]),
          name: m[2],
          cpu: Number(m[3]),
          memory: Number(m[4]) * 1024, // ps rss is KB; normalize to bytes
        })
      }
      rows.sort((a, b) => (b.cpu ?? 0) - (a.cpu ?? 0))
      resolve(rows.slice(0, 200))
    })
  })
}

// ---------------------------------------------------------------------------
// screen:sample-pixel
// ---------------------------------------------------------------------------

function rgbToHex(r: number, g: number, b: number): string {
  const to = (n: number): string => n.toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

async function samplePixel(x: number, y: number): Promise<PixelSample> {
  try {
    const display = screen.getDisplayNearestPoint({ x, y })
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: display.size.width,
        height: display.size.height,
      },
    })
    const source =
      sources.find((s) => s.display_id === String(display.id)) ?? sources[0]
    if (!source) return { hex: '#000000', r: 0, g: 0, b: 0 }

    const img = nativeImage.createFromDataURL(source.thumbnail.toDataURL())
    const size = img.getSize()
    if (size.width === 0 || size.height === 0) return { hex: '#000000', r: 0, g: 0, b: 0 }

    // Translate screen coords into the captured image's local coords.
    const localX = Math.max(
      0,
      Math.min(size.width - 1, Math.floor(((x - display.bounds.x) / display.bounds.width) * size.width)),
    )
    const localY = Math.max(
      0,
      Math.min(size.height - 1, Math.floor(((y - display.bounds.y) / display.bounds.height) * size.height)),
    )

    const buf = img.toBitmap() // BGRA row-major
    const stride = size.width * 4
    const offset = localY * stride + localX * 4
    const b = buf[offset] ?? 0
    const g = buf[offset + 1] ?? 0
    const r = buf[offset + 2] ?? 0
    return { hex: rgbToHex(r, g, b), r, g, b }
  } catch {
    // EyeDropper fallback is best-effort — return black rather than crash.
    return { hex: '#000000', r: 0, g: 0, b: 0 }
  }
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export function registerSystemInfoIPC(): void {
  try { ipcMain.removeHandler('windows:list') } catch { /* ignore */ }
  try { ipcMain.removeHandler('processes:list') } catch { /* ignore */ }
  try { ipcMain.removeHandler('screen:sample-pixel') } catch { /* ignore */ }

  defineTrustedHandler('windows:list', async () => {
    try {
      return await listWindows()
    } catch {
      return []
    }
  })

  defineTrustedHandler('processes:list', async () => {
    try {
      return await listProcesses()
    } catch {
      return []
    }
  })

  defineTrustedHandler(
    'screen:sample-pixel',
    async (_event, payload: { x: number; y: number }) => {
      const x = Number(payload?.x ?? 0)
      const y = Number(payload?.y ?? 0)
      return samplePixel(x, y)
    },
  )
}

// Re-export platform lookup helpers for any caller that wants to reuse the
// PowerShell-spawn pattern without pulling in Electron imports.
export { runPowerShell as _runPowerShellForTests }
export const _os = os
