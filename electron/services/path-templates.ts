// ---------------------------------------------------------------------------
// FrostDeck  -  Path Template Expansion
// ---------------------------------------------------------------------------
// Expand filesystem path templates beyond what the expression engine does
// in-string. `expandPath()` handles:
//
//   ~/...                    → os.homedir() + remainder
//   $HOME, $APPDATA, etc.    → env var expansion (POSIX and Windows styles)
//   %USERPROFILE%, %APPDATA% → Windows env var expansion
//   ./..., ../...            → resolved against process.cwd()
//
// Works in concert with the expression engine's `{{_home}}`, `{{_desktop}}`
// etc. built-ins: run the expression engine first to substitute those, then
// run `expandPath` to handle shell-style path prefixes.
// ---------------------------------------------------------------------------

import * as os from 'os'
import * as path from 'path'

/**
 * Expand a path template (`~`, `$VAR`, `%VAR%`) into an absolute path.
 * If the input is already absolute or doesn't use any template prefix,
 * returns it unchanged (normalized).
 */
export function expandPath(input: string): string {
  if (typeof input !== 'string' || input.length === 0) return input

  let expanded = input

  // `~` or `~/...` → home directory
  if (expanded === '~') {
    expanded = os.homedir()
  } else if (expanded.startsWith('~/') || expanded.startsWith('~\\')) {
    expanded = path.join(os.homedir(), expanded.slice(2))
  }

  // POSIX $VAR and ${VAR} expansion
  expanded = expanded.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_m, key: string) => process.env[key] ?? '')
  expanded = expanded.replace(/\$([A-Za-z_][A-Za-z0-9_]*)/g, (_m, key: string) => process.env[key] ?? '')

  // Windows %VAR% expansion
  expanded = expanded.replace(/%([A-Za-z_][A-Za-z0-9_]*)%/g, (_m, key: string) => process.env[key] ?? '')

  // Normalize slashes for current platform
  if (process.platform === 'win32') {
    expanded = expanded.replace(/\//g, '\\')
  }

  // Resolve to absolute if not already
  if (!path.isAbsolute(expanded)) {
    expanded = path.resolve(expanded)
  }

  return path.normalize(expanded)
}

/**
 * Check whether a path can be expanded further (contains `~`, `$VAR`, or
 * `%VAR%` tokens). Useful for deciding whether to call `expandPath`.
 */
export function needsExpansion(input: string): boolean {
  if (typeof input !== 'string') return false
  return /^~|\$[A-Za-z_]|%[A-Za-z_][A-Za-z0-9_]*%/.test(input)
}
