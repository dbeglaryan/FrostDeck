// ---------------------------------------------------------------------------
// FrostDeck  -  Shell Service
// ---------------------------------------------------------------------------
// Thin, safe wrappers around Electron's `shell` module + related native
// operations (reveal, trash, open-external). Every path argument goes
// through the workflow execution guards so sensitive system paths can't be
// targeted, even via template expansion.
// ---------------------------------------------------------------------------

import { shell } from 'electron'
import { assertSafeWorkflowPath, assertSafeWorkflowUrl, assertSafeWorkflowDeletionPath } from './workflow-execution-guards'
import { expandPath } from './path-templates'
import { startProgram } from '../utils/start-program'

export interface ShellResult {
  success: boolean
  path?: string
  url?: string
  error?: string
}

/**
 * Resolve the user-supplied path through `expandPath` + safety guards.
 * Throws on unsafe paths.
 */
export function resolveSafePath(input: string, label = 'Path'): string {
  const expanded = expandPath(input)
  return assertSafeWorkflowPath(expanded, label)
}

/**
 * Open a file or folder using the OS default handler. Used by
 * `open-folder` (directory) and `open-with` (file with default app).
 */
export async function openPath(target: string, label = 'Open path'): Promise<ShellResult> {
  const safe = resolveSafePath(target, label)
  const err = await shell.openPath(safe)
  if (err) return { success: false, path: safe, error: err }
  return { success: true, path: safe }
}

/**
 * Reveal a file or folder in Explorer / Finder (selects the item).
 */
export function revealInFolder(target: string, label = 'Reveal path'): ShellResult {
  const safe = resolveSafePath(target, label)
  shell.showItemInFolder(safe)
  return { success: true, path: safe }
}

/**
 * Open an http/https URL in the default browser. Blocks file://, data://,
 * loopback, private IPs, and the cloud metadata host via guards.
 */
export async function openExternalUrl(url: string, label = 'Open URL'): Promise<ShellResult> {
  const safe = assertSafeWorkflowUrl(url, label, ['http:', 'https:', 'mailto:'])
  await shell.openExternal(safe)
  return { success: true, url: safe }
}

/**
 * Move a file or directory to the recycle bin / trash. Safer default than
 * permanent delete. Uses `shell.trashItem` which handles cross-platform
 * recycle-bin semantics.
 */
export async function trashPath(target: string, label = 'Trash path'): Promise<ShellResult> {
  // Deletion guard disallows filesystem roots and the home directory itself.
  const expanded = expandPath(target)
  const safe = assertSafeWorkflowDeletionPath(expanded, label)
  await shell.trashItem(safe)
  return { success: true, path: safe }
}

/**
 * Open a file with a specific application (or the OS default when
 * `appPath` is empty).
 */
export async function openWith(filePath: string, appPath?: string): Promise<ShellResult> {
  const safeFile = resolveSafePath(filePath, 'Open-with file')
  if (!appPath) {
    return openPath(safeFile, 'Open-with default')
  }
  const safeApp = resolveSafePath(appPath, 'Open-with application')
  try {
    await startProgram(safeApp, [safeFile])
    return { success: true, path: safeFile }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}
