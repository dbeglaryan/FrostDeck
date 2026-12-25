// ---------------------------------------------------------------------------
// FrostDeck  -  Filesystem Nodes Executor
// ---------------------------------------------------------------------------
// 11 new filesystem-focused nodes that cover the daily-use operations the
// original "File" category missed: create-folder, file-exists, file-info,
// rename-file, reveal-in-folder, open-folder, open-with, trash-file,
// find-files, file-hash, path-expand.
// ---------------------------------------------------------------------------

import { promises as fs } from 'fs'
import * as path from 'path'
import * as crypto from 'crypto'
import { assertSafeWorkflowPath } from '../workflow-execution-guards'
import { expandPath } from '../path-templates'
import { openPath, revealInFolder, trashPath, openWith } from '../shell-service'

export interface WorkflowExecutorResult {
  output: unknown
  activeHandle?: string
}

function createResult(output: unknown, activeHandle?: string): WorkflowExecutorResult {
  return { output, activeHandle }
}

function resolveSafe(input: unknown, label: string): string {
  const raw = String(input ?? '').trim()
  if (!raw) throw new Error(`${label} is required`)
  return assertSafeWorkflowPath(expandPath(raw), label)
}

// ---------------------------------------------------------------------------
// create-folder — make a directory (recursive by default)
// ---------------------------------------------------------------------------

export async function executeCreateFolder(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const folderPath = resolveSafe(config.path, 'Create Folder path')
  const recursive = config.recursive !== false
  try {
    await fs.mkdir(folderPath, { recursive })
    return createResult({ path: folderPath, created: true, recursive })
  } catch (err) {
    throw new Error(
      `create-folder failed for "${folderPath}": ${err instanceof Error ? err.message : String(err)}`,
    )
  }
}

// ---------------------------------------------------------------------------
// file-exists — branch on existence. Returns boolean + stat info, and uses
// `activeHandle` 'exists' | 'missing' so downstream edges can route.
// ---------------------------------------------------------------------------

export async function executeFileExists(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const target = resolveSafe(config.path, 'File Exists path')
  try {
    const stats = await fs.stat(target)
    return createResult(
      {
        path: target,
        exists: true,
        isFile: stats.isFile(),
        isDirectory: stats.isDirectory(),
        size: stats.size,
        mtime: stats.mtime.toISOString(),
      },
      'exists',
    )
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.includes('ENOENT')) {
      return createResult({ path: target, exists: false }, 'missing')
    }
    throw new Error(`file-exists failed: ${msg}`)
  }
}

// ---------------------------------------------------------------------------
// file-info — full stat output, fails on missing
// ---------------------------------------------------------------------------

export async function executeFileInfo(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const target = resolveSafe(config.path, 'File Info path')
  const stats = await fs.stat(target)
  return createResult({
    path: target,
    size: stats.size,
    mtime: stats.mtime.toISOString(),
    ctime: stats.ctime.toISOString(),
    atime: stats.atime.toISOString(),
    birthtime: stats.birthtime.toISOString(),
    isFile: stats.isFile(),
    isDirectory: stats.isDirectory(),
    isSymlink: stats.isSymbolicLink(),
    mode: stats.mode,
    uid: stats.uid,
    gid: stats.gid,
  })
}

// ---------------------------------------------------------------------------
// rename-file — rename within the same directory (safer than move-file)
// ---------------------------------------------------------------------------

export async function executeRenameFile(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const oldPath = resolveSafe(config.path, 'Rename File path')
  const newName = String(config.newName ?? '').trim()
  if (!newName) throw new Error('rename-file: New name is required')
  if (newName.includes('/') || newName.includes('\\')) {
    throw new Error('rename-file: New name must not contain slashes, use move-file for cross-directory moves')
  }
  const dir = path.dirname(oldPath)
  const newPath = path.join(dir, newName)
  // Ensure the new path is also safe (expandPath noop here since absolute)
  assertSafeWorkflowPath(newPath, 'Rename File destination')
  await fs.rename(oldPath, newPath)
  return createResult({ oldPath, newPath })
}

// ---------------------------------------------------------------------------
// reveal-in-folder — open Explorer/Finder with the item selected
// ---------------------------------------------------------------------------

export async function executeRevealInFolder(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const target = resolveSafe(config.path, 'Reveal in Folder path')
  const res = revealInFolder(target, 'Reveal in Folder')
  return createResult({ path: target, revealed: res.success })
}

// ---------------------------------------------------------------------------
// open-folder — open Explorer/Finder at the directory
// ---------------------------------------------------------------------------

export async function executeOpenFolder(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const target = resolveSafe(config.path, 'Open Folder path')
  // Validate it's actually a directory (or doesn't exist — both OK for shell.openPath)
  try {
    const stats = await fs.stat(target)
    if (stats.isFile()) {
      throw new Error(`open-folder: "${target}" is a file, not a folder. Use reveal-in-folder or open-with for files.`)
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (!msg.includes('ENOENT')) throw err
    // Doesn't exist — we'll let shell.openPath handle it (it opens parent)
  }
  const res = await openPath(target, 'Open Folder')
  if (!res.success) {
    throw new Error(`open-folder failed: ${res.error ?? 'unknown error'}`)
  }
  return createResult({ path: target, opened: true })
}

// ---------------------------------------------------------------------------
// open-with — open a file with default or specific application
// ---------------------------------------------------------------------------

export async function executeOpenWith(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const filePath = resolveSafe(config.path, 'Open With file')
  const appRaw = String(config.appPath ?? '').trim()
  const appPath = appRaw ? expandPath(appRaw) : undefined
  const res = await openWith(filePath, appPath)
  if (!res.success) {
    throw new Error(`open-with failed: ${res.error ?? 'unknown error'}`)
  }
  return createResult({ path: filePath, app: appPath ?? 'default', opened: true })
}

// ---------------------------------------------------------------------------
// trash-file — move to recycle bin (safer than permanent delete)
// ---------------------------------------------------------------------------

export async function executeTrashFile(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const target = resolveSafe(config.path, 'Trash File path')
  const res = await trashPath(target, 'Trash File')
  if (!res.success) {
    throw new Error(`trash-file failed: ${res.error ?? 'unknown error'}`)
  }
  return createResult({ path: target, trashed: true })
}

// ---------------------------------------------------------------------------
// find-files — glob search with recursion + limits
// ---------------------------------------------------------------------------

async function collectFiles(
  root: string,
  glob: RegExp,
  recursive: boolean,
  maxResults: number,
  followSymlinks: boolean,
  results: string[],
): Promise<boolean> {
  let entries: import('fs').Dirent[]
  try {
    entries = await fs.readdir(root, { withFileTypes: true })
  } catch {
    return false
  }
  for (const entry of entries) {
    if (results.length >= maxResults) return true
    const full = path.join(root, entry.name)
    if (entry.isDirectory()) {
      if (recursive) {
        const truncated = await collectFiles(full, glob, recursive, maxResults, followSymlinks, results)
        if (truncated) return true
      }
    } else if (entry.isSymbolicLink() && followSymlinks) {
      try {
        const real = await fs.stat(full)
        if (real.isDirectory() && recursive) {
          await collectFiles(full, glob, recursive, maxResults, followSymlinks, results)
        } else if (real.isFile() && glob.test(entry.name)) {
          results.push(full)
        }
      } catch { /* skip broken symlink */ }
    } else if (entry.isFile()) {
      if (glob.test(entry.name)) results.push(full)
    }
  }
  return results.length >= maxResults
}

/**
 * Convert a basename-oriented glob (`*.txt`, `report*.csv`, `?.log`) into a
 * regex. We don't try to match the full path — just the basename — so users
 * pass the directory separately. That's simpler and matches the "find-files
 * in a folder" mental model.
 */
function globToRegex(glob: string): RegExp {
  if (!glob || glob === '*' || glob === '**' || glob === '**/*') return /.*/
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '.*')
    .replace(/\*/g, '[^/\\\\]*')
    .replace(/\?/g, '.')
  return new RegExp('^' + escaped + '$', 'i')
}

export async function executeFindFiles(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const directory = resolveSafe(config.directory, 'Find Files directory')
  const glob = String(config.glob ?? '*').trim() || '*'
  const recursive = config.recursive !== false
  const maxResults = Math.max(1, Math.min(100000, Number(config.maxResults ?? 1000)))
  const followSymlinks = config.followSymlinks === true
  const regex = globToRegex(glob)
  const results: string[] = []
  const truncated = await collectFiles(directory, regex, recursive, maxResults, followSymlinks, results)
  return createResult({
    directory,
    glob,
    files: results,
    count: results.length,
    truncated,
  })
}

// ---------------------------------------------------------------------------
// file-hash — compute content hash
// ---------------------------------------------------------------------------

export async function executeFileHash(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const filePath = resolveSafe(config.path, 'File Hash path')
  const algorithm = String(config.algorithm ?? 'sha256').toLowerCase()
  const allowed = ['md5', 'sha1', 'sha256', 'sha512']
  if (!allowed.includes(algorithm)) {
    throw new Error(`file-hash: unsupported algorithm "${algorithm}". Use one of: ${allowed.join(', ')}`)
  }
  const stats = await fs.stat(filePath)
  if (!stats.isFile()) throw new Error(`file-hash: "${filePath}" is not a regular file`)
  // Stream the file through the hasher so we don't blow up on large files.

  const fsSync = require('fs') as typeof import('fs')
  const hasher = crypto.createHash(algorithm)
  await new Promise<void>((resolve, reject) => {
    const stream = fsSync.createReadStream(filePath)
    stream.on('data', (chunk) => hasher.update(chunk as Buffer))
    stream.on('end', () => resolve())
    stream.on('error', (err) => reject(err))
  })
  return createResult({
    path: filePath,
    algorithm,
    hash: hasher.digest('hex'),
    size: stats.size,
  })
}

// ---------------------------------------------------------------------------
// path-expand — explicit one-shot template expansion
// ---------------------------------------------------------------------------

export async function executePathExpand(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const raw = String(config.template ?? '').trim()
  if (!raw) throw new Error('path-expand: template is required')
  const expanded = expandPath(raw)
  return createResult({ template: raw, expanded })
}
