// ---------------------------------------------------------------------------
// FrostDeck  -  Tile Execution IPC Handler
// ---------------------------------------------------------------------------
//
// Handles actual execution of tiles: opening URLs, launching programs,
// running scripts, system actions, clipboard operations, etc.
//

import { BrowserWindow, ipcMain, shell, clipboard } from 'electron'
import { spawn, type ChildProcess } from 'child_process'
import * as os from 'os'
import * as fs from 'fs'
import { normalize, join } from 'path'
import { nanoid } from 'nanoid'
import * as historyRepo from '../db/repositories/history.repo'
import * as macrosRepo from '../db/repositories/macros.repo'
import * as workflowsRepo from '../db/repositories/workflows.repo'
import * as inputSim from '../services/input-simulator'
import { startOAuthFlow, type OAuthProvider } from '../services/oauth-manager'
import { webhookServer } from '../services/webhook-server'
import { WorkflowRunner } from '../services/workflow-runner'
import { safeJsonParse } from '../utils/safe-json'
import { isTrustedSender } from '../utils/ipc-validation'
import { defineTrustedHandler } from './_handler'
import { RateLimiter } from '../utils/rate-limiter'
import { assertSafeWorkflowUrl } from '../services/workflow-execution-guards'
import { executeOpenUrlIn } from '../services/workflow-executors/browser-nodes-executor'
import { splitArguments, startProgram } from '../utils/start-program'
import { psQuote } from '../utils/powershell'

// ---------------------------------------------------------------------------
// Security: URL and Path validation
// ---------------------------------------------------------------------------

const ALLOWED_URL_PROTOCOLS = ['http:', 'https:', 'mailto:']

function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return ALLOWED_URL_PROTOCOLS.includes(parsed.protocol)
  } catch {
    return false
  }
}

function isValidPath(filePath: string): boolean {
  if (!filePath || typeof filePath !== 'string') return false
  const normalized = normalize(filePath)
  // Block paths that try to escape (though normalize handles ..)
  // Block access to system-critical paths
  const blocked = [
    'C:\\Windows\\System32\\config',
    '/etc/shadow',
    '/etc/passwd',
  ]
  return !blocked.some((b) => normalized.toLowerCase().startsWith(b.toLowerCase()))
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TilePayload {
  type: string
  config: Record<string, unknown>
}

interface ExecutionResult {
  success: boolean
  output?: string
  error?: string
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Long enough for a backup or a build. Stopping a script halfway can do harm. */
const TILE_TIMEOUT_MS = 10 * 60_000

const MAX_OUTPUT_SIZE = 1024 * 1024 // 1 MB cap for stdout/stderr

/** Run a command and return its stdout/stderr. Resolves on exit. A timeout of 0 waits forever. */
function runCommand(
  command: string,
  args: string[],
  options?: { timeout?: number; cwd?: string; shell?: boolean }
): Promise<ExecutionResult> {
  return new Promise((resolve) => {
    const timeout = options?.timeout ?? TILE_TIMEOUT_MS
    const useShell = options?.shell ?? false
    let stdout = ''
    let stderr = ''
    let stdoutCapped = false
    let stderrCapped = false
    let child: ChildProcess

    try {
      child = spawn(command, args, {
        cwd: options?.cwd,
        shell: useShell,
        windowsHide: true,
      })
    } catch (err) {
      resolve({ success: false, error: `Failed to spawn process: ${err}` })
      return
    }

    child.stdout?.on('data', (data: Buffer) => {
      if (!stdoutCapped) {
        stdout += data.toString()
        if (stdout.length > MAX_OUTPUT_SIZE) {
          stdout = stdout.slice(0, MAX_OUTPUT_SIZE)
          stdoutCapped = true
        }
      }
    })
    child.stderr?.on('data', (data: Buffer) => {
      if (!stderrCapped) {
        stderr += data.toString()
        if (stderr.length > MAX_OUTPUT_SIZE) {
          stderr = stderr.slice(0, MAX_OUTPUT_SIZE)
          stderrCapped = true
        }
      }
    })

    const timer = timeout > 0
      ? setTimeout(() => {
          child.kill()
          resolve({ success: false, error: `Stopped, because it took longer than ${timeout / 60_000} minutes` })
        }, timeout)
      : undefined

    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) {
        resolve({ success: true, output: stdout.trim() || undefined })
      } else {
        resolve({
          success: false,
          output: stdout.trim() || undefined,
          error: stderr.trim() || `Process exited with code ${code}`,
        })
      }
    })

    child.on('error', (err) => {
      clearTimeout(timer)
      resolve({ success: false, error: `Process error: ${err.message}` })
    })
  })
}

// ---------------------------------------------------------------------------
// Tile Executors
// ---------------------------------------------------------------------------

/** Detect the default browser on Windows and return its name */
async function detectWindowsBrowser(): Promise<string> {
  try {
    const result = await new Promise<string>((resolve) => {
      let stdout = ''
      const child = spawn('reg', [
        'query',
        'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\http\\UserChoice',
        '/v', 'ProgId',
      ], { shell: true, windowsHide: true })
      child.stdout?.on('data', (d: Buffer) => { stdout += d.toString() })
      child.on('close', () => resolve(stdout))
      child.on('error', () => resolve(''))
    })
    const lower = result.toLowerCase()
    if (lower.includes('firefox')) return 'firefox'
    if (lower.includes('brave')) return 'brave'
    if (lower.includes('msedge') || lower.includes('edge')) return 'edge'
    return 'chrome' // default to chrome-style flags
  } catch {
    return 'chrome'
  }
}

async function executeWebLink(config: Record<string, unknown>): Promise<ExecutionResult> {
  const target = config.target as string | undefined
  if (!target) return { success: false, error: 'No URL configured' }

  const incognito = (config.incognito as boolean) ?? false

  try {
    const safeUrl = assertSafeWorkflowUrl(target, 'Open URL', ['http:', 'https:'])

    if (incognito && os.platform() === 'win32') {
      await executeOpenUrlIn({ url: safeUrl, browser: await detectWindowsBrowser(), incognito: true })
      return { success: true }
    }

    await shell.openExternal(safeUrl)
    return { success: true }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Invalid URL' }
  }
}

async function executeProgram(config: Record<string, unknown>): Promise<ExecutionResult> {
  const target = config.target as string | undefined
  if (!target) return { success: false, error: 'No program path configured' }

  // Security: validate path
  if (!isValidPath(target)) {
    return { success: false, error: 'Invalid program path.' }
  }

  const args = (config.args as string) || ''
  const cwd = (config.cwd as string) || undefined
  const runAsAdmin = (config.runAsAdmin as boolean) ?? false
  const waitForExit = (config.waitForExit as boolean) ?? false

  try {
    // Run as admin: use PowerShell Start-Process -Verb RunAs to elevate
    if (runAsAdmin && os.platform() === 'win32') {
      const psArgs = [
        '-NoProfile', '-NonInteractive', '-Command',
        `Start-Process -FilePath ${psQuote(target)}${
          args.trim() ? ` -ArgumentList ${psQuote(args)}` : ''
        } -Verb RunAs${
          cwd ? ` -WorkingDirectory ${psQuote(cwd)}` : ''
        }${waitForExit ? ' -Wait -PassThru | ForEach-Object { $_.ExitCode }' : ''}`,
      ]
      if (waitForExit) {
        return runCommand('powershell', psArgs, { cwd, timeout: 0 })
      }
      const child = spawn('powershell', psArgs, {
        detached: true,
        shell: false,
        stdio: 'ignore',
        windowsHide: true,
      })
      child.unref()
      return { success: true }
    }

    // Wait for exit: spawn and await process completion
    if (waitForExit) {
      return runCommand(target, splitArguments(args), { cwd, timeout: 0 })
    }

    // Windows opens a file by itself, but it takes no arguments and no folder to start in
    if (args.trim() || (cwd && /\.exe$/i.test(target))) {
      await startProgram(target, splitArguments(args), cwd)
      return { success: true }
    }

    // No args – use shell.openPath for a clean OS-level launch
    const errorMsg = await shell.openPath(target)
    if (errorMsg) {
      return { success: false, error: errorMsg }
    }
    return { success: true }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}

async function executeFolderOrFile(config: Record<string, unknown>): Promise<ExecutionResult> {
  const target = config.target as string | undefined
  if (!target) return { success: false, error: 'No path configured' }

  try {
    const errorMsg = await shell.openPath(target)
    if (errorMsg) {
      return { success: false, error: errorMsg }
    }
    return { success: true }
  } catch (err) {
    return { success: false, error: `Failed to open path: ${err}` }
  }
}

async function executeScript(config: Record<string, unknown>): Promise<ExecutionResult> {
  // Support both legacy `script` field and new `target` field for script content
  const scriptContent = (config.script as string | undefined) ?? (config.target as string | undefined)
  // Support both legacy `interpreter` and new `language` config
  const language = (config.language as string | undefined) ?? (config.interpreter as string | undefined) ?? 'powershell'
  const cwd = config.cwd as string | undefined
  const captureOutput = (config.captureOutput as boolean) ?? false

  if (!scriptContent) return { success: false, error: 'No script content configured' }

  const currentPlatform = os.platform()

  // Write script to a temp file to avoid shell injection via inline arguments
  const extMap: Record<string, string> = {
    powershell: '.ps1', pwsh: '.ps1', cmd: '.bat', bash: '.sh',
    node: '.js', nodejs: '.js', python: '.py', python3: '.py',
  }
  const ext = extMap[language.toLowerCase()] ?? '.tmp'
  const tmpPath = join(os.tmpdir(), `frostdeck-script-${nanoid(8)}${ext}`)

  try {
    // Windows PowerShell and CMD read a plain file in an old character set. These lines say it is UTF-8.
    const fileText = ext === '.ps1' ? `\ufeff${scriptContent}`
      : ext === '.bat' ? `@chcp 65001 >nul\r\n${scriptContent.replace(/\r?\n/g, '\r\n')}`
      : scriptContent
    fs.writeFileSync(tmpPath, fileText, 'utf-8')

    let result: ExecutionResult

    switch (language.toLowerCase()) {
      case 'powershell':
      case 'pwsh': {
        const exe = language.toLowerCase() === 'pwsh' ? 'pwsh' : 'powershell'
        result = await runCommand(exe, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmpPath], { cwd })
        break
      }
      case 'cmd': {
        result = await runCommand('cmd', ['/c', tmpPath], { cwd })
        break
      }
      case 'bash': {
        const bashExe = currentPlatform === 'win32' ? 'bash' : '/bin/bash'
        result = await runCommand(bashExe, [tmpPath], { cwd })
        break
      }
      case 'node':
      case 'nodejs': {
        result = await runCommand('node', [tmpPath], { cwd })
        break
      }
      case 'python':
      case 'python3': {
        const pyExe = currentPlatform === 'win32' ? 'python' : 'python3'
        result = await runCommand(pyExe, [tmpPath], { cwd })
        break
      }
      default:
        return { success: false, error: `Unknown language: ${language}` }
    }

    // If captureOutput is disabled, strip the output from the result
    if (!captureOutput) {
      return { success: result.success, error: result.error }
    }

    return result
  } finally {
    try { fs.unlinkSync(tmpPath) } catch { /* ignore cleanup errors */ }
  }
}

async function executeCliCommand(config: Record<string, unknown>): Promise<ExecutionResult> {
  // TileEditor writes the command to `config.target`; accept both keys so
  // CLI Command tiles created in the editor actually run.
  const command = (config.command ?? config.target) as string | undefined
  const cwd = config.cwd as string | undefined

  if (!command) return { success: false, error: 'No command configured' }

  const currentPlatform = os.platform()
  if (currentPlatform === 'win32') {
    return runCommand('cmd', ['/c', command], { cwd, shell: true })
  }
  return runCommand('/bin/sh', ['-c', command], { cwd, shell: true })
}

async function executeSystemAction(config: Record<string, unknown>): Promise<ExecutionResult> {
  // TileEditor writes the action to `config.target`; accept both keys so
  // System Action tiles created in the editor actually run.
  const action = (config.action ?? config.target) as string | undefined
  if (!action) return { success: false, error: 'No system action configured' }

  const currentPlatform = os.platform()

  try {
    switch (action.toLowerCase()) {
      case 'lock': {
        if (currentPlatform === 'win32') {
          return runCommand('rundll32.exe', ['user32.dll,LockWorkStation'])
        } else if (currentPlatform === 'darwin') {
          return runCommand('pmset', ['displaysleepnow'])
        } else {
          return runCommand('loginctl', ['lock-session'])
        }
      }
      case 'shutdown': {
        if (currentPlatform === 'win32') {
          return runCommand('shutdown', ['/s', '/t', '0'])
        } else if (currentPlatform === 'darwin') {
          return runCommand('osascript', ['-e', 'tell app "System Events" to shut down'])
        } else {
          return runCommand('systemctl', ['poweroff'])
        }
      }
      case 'restart': {
        if (currentPlatform === 'win32') {
          return runCommand('shutdown', ['/r', '/t', '0'])
        } else if (currentPlatform === 'darwin') {
          return runCommand('osascript', ['-e', 'tell app "System Events" to restart'])
        } else {
          return runCommand('systemctl', ['reboot'])
        }
      }
      case 'sleep': {
        if (currentPlatform === 'win32') {
          return runCommand('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0'])
        } else if (currentPlatform === 'darwin') {
          return runCommand('pmset', ['sleepnow'])
        } else {
          return runCommand('systemctl', ['suspend'])
        }
      }
      case 'mute':
      case 'toggle-mute': {
        if (currentPlatform === 'win32') {
          // Use PowerShell to toggle mute via SendKeys
          const psScript =
            '$wsh = New-Object -ComObject WScript.Shell; $wsh.SendKeys([char]173)'
          return runCommand('powershell', ['-NoProfile', '-Command', psScript])
        } else if (currentPlatform === 'darwin') {
          return runCommand('osascript', [
            '-e',
            'set volume output muted not (output muted of (get volume settings))',
          ])
        } else {
          return runCommand('amixer', ['set', 'Master', 'toggle'])
        }
      }
      case 'volume-up': {
        if (currentPlatform === 'win32') {
          const psScript =
            '$wsh = New-Object -ComObject WScript.Shell; $wsh.SendKeys([char]175)'
          return runCommand('powershell', ['-NoProfile', '-Command', psScript])
        } else if (currentPlatform === 'darwin') {
          return runCommand('osascript', [
            '-e',
            'set volume output volume ((output volume of (get volume settings)) + 10)',
          ])
        } else {
          return runCommand('amixer', ['set', 'Master', '10%+'])
        }
      }
      case 'volume-down': {
        if (currentPlatform === 'win32') {
          const psScript =
            '$wsh = New-Object -ComObject WScript.Shell; $wsh.SendKeys([char]174)'
          return runCommand('powershell', ['-NoProfile', '-Command', psScript])
        } else if (currentPlatform === 'darwin') {
          return runCommand('osascript', [
            '-e',
            'set volume output volume ((output volume of (get volume settings)) - 10)',
          ])
        } else {
          return runCommand('amixer', ['set', 'Master', '10%-'])
        }
      }
      case 'screenshot': {
        if (currentPlatform === 'win32') {
          return runCommand('snippingtool', [])
        } else if (currentPlatform === 'darwin') {
          return runCommand('screencapture', ['-i', '-c'])
        } else {
          return runCommand('gnome-screenshot', ['-i'])
        }
      }
      case 'empty-recycle-bin': {
        if (currentPlatform === 'win32') {
          return runCommand('powershell', [
            '-NoProfile',
            '-Command',
            'Clear-RecycleBin -Force',
          ])
        } else {
          return { success: false, error: 'Empty recycle bin not supported on this platform' }
        }
      }
      default:
        return { success: false, error: `Unknown system action: ${action}` }
    }
  } catch (err) {
    return { success: false, error: `System action failed: ${err}` }
  }
}

async function executeSnippet(config: Record<string, unknown>): Promise<ExecutionResult> {
  // TileEditor writes the snippet text to `config.target`; accept both keys so
  // Snippet tiles created in the editor actually run.
  const content = (config.content ?? config.target) as string | undefined
  if (!content) return { success: false, error: 'No snippet content configured' }

  try {
    clipboard.writeText(content)
    return { success: true, output: 'Copied to clipboard' }
  } catch (err) {
    return { success: false, error: `Failed to copy to clipboard: ${err}` }
  }
}

// ---------------------------------------------------------------------------
// API Endpoint — real HTTP request with method, headers, body, auth
// ---------------------------------------------------------------------------

async function executeApiEndpoint(config: Record<string, unknown>): Promise<ExecutionResult> {
  const target = String(config.target ?? config.url ?? '').trim()
  if (!target) return { success: false, error: 'No API URL configured' }
  if (!isValidUrl(target)) return { success: false, error: `Invalid URL: ${target}` }

  const method = String(config.method ?? 'GET').toUpperCase()
  const headers: Record<string, string> = {}
  const rawHeaders = config.headers as Record<string, string> | undefined
  if (rawHeaders && typeof rawHeaders === 'object') {
    for (const [k, v] of Object.entries(rawHeaders)) headers[k] = String(v)
  }
  // Auth shortcuts
  const authToken = String(config.authToken ?? config.bearerToken ?? '').trim()
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`

  const body = (method !== 'GET' && method !== 'HEAD' && config.body)
    ? String(config.body)
    : undefined
  if (body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  try {
    const ctrl = new AbortController()
    const timeout = Number(config.timeout ?? 10000)
    const timer = setTimeout(() => ctrl.abort(), timeout)
    const res = await fetch(target, { method, headers, body, signal: ctrl.signal })
    clearTimeout(timer)
    const text = await res.text()
    let parsed: unknown = text
    try { parsed = JSON.parse(text) } catch { /* leave as text */ }
    return {
      success: res.ok,
      output: JSON.stringify({
        status: res.status,
        statusText: res.statusText,
        body: parsed,
      }),
    }
  } catch (err) {
    return { success: false, error: `API request failed: ${err instanceof Error ? err.message : String(err)}` }
  }
}

// ---------------------------------------------------------------------------
// Webhook — sends a POST request with optional payload
// ---------------------------------------------------------------------------

async function executeWebhook(config: Record<string, unknown>): Promise<ExecutionResult> {
  const target = String(config.target ?? config.url ?? '').trim()
  if (!target) return { success: false, error: 'No webhook URL configured' }
  if (!isValidUrl(target)) return { success: false, error: `Invalid URL: ${target}` }

  const payload = config.payload ?? config.body ?? {}
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload)

  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 10000)
    const res = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: ctrl.signal,
    })
    clearTimeout(timer)
    const text = await res.text()
    return {
      success: res.ok,
      output: JSON.stringify({ status: res.status, body: text.slice(0, 2000) }),
    }
  } catch (err) {
    return { success: false, error: `Webhook failed: ${err instanceof Error ? err.message : String(err)}` }
  }
}

// ---------------------------------------------------------------------------
// Multi-action — execute a sequence of sub-tiles with optional delays
// ---------------------------------------------------------------------------

async function executeMultiAction(config: Record<string, unknown>): Promise<ExecutionResult> {
  const actions = Array.isArray(config.actions) ? config.actions as Array<{
    type?: string; target?: string; delay?: number; errorHandling?: string; config?: Record<string, unknown>
  }> : []
  if (actions.length === 0) return { success: false, error: 'No actions configured' }

  const results: Array<{ step: number; success: boolean; output?: string; error?: string }> = []
  for (let i = 0; i < actions.length; i++) {
    const action = actions[i]
    const delay = Math.max(0, Number(action.delay ?? 0))
    if (delay > 0) await new Promise((r) => setTimeout(r, delay))

    const subTile = {
      type: String(action.type ?? 'web-link'),
      config: {
        target: String(action.target ?? ''),
        ...(action.config ?? {}),
      },
    }
    try {
      const result = await executeTile(subTile as TilePayload)
      results.push({ step: i + 1, success: result.success, output: result.output, error: result.error })
      if (!result.success && action.errorHandling !== 'continue') {
        return {
          success: false,
          output: JSON.stringify(results),
          error: `Step ${i + 1} failed: ${result.error}`,
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      results.push({ step: i + 1, success: false, error: msg })
      if (action.errorHandling !== 'continue') {
        return { success: false, output: JSON.stringify(results), error: `Step ${i + 1}: ${msg}` }
      }
    }
  }
  return { success: true, output: JSON.stringify(results) }
}

// ---------------------------------------------------------------------------
// Workflow tile — triggers a saved workflow by ID
// ---------------------------------------------------------------------------

async function executeWorkflowTile(config: Record<string, unknown>): Promise<ExecutionResult> {
  const workflowId = String(config.target ?? config.workflowId ?? '').trim()
  if (!workflowId) return { success: false, error: 'No workflow selected' }

  try {
    const workflow = workflowsRepo.getWorkflowById(workflowId)
    if (!workflow) return { success: false, error: `Workflow not found: ${workflowId}` }

    const win = BrowserWindow.getAllWindows()[0]
    if (!win) return { success: false, error: 'No browser window available' }

    const runner = new WorkflowRunner(win)
    // execute() returns the truthful terminal status; a tile that launches a
    // failed workflow must report failure, not "completed".
    const result = await runner.execute(workflow)
    if (result.status !== 'success') {
      return {
        success: false,
        error: result.failedNodeLabel
          ? `Failed at "${result.failedNodeLabel}": ${result.error ?? 'unknown error'}`
          : (result.error ?? `Workflow ${result.status}`),
      }
    }
    return { success: true, output: `Workflow "${workflow.name}" completed` }
  } catch (err) {
    return { success: false, error: `Workflow failed: ${err instanceof Error ? err.message : String(err)}` }
  }
}

// ---------------------------------------------------------------------------
// Macro tile — plays a saved macro by ID
// ---------------------------------------------------------------------------

async function executeMacroTile(config: Record<string, unknown>): Promise<ExecutionResult> {
  const macroId = String(config.target ?? config.macroId ?? '').trim()
  if (!macroId) return { success: false, error: 'No macro selected' }

  try {
    const macro = macrosRepo.getMacroById(macroId)
    if (!macro) return { success: false, error: `Macro not found: ${macroId}` }


    interface MacroEvent {
      type: string
      timestamp: number
      data: Record<string, unknown>
      windowAnchor?: { title: string; processName: string; clientX: number; clientY: number }
    }
    const events = safeJsonParse<MacroEvent[]>(macro.eventsJson, [])
    if (events.length === 0) return { success: true, output: 'Macro has no events' }

    const speed = Math.max(0.1, Number(config.speed ?? 1))
    let lastTs = events[0].timestamp
    for (const evt of events) {
      const delay = Math.max(0, (evt.timestamp - lastTs) / speed)
      if (delay > 10) await new Promise((r) => setTimeout(r, delay))
      lastTs = evt.timestamp

      const x = Number(evt.data.x ?? 0)
      const y = Number(evt.data.y ?? 0)
      const useAnchors = config.useWindowAnchors !== false
      const resolved = inputSim.resolveCoords(x, y, evt.windowAnchor, useAnchors)

      switch (evt.type) {
        case 'click':
          await inputSim.mouseClick(resolved.x, resolved.y, (evt.data.button as 'left' | 'right') ?? 'left')
          break
        case 'double-click':
          await inputSim.mouseClick(resolved.x, resolved.y, 'left', 2)
          break
        case 'right-click':
          await inputSim.mouseClick(resolved.x, resolved.y, 'right')
          break
        case 'mouse-move':
          await inputSim.mouseMove(resolved.x, resolved.y)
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
      }
    }
    return { success: true, output: `Played ${events.length} events from "${macro.name}"` }
  } catch (err) {
    return { success: false, error: `Macro failed: ${err instanceof Error ? err.message : String(err)}` }
  }
}

// ---------------------------------------------------------------------------
// Main dispatcher
// ---------------------------------------------------------------------------

/** Runs a tile. The dashboard and the scheduler both use this. */
export async function executeTile(tile: TilePayload): Promise<ExecutionResult> {
  const { type, config } = tile

  switch (type) {
    case 'web-link':
      return executeWebLink(config)

    case 'program':
      return executeProgram(config)

    case 'folder':
    case 'file':
      return executeFolderOrFile(config)

    case 'script':
      return executeScript(config)

    case 'cli-command':
      return executeCliCommand(config)

    case 'system-action':
      return executeSystemAction(config)

    case 'snippet':
      return executeSnippet(config)

    case 'api-endpoint':
      return executeApiEndpoint(config)

    case 'webhook':
      return executeWebhook(config)

    case 'multi-action':
      return executeMultiAction(config)

    case 'workflow':
      return executeWorkflowTile(config)

    case 'macro':
      return executeMacroTile(config)

    // Widget / visual types are no-ops for execution
    case 'widget-clock':
    case 'widget-system':
    case 'widget-weather':
    case 'widget-notes':
    case 'widget-countdown':
    case 'widget-webpage':
    case 'separator':
    case 'group':
      return { success: true, output: 'No-op for visual tile' }

    default:
      return { success: false, error: `Unsupported tile type: ${type}` }
  }
}

// ---------------------------------------------------------------------------
// IPC Registration
// ---------------------------------------------------------------------------

const tileExecuteLimiter = new RateLimiter()

export function registerLauncherIPC(): void {
  // Remove any previously registered handler (from main.ts setupIPC)
  // so we don't get a duplicate-handler error.
  try {
    ipcMain.removeHandler('tile:execute')
  } catch {
    // ignore if not yet registered
  }

  // Kept as a raw handler (not defineTrustedHandler) so an untrusted sender
  // gets a graceful { success:false } result the renderer can render, plus the
  // per-tile rate limiter, rather than a thrown error.
  ipcMain.handle(
    'tile:execute',
    async (event, tile: TilePayload): Promise<ExecutionResult> => {
      if (!isTrustedSender(event)) {
        return { success: false, error: 'Untrusted sender' }
      }
      if (!tileExecuteLimiter.check(30, 60_000)) {
        return { success: false, error: 'Rate limit exceeded, slow down' }
      }
      return executeTile(tile)
    }
  )

  defineTrustedHandler(
    'history:add',
    async (_event, entry: import('@shared/index').HistoryEntry): Promise<void> => {
      historyRepo.addHistoryEntry(entry)
    }
  )

  defineTrustedHandler(
    'oauth:start',
    async (
      _event,
      { provider, clientId, clientSecret }: { provider: OAuthProvider; clientId: string; clientSecret: string },
    ): Promise<{ success: boolean; error?: string }> => {
      return startOAuthFlow(provider, clientId, clientSecret)
    }
  )

  defineTrustedHandler('webhook-server:start', async (_event, port: number, options?: { bind?: 'localhost' | 'lan'; authToken?: string }) => {
    await webhookServer.start(port, options)
    return { success: true }
  })

  defineTrustedHandler('webhook-server:stop', async () => {
    await webhookServer.stop()
    return { success: true }
  })

  defineTrustedHandler('webhook-server:status', () => ({
    running: webhookServer.isRunning(),
    port: webhookServer.isRunning() ? webhookServer.getPort() : null,
    lanBound: webhookServer.isLanBound(),
  }))

  /** List every LAN URL the phone can reach (one per network interface).
   *  Empty when the server is localhost-bound or not running. */
  defineTrustedHandler('webhook-server:get-lan-urls', () => webhookServer.getLanUrls())

  defineTrustedHandler('system:get-stats', () => {
    const totalMem = os.totalmem()
    const freeMem = os.freemem()
    const usedMem = totalMem - freeMem
    const ramPct = Math.round((usedMem / totalMem) * 100)

    // App-level CPU via process.cpuUsage() snapshot
    const cpu = process.cpuUsage()
    const appCpuMs = Math.round((cpu.user + cpu.system) / 1000) // microseconds → ms

    return {
      ramUsedGB: +(usedMem / 1024 / 1024 / 1024).toFixed(1),
      ramTotalGB: +(totalMem / 1024 / 1024 / 1024).toFixed(1),
      ramPct,
      appCpuMs, // cumulative ms since process start — useful for delta comparisons
      platform: process.platform,
    }
  })
}
