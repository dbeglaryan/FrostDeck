// ---------------------------------------------------------------------------
// FrostDeck  -  Window Manager Service
// Async PowerShell-based window management for Windows.
// All public functions are async — they spawn a child process and never
// block the Electron main thread.
// ---------------------------------------------------------------------------

import { spawn } from 'child_process'
import { psEscapeWildcards, psQuote } from '../utils/powershell'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WindowInfo {
  processName: string
  mainWindowTitle: string
  pid: number
  handle: string
}

// ---------------------------------------------------------------------------
// PowerShell helpers
// ---------------------------------------------------------------------------

function runPowerShellAsync(script: string, timeoutMs = 15_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { shell: false, windowsHide: true },
    )

    const timer = setTimeout(() => {
      child.kill()
      reject(new Error(`PowerShell timed out after ${timeoutMs}ms`))
    }, timeoutMs)

    let stdout = ''
    let stderr = ''

    child.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString() })
    child.stderr?.on('data', (chunk: Buffer) => { stderr += chunk.toString() })

    child.on('error', (err) => {
      clearTimeout(timer)
      reject(new Error(err.message))
    })

    child.on('close', (code) => {
      clearTimeout(timer)
      if (code !== 0) {
        reject(new Error(`PowerShell exited ${code}: ${stderr.slice(0, 300)}`))
      } else {
        resolve(stdout.trim())
      }
    })
  })
}

// ---------------------------------------------------------------------------
// Window Manager API
// ---------------------------------------------------------------------------

/**
 * Find windows matching a title pattern.
 */
export async function findWindow(
  match: string,
  matchType: 'contains' | 'exact' | 'regex' = 'contains',
): Promise<WindowInfo[]> {
  if (!match) throw new Error('Find window failed: no match pattern provided')

  let filter: string
  switch (matchType) {
    case 'exact':
      filter = `$_.MainWindowTitle -eq ${psQuote(match)}`
      break
    case 'regex':
      filter = `$_.MainWindowTitle -match ${psQuote(match)}`
      break
    case 'contains':
    default:
      filter = `$_.MainWindowTitle -like ${psQuote(`*${psEscapeWildcards(match)}*`)}`
      break
  }

  const script = `Get-Process | Where-Object { $_.MainWindowTitle -and (${filter}) } | Select-Object ProcessName, MainWindowTitle, Id, @{N='Handle';E={$_.MainWindowHandle}} | ConvertTo-Json -Compress`

  const output = await runPowerShellAsync(script)
  if (!output || output === '') return []

  try {
    const parsed = JSON.parse(output)
    const items = Array.isArray(parsed) ? parsed : [parsed]
    return items.map((item: Record<string, unknown>) => ({
      processName: String(item.ProcessName ?? ''),
      mainWindowTitle: String(item.MainWindowTitle ?? ''),
      pid: Number(item.Id ?? 0),
      handle: String(item.Handle ?? '0'),
    }))
  } catch {
    return []
  }
}

/**
 * Bring a window to the foreground.
 */
export async function focusWindow(match: string): Promise<WindowInfo> {
  const windows = await findWindow(match)
  if (windows.length === 0) {
    throw new Error(`Focus window failed: no window found matching "${match}"`)
  }

  const target = windows[0]
  const script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinAPI {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
}
"@;
$hwnd = [IntPtr]::new(${target.handle});
if ([WinAPI]::IsIconic($hwnd)) { [WinAPI]::ShowWindow($hwnd, 9) };
[WinAPI]::SetForegroundWindow($hwnd)
`

  await runPowerShellAsync(script)
  return target
}

/**
 * Move and/or resize a window.
 */
export async function moveWindow(
  match: string,
  x: number,
  y: number,
  width: number,
  height: number,
): Promise<WindowInfo> {
  const windows = await findWindow(match)
  if (windows.length === 0) {
    throw new Error(`Move window failed: no window found matching "${match}"`)
  }

  const target = windows[0]
  const script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinAPI2 {
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);
}
"@;
$hwnd = [IntPtr]::new(${target.handle});
[WinAPI2]::MoveWindow($hwnd, ${x}, ${y}, ${width}, ${height}, $true)
`

  await runPowerShellAsync(script)
  return target
}

/**
 * Close a window gracefully or forcefully.
 */
export async function closeWindow(match: string, force: boolean = false): Promise<WindowInfo> {
  const windows = await findWindow(match)
  if (windows.length === 0) {
    throw new Error(`Close window failed: no window found matching "${match}"`)
  }

  const target = windows[0]

  if (force) {
    await runPowerShellAsync(`Stop-Process -Id ${target.pid} -Force`)
  } else {
    // Graceful close via CloseMainWindow
    const script = `(Get-Process -Id ${target.pid}).CloseMainWindow()`
    await runPowerShellAsync(script)
  }

  return target
}

/**
 * Wait until a window matching the pattern appears.
 * Polls every 500ms up to the timeout.
 */
export async function waitForWindow(
  match: string,
  timeout: number = 10000,
  matchType: 'contains' | 'exact' | 'regex' = 'contains',
): Promise<WindowInfo> {
  const interval = 500
  let elapsed = 0

  while (elapsed < timeout) {
    const windows = await findWindow(match, matchType)
    if (windows.length > 0) {
      return windows[0]
    }
    await new Promise((r) => setTimeout(r, interval))
    elapsed += interval
  }

  throw new Error(
    `Wait for window timed out after ${timeout}ms: no window matching "${match}" appeared`,
  )
}
