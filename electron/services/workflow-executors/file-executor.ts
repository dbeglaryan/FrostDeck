import { constants as fsConstants } from 'fs'
import { access, copyFile, readFile, readdir, rename, rm, stat, unlink, writeFile } from 'fs/promises'
import * as path from 'path'
import { spawn } from 'child_process'
import {
  assertSafeWorkflowDeletionPath,
  assertSafeWorkflowPath,
  assertSafeWorkflowUrl,
} from '../workflow-execution-guards'
import { psQuote } from '../../utils/powershell'
import type { WorkflowExecutorResult } from './types'

const DEFAULT_NODE_TIMEOUT_MS = 30_000

export async function executeReadFile(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const filePath = String(config.path ?? '')
  const encoding = String(config.encoding ?? 'utf-8') as BufferEncoding

  if (!filePath) throw new Error('Read file failed: no file path configured')

  const safePath = assertSafeWorkflowPath(filePath, 'Read file path')

  try {
    const content = await readFile(safePath, { encoding })
    return { output: { path: safePath, content, size: content.length }, activeHandle: undefined }
  } catch (err) {
    if (err instanceof Error && err.message.includes('ENOENT')) {
      throw new Error(`File not found: ${safePath}`)
    }
    throw new Error(
      `Read file failed for ${safePath}: ${err instanceof Error ? err.message : String(err)}`,
    )
  }
}

export async function executeWriteFile(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const filePath = String(config.path ?? '')
  const content = String(config.content ?? '')
  const encoding = String(config.encoding ?? 'utf-8') as BufferEncoding

  if (!filePath) throw new Error('Write file failed: no file path configured')

  const safePath = assertSafeWorkflowPath(filePath, 'Write file path')
  await writeFile(safePath, content, { encoding, flag: config.append === true ? 'a' : 'w' })
  return { output: { path: safePath, written: content.length }, activeHandle: undefined }
}

export async function executeCopyFile(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const source = String(config.source ?? '')
  const destination = String(config.destination ?? '')
  const overwrite = config.overwrite !== false

  if (!source) throw new Error('Copy file failed: no source path configured')
  if (!destination) throw new Error('Copy file failed: no destination path configured')

  const safeSource = assertSafeWorkflowPath(source, 'Copy source path')
  const safeDestination = assertSafeWorkflowPath(destination, 'Copy destination path')

  try {
    await access(safeSource, fsConstants.R_OK)
  } catch {
    throw new Error(`Copy file failed: source file not found: ${safeSource}`)
  }

  if (!overwrite) {
    try {
      await access(safeDestination, fsConstants.F_OK)
      throw new Error(`Copy file failed: destination already exists and overwrite is disabled: ${safeDestination}`)
    } catch (err) {
      if (err instanceof Error && err.message.includes('overwrite is disabled')) {
        throw err
      }
    }
  }

  await copyFile(safeSource, safeDestination)
  return { output: { source: safeSource, destination: safeDestination }, activeHandle: undefined }
}

export async function executeDeleteFile(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const filePath = String(config.path ?? '')
  const recursive = Boolean(config.recursive ?? false)

  if (!filePath) throw new Error('Delete file failed: no path specified')
  const safePath = assertSafeWorkflowDeletionPath(filePath, 'Delete file path')

  try {
    const fileStat = await stat(safePath)
    if (fileStat.isDirectory()) {
      await rm(safePath, { recursive })
    } else {
      await unlink(safePath)
    }
    return { output: { deleted: safePath, recursive }, activeHandle: undefined }
  } catch (err) {
    if (err instanceof Error && err.message.includes('ENOENT')) {
      throw new Error(`Delete file failed: path not found: ${safePath}`)
    }
    throw new Error(
      `Delete file failed for ${safePath}: ${err instanceof Error ? err.message : String(err)}`,
    )
  }
}

export async function executeMoveFile(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const source = String(config.source ?? '')
  const destination = String(config.destination ?? '')

  if (!source) throw new Error('Move file failed: no source path configured')
  if (!destination) throw new Error('Move file failed: no destination path configured')

  const safeSource = assertSafeWorkflowDeletionPath(source, 'Move source path')
  const safeDestination = assertSafeWorkflowPath(destination, 'Move destination path')

  try {
    await rename(safeSource, safeDestination)
  } catch (err) {
    if (err instanceof Error && err.message.includes('EXDEV')) {
      await copyFile(safeSource, safeDestination)
      await unlink(safeSource)
    } else {
      throw new Error(
        `Move file failed: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }

  return { output: { source: safeSource, destination: safeDestination }, activeHandle: undefined }
}

export async function executeListFiles(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const directory = String(config.directory ?? '')
  const pattern = String(config.pattern ?? '*')
  const recursive = Boolean(config.recursive ?? false)

  if (!directory) throw new Error('List files failed: no directory specified')

  const safeDirectory = assertSafeWorkflowPath(directory, 'List files directory')
  const entries = await readdir(safeDirectory, { withFileTypes: true, recursive })

  const regexPattern = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.')
  const regex = new RegExp(`^${regexPattern}$`, 'i')

  const files = await Promise.all(
    entries
      .filter((entry) => regex.test(entry.name))
      .map(async (entry) => {
        const dir = entry.parentPath ?? safeDirectory
        const filePath = path.join(dir, entry.name)
        // A file can go away, or be locked, between the listing and this.
        const details = await stat(filePath).catch(() => null)
        return {
          name: entry.name,
          path: filePath,
          dir,
          isDirectory: entry.isDirectory(),
          size: details?.size ?? null,
          /** Whole days since the last change. */
          age: details ? Math.max(0, Math.floor((Date.now() - details.mtimeMs) / 86_400_000)) : null,
        }
      }),
  )

  return { output: files, activeHandle: undefined }
}

export async function executeZipFiles(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const files = String(config.files ?? '')
  const outputPath = String(config.outputPath ?? '')
  const action = String(config.action ?? 'compress')

  if (!outputPath) throw new Error('Zip files failed: no output path specified')
  const safeOutputPath = assertSafeWorkflowPath(outputPath, 'Zip output path')

  let psCommand: string

  if (action === 'extract') {
    if (!files) throw new Error('Zip files failed: no archive path specified')
    const safeArchivePath = assertSafeWorkflowPath(files, 'Zip archive path')
    psCommand = `Expand-Archive -LiteralPath ${psQuote(safeArchivePath)} -DestinationPath ${psQuote(safeOutputPath)} -Force`
  } else {
    if (!files) throw new Error('Zip files failed: no files specified')
    // A pattern such as C:\Reports\*.pdf means every match. Anything else is one exact name.
    const pathOption = /[*?]/.test(files) ? '-Path' : '-LiteralPath'
    psCommand = `Compress-Archive ${pathOption} ${psQuote(files)} -DestinationPath ${psQuote(safeOutputPath)} -Force`
  }

  return new Promise((resolve, reject) => {
    // Without Stop, PowerShell can print an error and still end as if all went well.
    const script = `$ErrorActionPreference = 'Stop'; ${psCommand}`
    const child = spawn('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], {
      shell: false,
      windowsHide: true,
      timeout: DEFAULT_NODE_TIMEOUT_MS,
    })

    let stdout = ''
    let stderr = ''

    child.stdout?.on('data', (data) => { stdout += data.toString() })
    child.stderr?.on('data', (data) => { stderr += data.toString() })

    child.on('error', (err) => {
      reject(new Error(`Zip files failed: ${err.message}`))
    })

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`Zip files failed: ${stderr || stdout}`))
      } else {
        resolve({ output: { action, files, outputPath: safeOutputPath }, activeHandle: undefined })
      }
    })
  })
}

export async function executeUploadFile(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const url = String(config.url ?? '')
  const filePath = String(config.filePath ?? config.path ?? '')
  const fieldName = String(config.fieldName ?? 'file')
  const method = String(config.method ?? 'POST').toUpperCase()
  const headers: Record<string, string> = { ...((config.headers as Record<string, string>) ?? {}) }

  if (!url) throw new Error('Upload file failed: no URL configured')
  if (!filePath) throw new Error('Upload file failed: no file path configured')

  const safeUrl = assertSafeWorkflowUrl(url, 'Upload URL')
  const safePath = assertSafeWorkflowPath(filePath, 'Upload file path')

  const fileBuffer = await readFile(safePath)
  const fileName = path.basename(safePath)

  const boundary = `----FrostDeckBoundary${Date.now()}`
  const crlf = '\r\n'

  const preamble = `--${boundary}${crlf}Content-Disposition: form-data; name="${fieldName}"; filename="${fileName}"${crlf}Content-Type: application/octet-stream${crlf}${crlf}`
  const epilogue = `${crlf}--${boundary}--${crlf}`

  const preambleBuffer = Buffer.from(preamble, 'utf-8')
  const epilogueBuffer = Buffer.from(epilogue, 'utf-8')
  const body = Buffer.concat([preambleBuffer, fileBuffer, epilogueBuffer])

  headers['Content-Type'] = `multipart/form-data; boundary=${boundary}`

  const response = await fetch(safeUrl, {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(120_000),
  })

  const contentType = response.headers.get('content-type') ?? ''
  let responseBody: unknown
  if (contentType.includes('application/json')) {
    responseBody = await response.json()
  } else {
    responseBody = await response.text()
  }

  if (!response.ok) {
    throw new Error(`Upload file failed: ${response.status} ${response.statusText} at ${safeUrl}`)
  }

  return {
    output: {
      success: true,
      status: response.status,
      body: responseBody,
      fileName,
      fileSize: fileBuffer.length,
    },
    activeHandle: undefined,
  }
}

export async function executeDownloadFile(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const url = String(config.url ?? '')
  const rawSavePath = String(config.savePath ?? config.path ?? '')
  const headers: Record<string, string> = { ...((config.headers as Record<string, string>) ?? {}) }
  // When `autoFilename` is true the user can leave `savePath` as just a
  // folder — we derive the leaf filename from the URL's pathname (or, if
  // that's empty, from a Content-Disposition header).
  const autoFilename = !!config.autoFilename

  if (!url) throw new Error('Download file failed: no URL configured')
  if (!rawSavePath) throw new Error('Download file failed: no save path configured')

  const safeUrl = assertSafeWorkflowUrl(url, 'Download URL')

  const response = await fetch(safeUrl, { method: 'GET', headers, signal: AbortSignal.timeout(120_000) })

  if (!response.ok) {
    throw new Error(`Download file failed: ${response.status} ${response.statusText} at ${safeUrl}`)
  }

  // Resolve the final save path. If `autoFilename` is on OR the supplied
  // path looks like a directory (ends with / or \), append the derived
  // filename.
  let finalPath = rawSavePath
  const looksLikeDirectory = /[\\/]$/.test(rawSavePath)
  if (autoFilename || looksLikeDirectory) {
    const fromUrl = deriveFilenameFromUrl(safeUrl)
    const fromCd = deriveFilenameFromContentDisposition(response.headers.get('content-disposition'))
    // The server chooses this name, so only its last part counts. ..\..\x must not leave the folder.
    const leaf = [fromCd, fromUrl].map((name) => path.win32.basename(name ?? '')).find((name) => name && !/^\.+$/.test(name))
      ?? `download-${Date.now()}`
    finalPath = joinPathSafe(rawSavePath, leaf)
  }

  const safeSavePath = assertSafeWorkflowPath(finalPath, 'Download save path')

  const arrayBuffer = await response.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)
  await writeFile(safeSavePath, buffer)

  return {
    output: {
      success: true,
      savePath: safeSavePath,
      bytesWritten: buffer.length,
      status: response.status,
      contentType: response.headers.get('content-type') ?? '',
    },
    activeHandle: undefined,
  }
}

/** Extract the leaf filename from a URL — `/v1/.../report.pdf?x=1` → `report.pdf`. */
function deriveFilenameFromUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl)
    const last = u.pathname.split('/').filter(Boolean).pop() ?? ''
    const decoded = decodeURIComponent(last)
    // Guard against absurd names / extensions.
    if (!decoded || decoded.length > 180) return null
    // Only accept if it looks like a filename (contains a dot with extension,
    // or at minimum any non-path punctuation). Fall through to null otherwise.
    return /\.[A-Za-z0-9]{1,8}$/.test(decoded) || decoded.length >= 3 ? decoded : null
  } catch {
    return null
  }
}

/** Parse `Content-Disposition: attachment; filename="foo.pdf"` style headers. */
function deriveFilenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null
  const star = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)
  if (star) { try { return decodeURIComponent(star[1]) } catch { /* noop */ } }
  const plain = /filename\s*=\s*"([^"]+)"/i.exec(header) || /filename\s*=\s*([^;]+)/i.exec(header)
  return plain ? plain[1].trim() : null
}

/** Safely join a directory path with a filename using the correct separator. */
function joinPathSafe(dir: string, filename: string): string {
  const trimmed = dir.replace(/[\\/]+$/, '')
  const sep = /[\\]/.test(dir) && !/[/]/.test(dir) ? '\\' : '/'
  return `${trimmed}${sep}${filename}`
}
