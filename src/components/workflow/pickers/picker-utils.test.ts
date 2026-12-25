// ---------------------------------------------------------------------------
// picker-utils tests
// ---------------------------------------------------------------------------
// Vitest is configured Node-only (no jsdom / happy-dom / React Testing Library
// available in this repo — see package.json and vitest config). These tests
// exercise the pure utility functions that the React pickers delegate to, so
// we still cover the critical normalization logic (key combos, hex colors,
// filtering/sorting) without needing a DOM environment.
// ---------------------------------------------------------------------------

import { describe, it, expect } from 'vitest'
import {
  filterWindows,
  sortProcesses,
  filterProcesses,
  isModifierKey,
  normalizeKeyName,
  normalizeKeyCombo,
  normalizeHex,
  isValidHex,
  PRESET_COLORS,
  type WindowEntry,
  type ProcessEntry,
} from './picker-utils'

// ---------------------------------------------------------------------------
// filterWindows
// ---------------------------------------------------------------------------

describe('filterWindows', () => {
  const sample: WindowEntry[] = [
    { title: 'Visual Studio Code', processName: 'Code.exe', pid: 1 },
    { title: 'Terminal', processName: 'wt.exe', pid: 2 },
    { title: 'Chrome — google.com', processName: 'chrome.exe', pid: 3 },
  ]

  it('returns the list unchanged when the query is empty', () => {
    expect(filterWindows(sample, '')).toEqual(sample)
    expect(filterWindows(sample, '   ')).toEqual(sample)
  })

  it('matches against the title case-insensitively', () => {
    const out = filterWindows(sample, 'CODE')
    expect(out).toHaveLength(1)
    expect(out[0].title).toBe('Visual Studio Code')
  })

  it('matches against the processName when title misses', () => {
    const out = filterWindows(sample, 'wt')
    expect(out).toHaveLength(1)
    expect(out[0].pid).toBe(2)
  })
})

// ---------------------------------------------------------------------------
// sortProcesses / filterProcesses
// ---------------------------------------------------------------------------

describe('sortProcesses', () => {
  const procs: ProcessEntry[] = [
    { pid: 10, name: 'node', cpu: 12, memory: 1024 },
    { pid: 20, name: 'chrome', cpu: 35, memory: 4096 },
    { pid: 30, name: 'Code', cpu: 5, memory: 2048 },
  ]

  it('sorts by cpu descending by default', () => {
    const out = sortProcesses(procs, 'cpu')
    expect(out.map((p) => p.pid)).toEqual([20, 10, 30])
  })

  it('sorts by name ascending', () => {
    const out = sortProcesses(procs, 'name', 'asc')
    expect(out.map((p) => p.name.toLowerCase())).toEqual(['chrome', 'code', 'node'])
  })

  it('does not mutate the input', () => {
    const before = procs.map((p) => p.pid)
    sortProcesses(procs, 'memory')
    expect(procs.map((p) => p.pid)).toEqual(before)
  })
})

describe('filterProcesses', () => {
  const procs: ProcessEntry[] = [
    { pid: 123, name: 'node' },
    { pid: 456, name: 'chrome' },
  ]

  it('returns everything on empty query', () => {
    expect(filterProcesses(procs, '')).toHaveLength(2)
  })

  it('matches by process name', () => {
    expect(filterProcesses(procs, 'node')).toHaveLength(1)
  })

  it('matches by PID substring', () => {
    expect(filterProcesses(procs, '45')).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// KeyCapture normalization
// ---------------------------------------------------------------------------

describe('isModifierKey', () => {
  it('recognizes the four standard modifiers', () => {
    expect(isModifierKey('Control')).toBe(true)
    expect(isModifierKey('Shift')).toBe(true)
    expect(isModifierKey('Alt')).toBe(true)
    expect(isModifierKey('Meta')).toBe(true)
  })

  it('recognizes the left/right variants', () => {
    expect(isModifierKey('ControlLeft')).toBe(true)
    expect(isModifierKey('ShiftRight')).toBe(true)
  })

  it('returns false for regular keys', () => {
    expect(isModifierKey('F1')).toBe(false)
    expect(isModifierKey('a')).toBe(false)
  })
})

describe('normalizeKeyName', () => {
  it('uppercases single-char printable keys', () => {
    expect(normalizeKeyName('a')).toBe('A')
    expect(normalizeKeyName('z')).toBe('Z')
  })

  it('passes through function keys F1..F24', () => {
    expect(normalizeKeyName('F1')).toBe('F1')
    expect(normalizeKeyName('F12')).toBe('F12')
    expect(normalizeKeyName('F24')).toBe('F24')
  })

  it('maps spacebar variants to Space', () => {
    expect(normalizeKeyName(' ')).toBe('Space')
    expect(normalizeKeyName('Spacebar')).toBe('Space')
  })

  it('keeps navigation keys canonical', () => {
    expect(normalizeKeyName('ArrowUp')).toBe('ArrowUp')
    expect(normalizeKeyName('Enter')).toBe('Enter')
    expect(normalizeKeyName('Esc')).toBe('Escape')
  })
})

describe('normalizeKeyCombo', () => {
  it('emits modifiers in Ctrl+Shift+Alt+Meta order', () => {
    expect(
      normalizeKeyCombo({
        key: 'F1',
        ctrlKey: true,
        shiftKey: true,
        altKey: false,
        metaKey: false,
      }),
    ).toBe('Ctrl+Shift+F1')
  })

  it('handles all four modifiers with a letter key', () => {
    expect(
      normalizeKeyCombo({
        key: 'a',
        ctrlKey: true,
        shiftKey: true,
        altKey: true,
        metaKey: true,
      }),
    ).toBe('Ctrl+Shift+Alt+Meta+A')
  })

  it('returns null for bare modifier keydowns', () => {
    expect(normalizeKeyCombo({ key: 'Shift', shiftKey: true })).toBeNull()
    expect(normalizeKeyCombo({ key: 'Control', ctrlKey: true })).toBeNull()
  })

  it('emits just the key when no modifiers are pressed', () => {
    expect(normalizeKeyCombo({ key: 'Enter' })).toBe('Enter')
  })
})

// ---------------------------------------------------------------------------
// ColorInput normalization
// ---------------------------------------------------------------------------

describe('normalizeHex', () => {
  it('accepts 6-digit hex with or without the leading #', () => {
    expect(normalizeHex('#3b82f6')).toBe('#3b82f6')
    expect(normalizeHex('3B82F6')).toBe('#3b82f6')
  })

  it('expands 3-digit shorthand to 6 digits', () => {
    expect(normalizeHex('#abc')).toBe('#aabbcc')
    expect(normalizeHex('f00')).toBe('#ff0000')
  })

  it('returns null for non-hex input', () => {
    expect(normalizeHex('nope')).toBeNull()
    expect(normalizeHex('#ghij')).toBeNull()
    expect(normalizeHex('')).toBeNull()
  })
})

describe('isValidHex', () => {
  it('agrees with normalizeHex', () => {
    expect(isValidHex('#fff')).toBe(true)
    expect(isValidHex('#zzz')).toBe(false)
  })
})

describe('PRESET_COLORS', () => {
  it('contains 11 named preset swatches', () => {
    expect(PRESET_COLORS).toHaveLength(11)
    for (const c of PRESET_COLORS) {
      expect(isValidHex(c)).toBe(true)
    }
  })
})
