// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow Execution Guardrails
// ---------------------------------------------------------------------------

import * as os from 'os'
import * as path from 'path'

const DEFAULT_URL_PROTOCOLS = ['http:', 'https:']
const METADATA_HOSTS = new Set([
  '169.254.169.254',
  'metadata.google.internal',
  'metadata',
])

const POSIX_BLOCKED_PATHS = [
  '/etc/passwd',
  '/etc/shadow',
  '/etc/sudoers',
  '/root',
]

function normalizeForCompare(value: string): string {
  return process.platform === 'win32' ? value.toLowerCase() : value
}

function isSameOrDescendant(candidate: string, parent: string): boolean {
  const relative = path.relative(parent, candidate)
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

function isFilesystemRoot(candidate: string): boolean {
  const parsed = path.parse(candidate)
  return normalizeForCompare(candidate) === normalizeForCompare(parsed.root)
}

function sensitiveWindowsPathRoots(): string[] {
  const systemRoot = process.env.SystemRoot || 'C:\\Windows'
  return [
    path.resolve(systemRoot, 'System32', 'config'),
  ]
}

function sensitivePosixPathRoots(): string[] {
  return POSIX_BLOCKED_PATHS.map((blockedPath) => path.resolve(blockedPath))
}

function sensitivePathRoots(): string[] {
  return process.platform === 'win32' ? sensitiveWindowsPathRoots() : sensitivePosixPathRoots()
}

export function assertSafeWorkflowUrl(
  value: string,
  label: string,
  allowedProtocols: string[] = DEFAULT_URL_PROTOCOLS,
): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${label} must be a valid URL`)
  }

  if (!allowedProtocols.includes(url.protocol)) {
    throw new Error(`${label} uses blocked protocol "${url.protocol}"`)
  }

  const host = url.hostname.toLowerCase()
  if (METADATA_HOSTS.has(host)) {
    throw new Error(`${label} points to a blocked metadata host`)
  }

  return url.toString()
}

export function resolveWorkflowPath(value: string): string {
  return path.resolve(value)
}

export function assertSafeWorkflowPath(value: string, label: string): string {
  const resolved = resolveWorkflowPath(value)
  const comparable = normalizeForCompare(resolved)

  for (const root of sensitivePathRoots()) {
    const resolvedRoot = path.resolve(root)
    if (isSameOrDescendant(comparable, normalizeForCompare(resolvedRoot))) {
      throw new Error(`${label} targets a blocked system path`)
    }
  }

  return resolved
}

export function assertSafeWorkflowDeletionPath(value: string, label: string): string {
  const resolved = assertSafeWorkflowPath(value, label)
  const home = path.resolve(os.homedir())

  if (isFilesystemRoot(resolved)) {
    throw new Error(`${label} cannot target a filesystem root`)
  }

  if (isSameOrDescendant(normalizeForCompare(home), normalizeForCompare(resolved))) {
    throw new Error(`${label} cannot target the user home directory, or a folder that holds it`)
  }

  return resolved
}
