// ---------------------------------------------------------------------------
// FrostDeck — picker-utils
// ---------------------------------------------------------------------------
// Pure helpers shared across the pickers. Extracted so tests can exercise them
// in a Node-only environment (no jsdom / RTL is configured in this project).
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Window picker helpers
// ---------------------------------------------------------------------------

export interface WindowEntry {
  id?: string | number
  title: string
  processName?: string
  bounds?: { x: number; y: number; width: number; height: number }
  pid?: number
  iconDataUri?: string
}

/**
 * Case-insensitive substring filter across title + processName. Empty query
 * returns the input array unchanged.
 */
export function filterWindows(
  list: readonly WindowEntry[],
  query: string,
): WindowEntry[] {
  const q = (query ?? '').trim().toLowerCase()
  if (!q) return [...list]
  return list.filter((w) => {
    const t = (w.title ?? '').toLowerCase()
    const p = (w.processName ?? '').toLowerCase()
    return t.includes(q) || p.includes(q)
  })
}

// ---------------------------------------------------------------------------
// Process picker helpers
// ---------------------------------------------------------------------------

export interface ProcessEntry {
  pid: number
  name: string
  cpu?: number
  memory?: number
}

export type ProcessSortKey = 'name' | 'pid' | 'cpu' | 'memory'
export type SortDir = 'asc' | 'desc'

export function sortProcesses(
  list: readonly ProcessEntry[],
  key: ProcessSortKey,
  dir: SortDir = 'desc',
): ProcessEntry[] {
  const factor = dir === 'asc' ? 1 : -1
  const next = [...list]
  next.sort((a, b) => {
    const av = a[key]
    const bv = b[key]
    if (typeof av === 'number' && typeof bv === 'number') {
      return (av - bv) * factor
    }
    const as = String(av ?? '').toLowerCase()
    const bs = String(bv ?? '').toLowerCase()
    if (as < bs) return -1 * factor
    if (as > bs) return 1 * factor
    return 0
  })
  return next
}

export function filterProcesses(
  list: readonly ProcessEntry[],
  query: string,
): ProcessEntry[] {
  const q = (query ?? '').trim().toLowerCase()
  if (!q) return [...list]
  return list.filter((p) => {
    const name = (p.name ?? '').toLowerCase()
    return name.includes(q) || String(p.pid).includes(q)
  })
}

// ---------------------------------------------------------------------------
// KeyCapture helpers
// ---------------------------------------------------------------------------

export interface KeyEventLike {
  key: string
  code?: string
  ctrlKey?: boolean
  shiftKey?: boolean
  altKey?: boolean
  metaKey?: boolean
}

/** Modifier keys — these never commit a combo on their own. */
const MODIFIER_KEYS = new Set([
  'Control',
  'Shift',
  'Alt',
  'Meta',
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'OS',
])

export function isModifierKey(key: string): boolean {
  return MODIFIER_KEYS.has(key)
}

/**
 * Map a raw KeyboardEvent.key value to our canonical name.
 *  - single printable chars → uppercase
 *  - arrows, navigation, function keys → canonical names
 *  - spacebar → "Space"
 */
export function normalizeKeyName(key: string): string {
  if (!key) return ''
  if (key === ' ') return 'Space'
  if (key === 'Spacebar') return 'Space'
  if (key === 'Escape' || key === 'Esc') return 'Escape'
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(key)) return key // F1..F24 pass-through
  // Arrow keys come through as "ArrowUp" etc — keep as is.
  if (/^Arrow(Up|Down|Left|Right)$/.test(key)) return key
  // Navigation
  const nav = new Set([
    'Enter',
    'Tab',
    'Backspace',
    'Delete',
    'Home',
    'End',
    'PageUp',
    'PageDown',
    'Insert',
    'CapsLock',
    'NumLock',
    'ScrollLock',
    'PrintScreen',
    'Pause',
    'ContextMenu',
  ])
  if (nav.has(key)) return key
  // Single character — uppercase.
  if (key.length === 1) return key.toUpperCase()
  // Fallback — return as-is.
  return key
}

/**
 * Produce a normalized combo string like "Ctrl+Shift+F1" from a keydown-like
 * event. The modifier order is always Ctrl, Shift, Alt, Meta. Returns null
 * when the event's key is a bare modifier (caller should wait for the next
 * event).
 */
export function normalizeKeyCombo(evt: KeyEventLike): string | null {
  if (isModifierKey(evt.key)) return null

  const parts: string[] = []
  if (evt.ctrlKey) parts.push('Ctrl')
  if (evt.shiftKey) parts.push('Shift')
  if (evt.altKey) parts.push('Alt')
  if (evt.metaKey) parts.push('Meta')
  const name = normalizeKeyName(evt.key)
  if (!name) return null
  parts.push(name)
  return parts.join('+')
}

// ---------------------------------------------------------------------------
// ColorInput helpers
// ---------------------------------------------------------------------------

export const PRESET_COLORS: string[] = [
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#14b8a6',
  '#3b82f6',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#f43f5e',
  '#64748b',
]

/**
 * Accept "abc", "#abc", "aabbcc", or "#aabbcc" and return a 7-character
 * lowercase hex string ("#aabbcc"). Returns null when the input is not a
 * valid hex color.
 */
export function normalizeHex(input: string): string | null {
  if (typeof input !== 'string') return null
  const raw = input.trim().replace(/^#/, '').toLowerCase()
  if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/.test(raw)) return null
  const expanded =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw
  return `#${expanded}`
}

/** Whether the input parses as a valid hex color (3- or 6-digit). */
export function isValidHex(input: string): boolean {
  return normalizeHex(input) !== null
}
