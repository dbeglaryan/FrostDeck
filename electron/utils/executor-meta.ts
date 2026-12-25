// ---------------------------------------------------------------------------
// FrostDeck — Executor meta helpers
// ---------------------------------------------------------------------------
// Standardises the output shape every workflow executor returns. Each node
// result carries a `_meta` object that downstream expressions and the logger
// can rely on (durationMs, resolvedSource, warnings[]). Category-specific
// helpers (shellMeta, httpMeta, windowMeta, fileMeta) add the domain fields.
// ---------------------------------------------------------------------------

export interface ExecutorMeta {
  durationMs: number
  resolvedSource: string
  warnings: string[]
}

export interface ShellMeta extends ExecutorMeta {
  exitCode: number | null
  stdoutLines: string[]
  stderrLines: string[]
  signalReceived?: string
  command: string
}

export interface HttpCookie {
  name: string
  value: string
  domain?: string
}

export interface HttpMeta extends ExecutorMeta {
  status: number
  responseTimeMs: number
  finalUrl: string
  cookies: HttpCookie[]
  contentType?: string
}

export interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface WindowMeta extends ExecutorMeta {
  bounds?: WindowBounds
  pid?: number
  processName?: string
  isMaximized?: boolean
  isMinimized?: boolean
}

export interface FileMeta extends ExecutorMeta {
  path: string
  size?: number
  mtime?: string
  mimeType?: string
  overwritten?: boolean
}

type MaybePromise<T> = T | Promise<T>

/**
 * Wrap an executor body so its return value gets a standard `_meta` block.
 * Errors thrown inside `fn` are re-thrown unchanged — we do not swallow.
 *
 * The `extraMeta` parameter lets a caller pre-seed warnings or override the
 * resolved source (rare) without mutating the returned object afterwards.
 */
export async function withMeta<T>(
  source: string,
  fn: () => MaybePromise<T>,
  extraMeta: Partial<ExecutorMeta> = {},
): Promise<T & { _meta: ExecutorMeta }> {
  const startedAt = Date.now()
  const result = await fn()
  const durationMs = Date.now() - startedAt
  const meta: ExecutorMeta = {
    durationMs,
    resolvedSource: extraMeta.resolvedSource ?? source,
    warnings: extraMeta.warnings ?? [],
  }
  // `result` may be a primitive. Guard the spread so we don't crash on null.
  if (result !== null && typeof result === 'object') {
    return { ...(result as object), _meta: meta } as T & { _meta: ExecutorMeta }
  }
  // For non-object payloads we wrap in an object carrying `value`.
  return { value: result, _meta: meta } as unknown as T & { _meta: ExecutorMeta }
}

/**
 * Split a multi-line stdout/stderr chunk into individual lines.
 * - Normalises CRLF → LF.
 * - Drops a single trailing newline (common with `\n`-terminated streams)
 *   so callers don't see a phantom empty line.
 */
export function splitLines(raw: string | null | undefined): string[] {
  if (!raw) return []
  const normalised = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  // Trim exactly one trailing newline, not all whitespace — users may care.
  const body = normalised.endsWith('\n') ? normalised.slice(0, -1) : normalised
  if (body === '') return []
  return body.split('\n')
}

export interface ShellMetaOptions {
  signalReceived?: string
  startedAt?: number
  warnings?: string[]
}

export function shellMeta(
  source: string,
  exitCode: number | null,
  stdout: string,
  stderr: string,
  command: string,
  options: ShellMetaOptions = {},
): ShellMeta {
  const durationMs = options.startedAt ? Date.now() - options.startedAt : 0
  return {
    durationMs,
    resolvedSource: source,
    warnings: options.warnings ?? [],
    exitCode,
    stdoutLines: splitLines(stdout),
    stderrLines: splitLines(stderr),
    ...(options.signalReceived ? { signalReceived: options.signalReceived } : {}),
    command,
  }
}

export interface HttpMetaOptions {
  startedAt?: number
  warnings?: string[]
  contentType?: string
}

export function httpMeta(
  source: string,
  status: number,
  responseTimeMs: number,
  finalUrl: string,
  cookies: HttpCookie[],
  options: HttpMetaOptions = {},
): HttpMeta {
  const durationMs = options.startedAt ? Date.now() - options.startedAt : responseTimeMs
  return {
    durationMs,
    resolvedSource: source,
    warnings: options.warnings ?? [],
    status,
    responseTimeMs,
    finalUrl,
    cookies,
    ...(options.contentType ? { contentType: options.contentType } : {}),
  }
}

export interface WindowMetaOptions {
  startedAt?: number
  warnings?: string[]
  bounds?: WindowBounds
  pid?: number
  processName?: string
  isMaximized?: boolean
  isMinimized?: boolean
}

export function windowMeta(source: string, options: WindowMetaOptions = {}): WindowMeta {
  const durationMs = options.startedAt ? Date.now() - options.startedAt : 0
  return {
    durationMs,
    resolvedSource: source,
    warnings: options.warnings ?? [],
    ...(options.bounds ? { bounds: options.bounds } : {}),
    ...(options.pid !== undefined ? { pid: options.pid } : {}),
    ...(options.processName ? { processName: options.processName } : {}),
    ...(options.isMaximized !== undefined ? { isMaximized: options.isMaximized } : {}),
    ...(options.isMinimized !== undefined ? { isMinimized: options.isMinimized } : {}),
  }
}

export interface FileMetaOptions {
  startedAt?: number
  warnings?: string[]
  size?: number
  mtime?: string
  mimeType?: string
  overwritten?: boolean
}

export function fileMeta(
  source: string,
  path: string,
  options: FileMetaOptions = {},
): FileMeta {
  const durationMs = options.startedAt ? Date.now() - options.startedAt : 0
  return {
    durationMs,
    resolvedSource: source,
    warnings: options.warnings ?? [],
    path,
    ...(options.size !== undefined ? { size: options.size } : {}),
    ...(options.mtime ? { mtime: options.mtime } : {}),
    ...(options.mimeType ? { mimeType: options.mimeType } : {}),
    ...(options.overwritten !== undefined ? { overwritten: options.overwritten } : {}),
  }
}
