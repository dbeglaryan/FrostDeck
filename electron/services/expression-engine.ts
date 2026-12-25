// ---------------------------------------------------------------------------
// FrostDeck  -  Expression Engine 2.0
// ---------------------------------------------------------------------------
// One grammar, one engine — shared by the workflow runner, the macro runtime,
// CSV binding, tile configs, and anywhere else the user writes `{{...}}`.
//
// Grammar (all resolved lazily, unknown tokens → empty string + optional warn):
//
//   {{_timestamp}}                 Date.now()
//   {{_date}} / {{_date:YYYY-MM-DD}} / {{_date:YYYYMMDD_HHmmss}}
//   {{_time}} / {{_time:HH:mm}}
//   {{_uuid}} / {{_nanoid}} / {{_nanoid:10}} / {{_random}} / {{_random:6}}
//   {{_home}}, {{_desktop}}, {{_documents}}, {{_downloads}}, {{_pictures}},
//   {{_videos}}, {{_music}}, {{_appdata}}, {{_userdata}}, {{_temp}}, {{_cache}}
//   {{env.VAR}}                    process.env.VAR
//   {{clipboard}}                  clipboard.readText() at expand time
//   {{_cursor.x}} / {{_cursor.y}}  screen cursor position
//   {{_activeWindow.title}} / {{_activeWindow.process}}
//   {{row.index}} / {{row.columnName}} / {{columnName}}   (CSV mode)
//   {{secrets.KEY}}                secrets vault lookup
//   {{nodeId.output}} / {{nodeId.output.deep.path}}
//   {{variableName}}               workflow variable
//   {{=1+2}} / {{=row.price * 1.1}}                       math expression
//   {{?row.status=="active":yes:no}}                      ternary
//   {{value | upper}} / {{value | lower | trim}}          piped filters
// ---------------------------------------------------------------------------

import { randomUUID } from 'crypto'
import * as os from 'os'
import { loadWinput } from '../utils/winput'

// ---------------------------------------------------------------------------
// Lazy Electron imports — the engine runs in the main process but is also
// unit-testable in isolation. Wrap electron access so tests don't explode.
// ---------------------------------------------------------------------------


let electronApi: any = null
function getElectron(): {
  app?: { getPath: (name: string) => string; getLocale?: () => string }
  clipboard?: { readText: () => string }
  screen?: {
    getCursorScreenPoint: () => { x: number; y: number }
    getAllDisplays?: () => Array<{ bounds: { x: number; y: number; width: number; height: number }; size?: { width: number; height: number } }>
    getPrimaryDisplay?: () => { bounds: { x: number; y: number; width: number; height: number }; size?: { width: number; height: number } }
  }
  net?: { isOnline?: () => boolean }
  powerMonitor?: { getSystemIdleTime?: () => number }
} {
  if (electronApi) return electronApi
  try {

    electronApi = require('electron')
  } catch {
    electronApi = {}
  }
  return electronApi
}

// Lazy native-addon accessor for {{_activeWindow.*}} — depends on the winput
// addon. Degrades gracefully when the addon isn't built.
let winputApi: {
  getForegroundWindow?: () => { title: string; processName: string } | null
} | null = null
function getWinput() {
  if (winputApi !== null) return winputApi
  const mod = loadWinput()
  winputApi = (mod?.native ?? mod ?? {}) as NonNullable<typeof winputApi>
  return winputApi
}

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface ExpressionContext {
  /** Current row values in CSV iteration mode, keyed by column name. */
  row?: Record<string, string | number>
  /** 1-based row index for CSV iteration. */
  rowIndex?: number
  /** Named workflow variables. */
  variables?: Record<string, unknown>
  /** Output values from named workflow nodes. */
  nodeOutputs?: Record<string, unknown>
  /** Secrets resolver (injected so we don't pull in the vault in tests). */
  resolveSecret?: (key: string) => string | null
  /** Optional log function for warnings on unresolved refs. */
  warn?: (msg: string) => void
}

export interface BuiltinDoc {
  token: string
  description: string
  example: string
  category: 'time' | 'random' | 'path' | 'env' | 'screen' | 'window' | 'data' | 'network' | 'system' | 'expression'
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

// Matches {{...}} but balanced for simple cases. Falls through to a token
// parser for advanced syntax (math/ternary/pipes).
const PLACEHOLDER_RE = /\{\{([^{}]+)\}\}/g

function pad2(n: number): string { return String(n).padStart(2, '0') }
function pad3(n: number): string { return String(n).padStart(3, '0') }
function pad4(n: number): string { return String(n).padStart(4, '0') }

/**
 * Format a Date using a subset of the date-fns format tokens. We don't pull
 * in date-fns — a focused subset keeps the engine tiny and dependency-free.
 */
function formatDate(d: Date, fmt: string): string {
  const year = d.getFullYear()
  const month = d.getMonth() + 1
  const day = d.getDate()
  const hours = d.getHours()
  const hours12 = hours % 12 || 12
  const minutes = d.getMinutes()
  const seconds = d.getSeconds()
  const ms = d.getMilliseconds()

  // Order longest→shortest so "YYYY" doesn't get mangled by a "YY" pass.
  const tokens: [RegExp, string][] = [
    [/YYYY/g, pad4(year)],
    [/YY/g, pad2(year % 100)],
    [/MM/g, pad2(month)],
    [/M(?![a-zA-Z])/g, String(month)],
    [/DD/g, pad2(day)],
    [/D(?![a-zA-Z])/g, String(day)],
    [/HH/g, pad2(hours)],
    [/hh/g, pad2(hours12)],
    [/H(?![a-zA-Z])/g, String(hours)],
    [/h(?![a-zA-Z])/g, String(hours12)],
    [/mm/g, pad2(minutes)],
    [/m(?![a-zA-Z])/g, String(minutes)],
    [/ss/g, pad2(seconds)],
    [/s(?![a-zA-Z])/g, String(seconds)],
    [/SSS/g, pad3(ms)],
    [/a/g, hours < 12 ? 'am' : 'pm'],
    [/A/g, hours < 12 ? 'AM' : 'PM'],
  ]
  let out = fmt
  for (const [re, val] of tokens) out = out.replace(re, val)
  return out
}

function randomAlphanumeric(len: number): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let out = ''
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

function nanoidLike(len: number): string {
  // URL-safe alphabet, small & fine for non-cryptographic IDs.
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'
  let out = ''
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

function systemPath(name: 'home' | 'desktop' | 'documents' | 'downloads' | 'pictures' | 'videos' | 'music' | 'appData' | 'userData' | 'temp' | 'cache'): string {
  const { app } = getElectron()
  if (app?.getPath) {
    try { return app.getPath(name) } catch { /* fall through */ }
  }
  // Fallback: derive from os/env so the engine is usable outside electron.
  const home = os.homedir()
  switch (name) {
    case 'home': return home
    case 'desktop': return `${home}/Desktop`
    case 'documents': return `${home}/Documents`
    case 'downloads': return `${home}/Downloads`
    case 'pictures': return `${home}/Pictures`
    case 'videos': return `${home}/Videos`
    case 'music': return `${home}/Music`
    case 'appData': return process.platform === 'win32' ? (process.env.APPDATA ?? home) : `${home}/.config`
    case 'userData': return `${home}/.config/frostdeck`
    case 'temp': return os.tmpdir()
    case 'cache': return process.platform === 'win32' ? (process.env.LOCALAPPDATA ?? home) : `${home}/.cache`
  }
}

// Tiny, safe arithmetic parser for {{=expr}}. Accepts numbers, identifiers
// (which are resolved from the context at parse time before the AST walks),
// and the operators: + - * / % ( ). No function calls, no property access
// inside the expression itself — resolve first, then compute.
function safeEvalMath(expr: string): number | null {
  try {
    // Allowlist: digits, operators, whitespace, dot, minus
    if (!/^[-+*/%().0-9\s.]+$/.test(expr)) return null

    const val = Function('"use strict"; return (' + expr + ')')() as unknown
    return typeof val === 'number' && Number.isFinite(val) ? val : null
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Filter pipeline
// ---------------------------------------------------------------------------

type FilterFn = (input: string, arg?: string) => string

const FILTERS: Record<string, FilterFn> = {
  upper: (s) => s.toUpperCase(),
  lower: (s) => s.toLowerCase(),
  trim: (s) => s.trim(),
  slug: (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  money: (s) => {
    const n = Number(s)
    return Number.isFinite(n) ? n.toLocaleString(undefined, { style: 'currency', currency: 'USD' }) : s
  },
  json: (s) => {
    try { return JSON.stringify(JSON.parse(s)) } catch { return JSON.stringify(s) }
  },
  length: (s) => String(s.length),
  reverse: (s) => s.split('').reverse().join(''),
  first: (s, arg) => s.slice(0, Number(arg ?? 1)),
  last: (s, arg) => s.slice(-Number(arg ?? 1)),
  capitalize: (s) => (s.length === 0 ? s : s[0].toUpperCase() + s.slice(1).toLowerCase()),
  urlencode: (s) => encodeURIComponent(s),
  urldecode: (s) => { try { return decodeURIComponent(s) } catch { return s } },
  base64: (s) => Buffer.from(s, 'utf-8').toString('base64'),
  base64decode: (s) => { try { return Buffer.from(s, 'base64').toString('utf-8') } catch { return s } },
}

function applyFilter(value: string, filterExpr: string): string {
  const trimmed = filterExpr.trim()
  const colonIdx = trimmed.indexOf(':')
  const name = (colonIdx === -1 ? trimmed : trimmed.slice(0, colonIdx)).trim()
  const arg = colonIdx === -1 ? undefined : trimmed.slice(colonIdx + 1).trim()
  const fn = FILTERS[name]
  if (!fn) return value
  try { return fn(value, arg) } catch { return value }
}

// ---------------------------------------------------------------------------
// Core resolution for a single {{…}} token
// ---------------------------------------------------------------------------

function resolveToken(raw: string, ctx: ExpressionContext): string {
  let token = raw.trim()

  // Extract filter pipeline first: "value | upper | trim"
  let filters: string[] = []
  if (token.includes('|')) {
    const parts = token.split('|').map((p) => p.trim())
    token = parts[0]
    filters = parts.slice(1)
  }

  // ── Math: {{=expr}} ────────────────────────────────────────────────────
  if (token.startsWith('=')) {
    const expr = token.slice(1).trim()
    // Pre-resolve identifiers inside the expression against the context.
    // Pattern: replace [A-Za-z_][A-Za-z0-9_.]* with its numeric/string value.
    const withVars = expr.replace(/\b([a-zA-Z_][a-zA-Z0-9_.]*)\b/g, (_m, name: string) => {
      const v = lookupValue(name, ctx)
      if (v === null) return _m
      const n = Number(v)
      return Number.isFinite(n) ? String(n) : `(${String(v)})`
    })
    const result = safeEvalMath(withVars)
    return applyFilters(result !== null ? String(result) : '', filters)
  }

  // ── Ternary: {{?condition:then:else}} ──────────────────────────────────
  if (token.startsWith('?')) {
    const body = token.slice(1)
    const depth = 0 ; void depth
    // Split on UNESCAPED : but we need at least two of them.
    const colons: number[] = []
    for (let i = 0; i < body.length; i++) if (body[i] === ':') colons.push(i)
    if (colons.length < 2) return applyFilters('', filters)
    const condEnd = colons[0]
    const thenEnd = colons[colons.length - 1]
    const cond = body.slice(0, condEnd).trim()
    const thenVal = body.slice(condEnd + 1, thenEnd).trim()
    const elseVal = body.slice(thenEnd + 1).trim()
    const ok = evalCondition(cond, ctx)
    return applyFilters(ok ? thenVal : elseVal, filters)
  }

  // ── Built-ins & lookups ─────────────────────────────────────────────────
  const v = lookupValue(token, ctx)
  if (v === null || v === undefined) {
    if (ctx.warn) ctx.warn(`Unresolved placeholder: {{${token}}}`)
    return applyFilters('', filters)
  }
  return applyFilters(typeof v === 'object' ? JSON.stringify(v) : String(v), filters)
}

function applyFilters(value: string, filters: string[]): string {
  return filters.reduce((v, f) => applyFilter(v, f), value)
}

/**
 * Resolve a dotted identifier path against the context. Returns null when
 * the path can't be resolved (caller decides fallback behavior).
 */
function lookupValue(token: string, ctx: ExpressionContext): unknown {
  // Built-in: time
  if (token === '_timestamp') return Date.now()
  if (token === '_date') return formatDate(new Date(), 'YYYY-MM-DD')
  if (token === '_time') return formatDate(new Date(), 'HH:mm:ss')
  if (token.startsWith('_date:')) return formatDate(new Date(), token.slice('_date:'.length))
  if (token.startsWith('_time:')) return formatDate(new Date(), token.slice('_time:'.length))

  // Built-in: random
  if (token === '_uuid') {
    try { return randomUUID() } catch { return '' }
  }
  if (token === '_nanoid') return nanoidLike(12)
  if (token.startsWith('_nanoid:')) return nanoidLike(Math.max(1, Math.min(64, Number(token.slice(8)) || 12)))
  if (token === '_random') return randomAlphanumeric(6)
  if (token.startsWith('_random:')) return randomAlphanumeric(Math.max(1, Math.min(64, Number(token.slice(8)) || 6)))

  // Built-in: system paths
  if (token === '_home') return systemPath('home')
  if (token === '_desktop') return systemPath('desktop')
  if (token === '_documents') return systemPath('documents')
  if (token === '_downloads') return systemPath('downloads')
  if (token === '_pictures') return systemPath('pictures')
  if (token === '_videos') return systemPath('videos')
  if (token === '_music') return systemPath('music')
  if (token === '_appdata') return systemPath('appData')
  if (token === '_userdata') return systemPath('userData')
  if (token === '_temp') return systemPath('temp')
  if (token === '_cache') return systemPath('cache')

  // Built-in: env vars
  if (token.startsWith('env.')) {
    const key = token.slice('env.'.length)
    return process.env[key] ?? ''
  }

  // Built-in: clipboard
  if (token === 'clipboard') {
    try { return getElectron().clipboard?.readText?.() ?? '' } catch { return '' }
  }

  // Built-in: cursor
  if (token === '_cursor.x' || token === '_cursor.y') {
    try {
      const pt = getElectron().screen?.getCursorScreenPoint?.()
      if (!pt) return ''
      return token.endsWith('x') ? pt.x : pt.y
    } catch { return '' }
  }

  // Built-in: active window
  if (token.startsWith('_activeWindow.')) {
    const field = token.slice('_activeWindow.'.length)
    try {
      const info = getWinput()?.getForegroundWindow?.() ?? null
      if (!info) return ''
      if (field === 'title') return info.title
      if (field === 'process') return info.processName
      return ''
    } catch { return '' }
  }

  // Built-in: active app (shortcut for _activeWindow.process basename w/o .exe)
  if (token === '_activeApp') {
    try {
      const info = getWinput()?.getForegroundWindow?.() ?? null
      if (!info?.processName) return ''
      // Strip directory + .exe
      const base = info.processName.split(/[/\\]/).pop() ?? ''
      return base.replace(/\.exe$/i, '')
    } catch { return '' }
  }

  // Built-in: timezone / weekday / month / locale
  if (token === '_timezone') {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone } catch { return '' }
  }
  if (token === '_weekday' || token === '_weekday.long') {
    try { return new Date().toLocaleString(undefined, { weekday: 'long' }) } catch { return '' }
  }
  if (token === '_weekday.short') {
    try { return new Date().toLocaleString(undefined, { weekday: 'short' }) } catch { return '' }
  }
  if (token === '_month' || token === '_month.long') {
    try { return new Date().toLocaleString(undefined, { month: 'long' }) } catch { return '' }
  }
  if (token === '_month.short') {
    try { return new Date().toLocaleString(undefined, { month: 'short' }) } catch { return '' }
  }
  if (token === '_locale') {
    try {
      // Prefer Electron's app.getLocale(); fall back to Intl.
      return getElectron().app?.getLocale?.() ?? Intl.DateTimeFormat().resolvedOptions().locale
    } catch { return '' }
  }

  // Built-in: network status (Electron's `net.isOnline()` is synchronous)
  if (token === '_isOnline') {
    try { return !!getElectron().net?.isOnline?.() } catch { return false }
  }

  // Built-in: screens (count / primary size)
  if (token === '_screens.count') {
    try { return getElectron().screen?.getAllDisplays?.()?.length ?? 1 } catch { return 1 }
  }
  if (token === '_primaryScreen.width' || token === '_primaryScreen.height') {
    try {
      const primary = getElectron().screen?.getPrimaryDisplay?.()
      const bounds = primary?.bounds
      if (!bounds) return 0
      return token.endsWith('width') ? bounds.width : bounds.height
    } catch { return 0 }
  }

  // Built-in: CPU + memory live sample (sampled at expansion time)
  if (token === '_cpu.percent') {
    try {
      // Sample twice 100ms apart for a reasonably accurate reading.
      // (Expression expansion is synchronous, so do a fast estimate from a
      //  single snapshot's non-idle time ratio.)
      const cpus = os.cpus()
      if (!cpus.length) return 0
      let idle = 0, total = 0
      for (const c of cpus) {
        for (const k of Object.keys(c.times)) total += (c.times as Record<string, number>)[k]
        idle += c.times.idle
      }
      return Math.round(((total - idle) / total) * 100)
    } catch { return 0 }
  }
  if (token === '_memory.percent') {
    try {
      const total = os.totalmem()
      const free = os.freemem()
      return Math.round(((total - free) / total) * 100)
    } catch { return 0 }
  }

  // Secrets
  if (token.startsWith('secrets.')) {
    if (!ctx.resolveSecret) return ''
    return ctx.resolveSecret(token.slice('secrets.'.length)) ?? ''
  }

  // Row.index / row.columnName (CSV iteration)
  if (token === 'row.index' || token === '_index') {
    return ctx.rowIndex !== undefined ? String(ctx.rowIndex) : ''
  }
  if (token.startsWith('row.')) {
    const col = token.slice(4)
    return ctx.row?.[col]
  }

  // Shorthand CSV column (direct match on the row dict)
  if (ctx.row && Object.prototype.hasOwnProperty.call(ctx.row, token)) {
    return ctx.row[token]
  }

  // Dotted path — try node outputs first, then variables
  const dotIdx = token.indexOf('.')
  if (dotIdx !== -1) {
    const head = token.slice(0, dotIdx)
    const rest = token.slice(dotIdx + 1)
    const fromNode = ctx.nodeOutputs?.[head]
    if (fromNode !== undefined) return readOutput(fromNode, rest)
    const fromVar = ctx.variables?.[head]
    if (fromVar !== undefined) return digPath(fromVar, rest)
    return null
  }

  // Direct keys
  if (ctx.nodeOutputs && token in ctx.nodeOutputs) return ctx.nodeOutputs[token]
  if (ctx.variables && token in ctx.variables) return ctx.variables[token]

  return null
}

/**
 * Some steps give back a plain value or a list instead of named fields. Then
 * `{{step.result}}` is the whole thing, and a list has `.files` and `.count`.
 */
function readOutput(output: unknown, path: string): unknown {
  const [first, ...rest] = path.split('.')
  const known = typeof output === 'object' && output !== null && first in output
  if (!known) {
    if (Array.isArray(output) && first === 'count') return output.length
    if (first === 'result' || (Array.isArray(output) && first === 'files')) {
      return rest.length > 0 ? digPath(output, rest.join('.')) : output
    }
  }
  return digPath(output, path)
}

function digPath(root: unknown, path: string): unknown {
  const parts = path.split('.')
  let cur: unknown = root
  for (const part of parts) {
    if (cur == null) return ''
    if (typeof cur !== 'object') return ''
    cur = (cur as Record<string, unknown>)[part]
  }
  return cur
}

// Tiny condition evaluator for ternary. Supports: `x == y`, `!=`, `<`, `<=`,
// `>`, `>=`, and truthy single-token tests. Resolves identifiers.
function evalCondition(cond: string, ctx: ExpressionContext): boolean {
  const ops = ['==', '!=', '<=', '>=', '<', '>']
  for (const op of ops) {
    const idx = cond.indexOf(op)
    if (idx !== -1) {
      const left = resolveLiteralOrLookup(cond.slice(0, idx).trim(), ctx)
      const right = resolveLiteralOrLookup(cond.slice(idx + op.length).trim(), ctx)
      const ln = Number(left), rn = Number(right)
      const bothNum = Number.isFinite(ln) && Number.isFinite(rn)
      switch (op) {
        case '==': return String(left) === String(right)
        case '!=': return String(left) !== String(right)
        case '<': return bothNum ? ln < rn : String(left) < String(right)
        case '<=': return bothNum ? ln <= rn : String(left) <= String(right)
        case '>': return bothNum ? ln > rn : String(left) > String(right)
        case '>=': return bothNum ? ln >= rn : String(left) >= String(right)
      }
    }
  }
  // Truthy single-token
  const v = resolveLiteralOrLookup(cond, ctx)
  if (v === '' || v === '0' || v === 'false' || v === 'null' || v === 'undefined') return false
  return Boolean(v)
}

function resolveLiteralOrLookup(v: string, ctx: ExpressionContext): string {
  const t = v.trim()
  // Quoted literal
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1)
  }
  // Numeric literal
  if (/^-?\d+(\.\d+)?$/.test(t)) return t
  // Otherwise: treat as lookup token
  const looked = lookupValue(t, ctx)
  if (looked === null || looked === undefined) return ''
  return typeof looked === 'object' ? JSON.stringify(looked) : String(looked)
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Expand all `{{…}}` placeholders in a string. Non-string input passes
 * through unchanged.
 */
export function expand(input: string, ctx: ExpressionContext = {}): string {
  if (typeof input !== 'string') return input
  return input.replace(PLACEHOLDER_RE, (_m, body: string) => resolveToken(body, ctx))
}

/**
 * Deep-expand every string value in an object / array / primitive tree.
 * Returns a new structure; input is never mutated.
 */
export function expandObject<T>(value: T, ctx: ExpressionContext): T {
  if (typeof value === 'string') return expand(value, ctx) as unknown as T
  if (Array.isArray(value)) return value.map((v) => expandObject(v, ctx)) as unknown as T
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = expandObject(v, ctx)
    }
    return out as unknown as T
  }
  return value
}

/**
 * Backward-compatible alias for code paths still importing `substitute`.
 */
export const substitute = expand

/**
 * Find every `{{…}}` token in the input string. Useful for pre-flight
 * validation and autocomplete suggestion.
 */
export function collectTokens(input: string): string[] {
  if (typeof input !== 'string') return []
  const out: string[] = []
  let m: RegExpExecArray | null
  PLACEHOLDER_RE.lastIndex = 0
  while ((m = PLACEHOLDER_RE.exec(input)) !== null) {
    out.push(m[1].trim())
  }
  return out
}

/**
 * List every built-in placeholder, for autocomplete / documentation.
 */
export function listBuiltins(): BuiltinDoc[] {
  return [
    { token: '_timestamp', description: 'Current time in milliseconds since epoch', example: '1735689600000', category: 'time' },
    { token: '_date', description: 'Today\'s date in YYYY-MM-DD', example: '2025-04-15', category: 'time' },
    { token: '_date:YYYY-MM-DD', description: 'Formatted date; supports YYYY, MM, DD, HH, mm, ss, SSS, a', example: '2025-04-15', category: 'time' },
    { token: '_time', description: 'Current time in HH:mm:ss', example: '14:30:00', category: 'time' },
    { token: '_time:HH:mm', description: 'Formatted time', example: '14:30', category: 'time' },
    { token: '_uuid', description: 'RFC-4122 v4 UUID', example: '8f4…', category: 'random' },
    { token: '_nanoid', description: 'URL-safe 12-char random ID', example: 'abc123XYZ-_9', category: 'random' },
    { token: '_nanoid:N', description: 'URL-safe N-char random ID', example: '_nanoid:8', category: 'random' },
    { token: '_random', description: 'Alphanumeric 6-char random', example: 'aB3xQ1', category: 'random' },
    { token: '_random:N', description: 'Alphanumeric N-char random', example: '_random:4', category: 'random' },
    { token: '_home', description: 'User home directory', example: 'C:\\Users\\you', category: 'path' },
    { token: '_desktop', description: 'Desktop folder', example: 'C:\\Users\\you\\Desktop', category: 'path' },
    { token: '_documents', description: 'Documents folder', example: 'C:\\Users\\you\\Documents', category: 'path' },
    { token: '_downloads', description: 'Downloads folder', example: 'C:\\Users\\you\\Downloads', category: 'path' },
    { token: '_pictures', description: 'Pictures folder', example: 'C:\\Users\\you\\Pictures', category: 'path' },
    { token: '_videos', description: 'Videos folder', example: 'C:\\Users\\you\\Videos', category: 'path' },
    { token: '_music', description: 'Music folder', example: 'C:\\Users\\you\\Music', category: 'path' },
    { token: '_appdata', description: 'OS AppData folder', example: 'C:\\Users\\you\\AppData\\Roaming', category: 'path' },
    { token: '_userdata', description: 'FrostDeck user-data folder', example: '…/frostdeck', category: 'path' },
    { token: '_temp', description: 'OS temp folder', example: 'C:\\Users\\you\\AppData\\Local\\Temp', category: 'path' },
    { token: '_cache', description: 'OS cache folder', example: 'C:\\Users\\you\\AppData\\Local', category: 'path' },
    { token: 'env.VAR', description: 'Process environment variable', example: 'env.PATH', category: 'env' },
    { token: 'clipboard', description: 'Current clipboard text', example: '(whatever you copied)', category: 'env' },
    { token: '_cursor.x', description: 'Screen X coordinate of the mouse cursor', example: '1240', category: 'screen' },
    { token: '_cursor.y', description: 'Screen Y coordinate of the mouse cursor', example: '680', category: 'screen' },
    { token: '_activeWindow.title', description: 'Title of the currently focused window', example: 'Chrome', category: 'window' },
    { token: '_activeWindow.process', description: 'Process name of the focused window', example: 'chrome.exe', category: 'window' },
    { token: '_activeApp', description: 'Basename of the focused window\'s app (no path, no .exe)', example: 'chrome', category: 'window' },
    { token: '_timezone', description: 'User\'s IANA timezone', example: 'America/Los_Angeles', category: 'time' },
    { token: '_weekday', description: 'Day-of-week (long form). `.short` variant also available', example: 'Monday', category: 'time' },
    { token: '_month', description: 'Current month (long form). `.short` variant also available', example: 'April', category: 'time' },
    { token: '_locale', description: 'User\'s locale', example: 'en-US', category: 'time' },
    { token: '_isOnline', description: 'Whether the machine has internet connectivity (boolean)', example: 'true', category: 'network' },
    { token: '_screens.count', description: 'Number of connected displays', example: '2', category: 'screen' },
    { token: '_primaryScreen.width', description: 'Primary display width in CSS pixels', example: '1920', category: 'screen' },
    { token: '_primaryScreen.height', description: 'Primary display height in CSS pixels', example: '1080', category: 'screen' },
    { token: '_cpu.percent', description: 'Current CPU utilization 0-100 (sampled at expansion time)', example: '42', category: 'system' },
    { token: '_memory.percent', description: 'Memory utilization 0-100', example: '67', category: 'system' },
    { token: 'row.index', description: 'Current 1-based CSV row index', example: '1', category: 'data' },
    { token: 'row.columnName', description: 'Value of a CSV column in the current row', example: 'row.email', category: 'data' },
    { token: 'secrets.KEY', description: 'Secret from the secrets vault', example: 'secrets.API_KEY', category: 'data' },
    { token: 'nodeId.output', description: 'Output value of an upstream node', example: 'httpRequest.body', category: 'data' },
    { token: 'variableName', description: 'A workflow variable', example: 'counter', category: 'data' },
    { token: '=expression', description: 'Math expression (supports + − × ÷ % and vars)', example: '{{=row.price * 1.1}}', category: 'expression' },
    { token: '?cond:yes:no', description: 'Ternary, value if condition true else else-value', example: '{{?row.flag==1:yes:no}}', category: 'expression' },
    { token: 'value | upper', description: 'Pipe filters: upper, lower, trim, slug, money, json, length, reverse, first:N, last:N, capitalize, urlencode, urldecode, base64, base64decode', example: '{{row.name | upper}}', category: 'expression' },
  ]
}
