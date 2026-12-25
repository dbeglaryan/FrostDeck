import { describe, it, expect } from 'vitest'
import { expand, listBuiltins } from './expression-engine'

describe('expression-engine: new real-time placeholders', () => {
  const ctx = {}

  it('_timezone resolves to an IANA-shaped string', () => {
    const out = expand('{{_timezone}}', ctx)
    // Must be non-empty and look like a proper timezone name.
    expect(out).toMatch(/^[A-Za-z]+(?:\/[A-Za-z_-]+)*$|^UTC$/)
  })

  it('_weekday resolves to a day name (long form)', () => {
    const out = expand('{{_weekday}}', ctx)
    expect([
      'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
    ]).toContain(out)
  })

  it('_weekday.short resolves to a 3-char day abbreviation', () => {
    const out = expand('{{_weekday.short}}', ctx)
    expect(out).toMatch(/^[A-Za-z]{3}$/)
  })

  it('_month resolves to a month name', () => {
    const out = expand('{{_month}}', ctx)
    expect([
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ]).toContain(out)
  })

  it('_locale resolves to a BCP-47-shaped string', () => {
    const out = expand('{{_locale}}', ctx)
    expect(out).toMatch(/^[a-z]{2,3}(?:-[A-Z]{2,4})?$/i)
  })

  it('_isOnline resolves to "true" or "false"', () => {
    const out = expand('{{_isOnline}}', ctx)
    // expand returns stringified values
    expect(['true', 'false']).toContain(out)
  })

  it('_cpu.percent resolves to a number 0-100', () => {
    const out = expand('{{_cpu.percent}}', ctx)
    const n = Number(out)
    expect(Number.isFinite(n)).toBe(true)
    expect(n).toBeGreaterThanOrEqual(0)
    expect(n).toBeLessThanOrEqual(100)
  })

  it('_memory.percent resolves to a number 0-100', () => {
    const out = expand('{{_memory.percent}}', ctx)
    const n = Number(out)
    expect(Number.isFinite(n)).toBe(true)
    expect(n).toBeGreaterThanOrEqual(0)
    expect(n).toBeLessThanOrEqual(100)
  })

  it('listBuiltins() advertises all 12 new tokens', () => {
    const tokens = new Set(listBuiltins().map((b) => b.token))
    for (const key of [
      '_activeApp', '_timezone', '_weekday', '_month', '_locale',
      '_isOnline', '_screens.count', '_primaryScreen.width',
      '_primaryScreen.height', '_cpu.percent', '_memory.percent',
    ]) {
      expect(tokens.has(key)).toBe(true)
    }
  })

  it('combines new placeholders with filters', () => {
    const out = expand('{{_weekday | upper}}', ctx)
    expect(out).toMatch(/^(MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY)$/)
  })
})
