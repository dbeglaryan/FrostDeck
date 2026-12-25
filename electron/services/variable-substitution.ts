// ---------------------------------------------------------------------------
// FrostDeck  -  Variable Substitution (shared between macros and workflows)
// ---------------------------------------------------------------------------
// Grammar:
//   {{_timestamp}}     → Date.now()
//   {{_date}}          → ISO date (YYYY-MM-DD)
//   {{_time}}          → HH:MM:SS
//   {{_uuid}}          → crypto.randomUUID()
//   {{row.index}}      → 1-based row index (CSV mode)
//   {{row.columnName}} → column value from the current CSV row
//   {{secrets.KEY}}    → secrets vault (if available)
//   {{columnName}}     → shorthand for {{row.columnName}} (CSV mode)
//   {{nodeId.path}}    → node output (workflow mode only)
//   {{variable}}       → workflow variable (workflow mode only)
// ---------------------------------------------------------------------------

import { randomUUID } from 'crypto'

export interface SubstitutionContext {
  /** Current row values in a CSV run, keyed by column name. */
  row?: Record<string, string | number>
  /** 1-based row index for iteration mode. */
  rowIndex?: number
  /** Named variables (workflow execution context, etc.). */
  variables?: Record<string, unknown>
  /** Output values from named workflow nodes. */
  nodeOutputs?: Record<string, unknown>
  /** Optional secrets resolver (bypassable for pure-data contexts). */
  resolveSecret?: (key: string) => string | null
}

const PLACEHOLDER_RE = /\{\{([^}]+)\}\}/g

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Substitute {{...}} placeholders in a string. Unknown placeholders resolve
 * to an empty string. Safe against malformed input.
 */
export function substitute(input: string, ctx: SubstitutionContext = {}): string {
  if (typeof input !== 'string') return input
  return input.replace(PLACEHOLDER_RE, (_match, rawKey: string) => {
    const key = rawKey.trim()

    // Built-ins
    if (key === '_timestamp') return String(Date.now())
    if (key === '_date') return new Date().toISOString().slice(0, 10)
    if (key === '_time') return new Date().toLocaleTimeString('en-US', { hour12: false })
    if (key === '_uuid') {
      try { return randomUUID() } catch { return '' }
    }
    if (key === 'row.index' || key === '_index') {
      return String(ctx.rowIndex ?? '')
    }

    // Secrets
    if (key.startsWith('secrets.') && ctx.resolveSecret) {
      return ctx.resolveSecret(key.slice('secrets.'.length)) ?? ''
    }

    // Row.columnName
    if (key.startsWith('row.')) {
      const col = key.slice(4)
      const v = ctx.row?.[col]
      return v !== undefined ? String(v) : ''
    }

    // Direct row column (shorthand)
    if (ctx.row && Object.prototype.hasOwnProperty.call(ctx.row, key)) {
      const v = ctx.row[key]
      return v !== undefined ? String(v) : ''
    }

    // Node output path (workflow mode)
    const dotIdx = key.indexOf('.')
    if (dotIdx !== -1 && ctx.nodeOutputs) {
      const nodeId = key.slice(0, dotIdx)
      const path = key.slice(dotIdx + 1)
      const out = ctx.nodeOutputs[nodeId]
      if (out && typeof out === 'object') {
        const v = (out as Record<string, unknown>)[path]
        return v !== undefined ? String(v) : ''
      }
    }
    if (ctx.nodeOutputs && ctx.nodeOutputs[key] !== undefined) {
      const v = ctx.nodeOutputs[key]
      return typeof v === 'object' ? JSON.stringify(v) : String(v)
    }

    // Variables
    if (ctx.variables && ctx.variables[key] !== undefined) {
      const v = ctx.variables[key]
      return typeof v === 'object' ? JSON.stringify(v) : String(v)
    }

    return ''
  })
}

/**
 * Scan a string for unresolved placeholders given a context — useful for
 * pre-flight validation before a CSV run.
 */
export function findMissingPlaceholders(input: string, ctx: SubstitutionContext): string[] {
  const missing = new Set<string>()
  for (const match of input.matchAll(PLACEHOLDER_RE)) {
    const key = match[1].trim()
    // Skip built-ins and known prefixes
    if (
      key === '_timestamp' || key === '_date' || key === '_time' || key === '_uuid' ||
      key === 'row.index' || key === '_index' ||
      key.startsWith('secrets.')
    ) continue

    // Check row lookup
    if (key.startsWith('row.')) {
      const col = key.slice(4)
      if (!ctx.row || !(col in ctx.row)) missing.add(key)
      continue
    }
    // Shorthand row col
    if (ctx.row && Object.prototype.hasOwnProperty.call(ctx.row, key)) continue

    // Variables / nodeOutputs
    if (ctx.variables && key in ctx.variables) continue
    if (ctx.nodeOutputs && key in ctx.nodeOutputs) continue

    missing.add(key)
  }
  return [...missing]
}

/**
 * Helper to scan a collection of strings (e.g. macro event texts) and return
 * all unique unresolved placeholders.
 */
export function collectMissingPlaceholders(
  strings: string[],
  ctx: SubstitutionContext,
): string[] {
  const all = new Set<string>()
  for (const s of strings) {
    for (const m of findMissingPlaceholders(s, ctx)) all.add(m)
  }
  return [...all]
}

// Keep `escapeRegex` exported for downstream callers that build their own
// column-name regexes (defense in depth on top of this engine).
export { escapeRegex }
