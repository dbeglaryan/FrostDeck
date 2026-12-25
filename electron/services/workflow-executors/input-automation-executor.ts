import { spawn } from 'child_process'
import { resolveCoords } from '../input-simulator'
import { substitute } from '../variable-substitution'
import type { WorkflowExecutorResult } from './types'

type MouseButton = 'left' | 'right' | 'middle'
type ScrollDirection = 'up' | 'down' | 'left' | 'right'

type InputSimulatorAdapter = {
  mouseClick: (x: number, y: number, button?: MouseButton, clicks?: number) => Promise<void>
  mouseMove: (x: number, y: number, duration?: number) => Promise<void>
  mouseScroll: (direction: ScrollDirection, amount?: number) => Promise<void>
  typeText: (text: string, intervalMs?: number) => Promise<void>
  sendKeys: (keys: string) => Promise<void>
}

type MacroRecord = {
  name: string
  eventsJson: string
}

type InputAutomationDependencies = {
  inputSimulator: InputSimulatorAdapter
}

type MacroExecutionDependencies = InputAutomationDependencies & {
  getMacroById: (id: string) => MacroRecord | null
  isAborted: () => boolean
}

type MacroEvent = {
  type: string
  timestamp: number
  data: Record<string, unknown>
}

function createResult(output: unknown): WorkflowExecutorResult {
  return { output, activeHandle: undefined }
}

function normalizeInputError(label: string, err: unknown, detail?: string): never {
  if (
    err instanceof Error &&
    (err.message.includes('Cannot find module') || err.message.includes('MODULE_NOT_FOUND'))
  ) {
    throw new Error(
      `${label} failed: could not find input-simulator module. Input simulation requires the input-simulator service.`,
    )
  }

  const suffix = detail ? ` ${detail}` : ''
  throw new Error(
    `${label} failed${suffix}: ${err instanceof Error ? err.message : String(err)}`,
  )
}

function runWindowsMouseScript(script: string, timeout: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], {
      shell: false,
      windowsHide: true,
      timeout,
    })

    child.on('error', (err) => {
      reject(new Error(err.message))
    })

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`exit code ${code}`))
      } else {
        resolve()
      }
    })
  })
}

async function sleepInterruptibly(ms: number, isAborted: () => boolean): Promise<void> {
  const interval = 25
  let elapsed = 0

  while (elapsed < ms) {
    if (isAborted()) throw new Error('Macro aborted')
    const chunk = Math.min(interval, ms - elapsed)
    await new Promise((resolve) => setTimeout(resolve, chunk))
    elapsed += chunk
  }
}

export async function executeMouseAction(
  type: string,
  config: Record<string, unknown>,
  { inputSimulator }: InputAutomationDependencies,
): Promise<WorkflowExecutorResult> {
  const x = Number(config.x ?? 0)
  const y = Number(config.y ?? 0)

  try {
    switch (type) {
      case 'click': {
        const button = (config.button as MouseButton) ?? 'left'
        const clicks = Number(config.clicks ?? 1)
        console.log(`[Input] click ${button} x${clicks} at (${x}, ${y})`)
        await inputSimulator.mouseClick(x, y, button, clicks)
        break
      }
      case 'double-click':
        console.log(`[Input] double-click at (${x}, ${y})`)
        await inputSimulator.mouseClick(x, y, 'left', 2)
        break
      case 'right-click':
        console.log(`[Input] right-click at (${x}, ${y})`)
        await inputSimulator.mouseClick(x, y, 'right')
        break
      case 'mouse-move': {
        const duration = Number(config.duration ?? 0)
        console.log(`[Input] mouse-move to (${x}, ${y}) over ${duration}ms`)
        await inputSimulator.mouseMove(x, y, duration)
        break
      }
      default:
        throw new Error(`Unknown mouse action: ${type}`)
    }

    return createResult({ action: type, x, y })
  } catch (err) {
    normalizeInputError(type, err, `at (${x}, ${y})`)
  }
}

export async function executeScroll(
  config: Record<string, unknown>,
  { inputSimulator }: InputAutomationDependencies,
): Promise<WorkflowExecutorResult> {
  const direction = String(config.direction ?? 'down')
  const amount = Number(config.amount ?? 3)

  console.log(`[Input] scroll ${direction} x${amount}`)
  try {
    await inputSimulator.mouseScroll(direction as ScrollDirection, amount)
    return createResult({ action: 'scroll', direction, amount })
  } catch (err) {
    normalizeInputError('Scroll', err, `(direction: ${direction}, amount: ${amount})`)
  }
}

export async function executeKeyboardAction(
  type: string,
  config: Record<string, unknown>,
  { inputSimulator }: InputAutomationDependencies,
): Promise<WorkflowExecutorResult> {
  const text = String(config.text ?? config.keys ?? '')

  if (!text) throw new Error(`${type} failed: no text or keys configured`)

  try {
    switch (type) {
      case 'type-text': {
        const delay = Number(config.delay ?? config.intervalMs ?? 0)
        console.log(`[Input] type-text: "${text}" (delay: ${delay}ms)`)
        await inputSimulator.typeText(text, delay)
        break
      }
      case 'send-keys': {
        const stagger = config.stagger === true
        if (stagger) {
          // Split "Ctrl+Shift+S" into parts and fire them individually with
          // ~20 ms between presses. Useful for apps that don't receive
          // simultaneous modifier+key combos.
          const parts = text.split('+').map((p) => p.trim()).filter(Boolean)
          console.log(`[Input] send-keys (staggered): "${text}" → ${parts.join(', ')}`)
          for (let i = 0; i < parts.length; i++) {
            await inputSimulator.sendKeys(parts[i])
            if (i < parts.length - 1) await new Promise((r) => setTimeout(r, 20))
          }
        } else {
          console.log(`[Input] send-keys: "${text}"`)
          await inputSimulator.sendKeys(text)
        }
        break
      }
      default:
        throw new Error(`Unknown keyboard action: ${type}`)
    }

    return createResult({ action: type, text })
  } catch (err) {
    normalizeInputError(type, err, `for "${text}"`)
  }
}

export async function executeHotkey(
  config: Record<string, unknown>,
  { inputSimulator }: InputAutomationDependencies,
): Promise<WorkflowExecutorResult> {
  const keys = String(config.keys ?? '')

  if (!keys) throw new Error('Hotkey failed: no keys configured')

  console.log(`[Input] hotkey: "${keys}"`)
  try {
    await inputSimulator.sendKeys(keys)
    return createResult({ action: 'hotkey', keys })
  } catch (err) {
    normalizeInputError('Hotkey', err, `for "${keys}"`)
  }
}

export async function executeDragDrop(
  config: Record<string, unknown>,
  { inputSimulator }: InputAutomationDependencies,
): Promise<WorkflowExecutorResult> {
  const fromX = Number(config.fromX ?? 0)
  const fromY = Number(config.fromY ?? 0)
  const toX = Number(config.toX ?? 0)
  const toY = Number(config.toY ?? 0)
  const duration = Number(config.duration ?? 500)

  console.log(`[Input] drag-drop from (${fromX},${fromY}) to (${toX},${toY}) over ${duration}ms`)

  try {
    await inputSimulator.mouseMove(fromX, fromY, 0)
    await new Promise((resolve) => setTimeout(resolve, 50))

    const steps = Math.max(10, Math.floor(duration / 16))
    const stepLines: string[] = []
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const currentX = Math.round(fromX + (toX - fromX) * t)
      const currentY = Math.round(fromY + (toY - fromY) * t)
      stepLines.push(`[User32]::SetCursorPos(${currentX}, ${currentY}); Start-Sleep -Milliseconds 16`)
    }

    const powerShellScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class User32 {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, IntPtr dwExtraInfo);
}
"@
[User32]::SetCursorPos(${fromX}, ${fromY})
Start-Sleep -Milliseconds 50
[User32]::mouse_event(0x0002, 0, 0, 0, [IntPtr]::Zero)
${stepLines.join('\n')}
[User32]::mouse_event(0x0004, 0, 0, 0, [IntPtr]::Zero)
`.trim()

    await runWindowsMouseScript(powerShellScript, duration + 10_000)

    return createResult({ action: 'drag-drop', fromX, fromY, toX, toY, duration })
  } catch (err) {
    normalizeInputError('Drag-drop', err)
  }
}

export async function executeClickHold(
  config: Record<string, unknown>,
  _dependencies: InputAutomationDependencies,
): Promise<WorkflowExecutorResult> {
  const x = Number(config.x ?? 0)
  const y = Number(config.y ?? 0)
  const button = String(config.button ?? 'left') as MouseButton
  const holdMs = Number(config.holdMs ?? 1000)

  console.log(`[Input] click-hold ${button} at (${x},${y}) for ${holdMs}ms`)

  try {
    const downFlag = button === 'right' ? '0x0008' : button === 'middle' ? '0x0020' : '0x0002'
    const upFlag = button === 'right' ? '0x0010' : button === 'middle' ? '0x0040' : '0x0004'

    const powerShellScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class User32 {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, IntPtr dwExtraInfo);
}
"@
[User32]::SetCursorPos(${x}, ${y})
Start-Sleep -Milliseconds 50
[User32]::mouse_event(${downFlag}, 0, 0, 0, [IntPtr]::Zero)
Start-Sleep -Milliseconds ${holdMs}
[User32]::mouse_event(${upFlag}, 0, 0, 0, [IntPtr]::Zero)
`.trim()

    await runWindowsMouseScript(powerShellScript, holdMs + 10_000)

    return createResult({ action: 'click-hold', x, y, button, holdMs })
  } catch (err) {
    normalizeInputError('Click-hold', err)
  }
}

export async function executeRunMacro(
  config: Record<string, unknown>,
  { getMacroById, inputSimulator, isAborted }: MacroExecutionDependencies,
): Promise<WorkflowExecutorResult> {
  // papaparse is a runtime dep; use a defensive require so tsc doesn't error
  // if types aren't installed locally. Falls back to a minimal parser.
  interface PapaResult<T> { data: T[] }
  interface PapaLike {
    parse<T>(input: string, cfg: { header?: boolean; skipEmptyLines?: boolean }): PapaResult<T>
  }
  let Papa: PapaLike
  try {

    Papa = require('papaparse') as PapaLike
  } catch {
    Papa = {
      parse<T>(input: string): PapaResult<T> {
        const lines = input.trim().split(/\r?\n/).filter(Boolean)
        if (lines.length < 2) return { data: [] }
        const headers = lines[0].split(',').map((h) => h.trim())
        const data = lines.slice(1).map((line) => {
          const vals = line.split(',').map((v) => v.trim())
          const obj: Record<string, string> = {}
          headers.forEach((h, i) => { obj[h] = vals[i] ?? '' })
          return obj as unknown as T
        })
        return { data }
      },
    }
  }

  const macroId = String(config.macroId ?? '')
  const speed = Math.max(0.1, Number(config.speed ?? 1))
  const repeatCount = Math.max(1, Number(config.repeatCount ?? 1))
  const delayBetweenRepeats = Math.max(0, Number(config.delayBetweenRepeats ?? 0))
  const useWindowAnchors = config.useWindowAnchors !== false
  const dryRun = config.dryRun === true
  const errorMode = (config.errorMode as string) === 'continue' ? 'continue' : 'stop'

  // CSV binding config
  const csvSource = (config.csvSource as string) ?? 'none'
  const csvContent = String(config.csvContent ?? '')
  const csvRowsInline = config.csvRows // optional pre-parsed array from variables

  if (!macroId) throw new Error('No macro selected')

  const macro = getMacroById(macroId)
  if (!macro) throw new Error(`Macro not found: ${macroId}`)

  let events: MacroEvent[]
  try {
    events = JSON.parse(macro.eventsJson)
  } catch {
    throw new Error('Invalid macro data')
  }

  if (!events || events.length === 0) {
    return createResult({
      success: true,
      macroName: macro.name,
      iterations: 0,
      totalDuration: 0,
    })
  }

  // Build rows based on CSV source
  let rows: Record<string, string>[] = []
  if (csvSource === 'inline' && csvContent.trim()) {
    const parsed = Papa.parse<Record<string, string>>(csvContent, { header: true, skipEmptyLines: true })
    rows = parsed.data ?? []
  } else if (csvSource === 'variable' && Array.isArray(csvRowsInline)) {
    rows = csvRowsInline as Record<string, string>[]
  }

  const iterations = rows.length > 0 ? rows.length : repeatCount
  const startedAt = Date.now()
  let successes = 0
  let failures = 0

  for (let iterationIndex = 0; iterationIndex < iterations; iterationIndex++) {
    if (isAborted()) throw new Error('Macro aborted')

    const row = rows[iterationIndex] ?? undefined
    const ctx = { row, rowIndex: iterationIndex + 1 }

    try {
      let lastTimestamp = events[0].timestamp
      for (const event of events) {
        if (isAborted()) throw new Error('Macro aborted')

        const delay = Math.max(0, (event.timestamp - lastTimestamp) / speed)
        if (delay > 10) {
          await sleepInterruptibly(delay, isAborted)
        }
        lastTimestamp = event.timestamp

        const absX = Number(event.data.x ?? 0)
        const absY = Number(event.data.y ?? 0)

        // Window-anchor translation is handled by the caller-side resolver in
        // the recorder IPC replay path; for workflow-path playback we call
        // inputSimulator directly and pass absolute coords. Anchor resolution
        // is an opt-in that requires the native addon.
        let x = absX, y = absY
        const anchor = (event as { windowAnchor?: { title: string; processName: string; clientX: number; clientY: number } }).windowAnchor
        if (useWindowAnchors && anchor) {
          try {
            const resolved = resolveCoords(absX, absY, anchor, true)
            x = resolved.x; y = resolved.y
          } catch { /* fall back to absolute */ }
        }

        if (dryRun) continue

        switch (event.type) {
          case 'click':
            await inputSimulator.mouseClick(x, y, (event.data.button as string) === 'right' ? 'right' : 'left')
            break
          case 'double-click':
            await inputSimulator.mouseClick(x, y, 'left', 2)
            break
          case 'right-click':
            await inputSimulator.mouseClick(x, y, 'right')
            break
          case 'mouse-move':
            await inputSimulator.mouseMove(x, y)
            break
          case 'type-text': {
            const raw = String(event.data.text ?? '')
            const bound = rows.length > 0 ? substitute(raw, ctx) : raw
            // Scale per-keystroke interval inversely with playback speed.
            // Default 30 ms/key at 1× → 15 ms/key at 2×, 60 ms/key at 0.5×.
            const typingInterval = Math.round(30 / speed)
            await inputSimulator.typeText(bound, typingInterval)
            break
          }
          case 'key-press':
            await inputSimulator.sendKeys(String(event.data.key ?? ''))
            break
          case 'scroll':
            await inputSimulator.mouseScroll(
              (event.data.direction as string) === 'up' ? 'up' : 'down',
              Number(event.data.amount ?? 3),
            )
            break
        }
      }

      successes++
    } catch (err) {
      failures++
      if (errorMode === 'stop') throw err
      // else continue to next iteration
    }

    if (iterationIndex < iterations - 1 && delayBetweenRepeats > 0) {
      await sleepInterruptibly(delayBetweenRepeats, isAborted)
    }

    // Repeat mode (no CSV) — respect original repeatCount loop semantics above
    if (rows.length === 0 && iterationIndex >= repeatCount - 1) break
  }

  return createResult({
    success: failures === 0,
    macroName: macro.name,
    iterations,
    successes,
    failures,
    totalDuration: Date.now() - startedAt,
    dryRun,
  })
}
