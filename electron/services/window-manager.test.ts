// ---------------------------------------------------------------------------
// FrostDeck  -  Window Manager / node-definition / windowMeta integration
// ---------------------------------------------------------------------------
//
// These tests are deliberately **static / unit** — they do not spawn
// PowerShell or touch the real desktop. They cover three things:
//   1. `windowMeta()` emits all five enriched fields (bounds, pid,
//      processName, isMaximized, isMinimized) plus the base meta.
//   2. The 5 window-node definitions in `node-definitions.ts` advertise
//      the enriched outputSchema so the expression picker surfaces them.
//   3. `close-window` has `force: false` and `wait-for-window` has
//      `waitForClose: false` in their defaultConfig.
// ---------------------------------------------------------------------------

import { describe, expect, it } from 'vitest'
import { windowMeta } from '../utils/executor-meta'
import { nodeDefinitions } from '../../src/constants/node-definitions'

describe('windowMeta', () => {
  it('produces a WindowMeta with all enriched fields', () => {
    const meta = windowMeta('find-window', {
      startedAt: Date.now() - 50,
      bounds: { x: 100, y: 200, width: 800, height: 600 },
      pid: 4321,
      processName: 'notepad',
      isMaximized: false,
      isMinimized: false,
    })

    expect(meta.resolvedSource).toBe('find-window')
    expect(meta.warnings).toEqual([])
    expect(meta.durationMs).toBeGreaterThanOrEqual(0)
    expect(meta.bounds).toEqual({ x: 100, y: 200, width: 800, height: 600 })
    expect(meta.pid).toBe(4321)
    expect(meta.processName).toBe('notepad')
    expect(meta.isMaximized).toBe(false)
    expect(meta.isMinimized).toBe(false)
  })

  it('preserves warnings when fallback paths are taken', () => {
    const meta = windowMeta('close-window', {
      warnings: ['Graceful close failed; killed PID 1234 as fallback'],
      pid: 1234,
    })
    expect(meta.warnings).toHaveLength(1)
    expect(meta.warnings[0]).toMatch(/killed PID 1234/)
  })
})

describe('window-node definitions', () => {
  const expectedFields = ['bounds', 'pid', 'processName', 'isMaximized', 'isMinimized']

  it.each([
    'find-window',
    'focus-window',
    'move-window',
    'close-window',
    'wait-for-window',
  ])('%s advertises enriched outputSchema fields', (type) => {
    const def = nodeDefinitions.find((d) => d.type === type)
    expect(def, `missing definition for ${type}`).toBeDefined()
    const keys = def!.outputSchema?.map((f) => f.key) ?? []
    for (const expected of expectedFields) {
      expect(keys, `${type} outputSchema missing ${expected}`).toContain(expected)
    }
  })

  it('wait-for-window defaultConfig sets waitForClose: false', () => {
    const def = nodeDefinitions.find((d) => d.type === 'wait-for-window')
    expect(def?.defaultConfig).toMatchObject({ waitForClose: false })
  })

  it('close-window defaultConfig sets force: false', () => {
    const def = nodeDefinitions.find((d) => d.type === 'close-window')
    expect(def?.defaultConfig).toMatchObject({ force: false })
  })
})
