import { describe, expect, it } from 'vitest'
import { parseNaturalDate, parseAnyDate } from './nl-date-parser'

// Fixed reference point: Wednesday 2026-04-15T12:00:00Z
const NOW = new Date('2026-04-15T12:00:00.000Z')

describe('parseNaturalDate', () => {
  it('parses "3 days ago" relative to the given now', () => {
    const result = parseNaturalDate('3 days ago', NOW)
    expect(result).not.toBeNull()
    expect(result!.getTime()).toBe(NOW.getTime() - 3 * 24 * 60 * 60 * 1000)
  })

  it('parses "in 2 hours"', () => {
    const result = parseNaturalDate('in 2 hours', NOW)
    expect(result).not.toBeNull()
    expect(result!.getTime()).toBe(NOW.getTime() + 2 * 60 * 60 * 1000)
  })

  it('parses "tomorrow" as start-of-day the day after now', () => {
    const result = parseNaturalDate('tomorrow', NOW)
    expect(result).not.toBeNull()
    const expected = new Date(NOW)
    expected.setDate(expected.getDate() + 1)
    expected.setHours(0, 0, 0, 0)
    expect(result!.getTime()).toBe(expected.getTime())
  })

  it('parses "next Friday" as the upcoming Friday at midnight', () => {
    // NOW is Wednesday → "next Friday" should advance 2 days (same-week Friday)
    const result = parseNaturalDate('next Friday', NOW)
    expect(result).not.toBeNull()
    expect(result!.getDay()).toBe(5) // Friday
    expect(result!.getTime()).toBeGreaterThan(NOW.getTime())
  })

  it('applies a trailing "at HH:MMam/pm" clause', () => {
    const result = parseNaturalDate('tomorrow at 9am', NOW)
    expect(result).not.toBeNull()
    expect(result!.getHours()).toBe(9)
    expect(result!.getMinutes()).toBe(0)
  })

  it('returns null for unrecognised phrases', () => {
    expect(parseNaturalDate('blah blah not a date', NOW)).toBeNull()
    expect(parseNaturalDate('', NOW)).toBeNull()
  })
})

describe('parseAnyDate', () => {
  it('falls back to the native Date constructor for ISO strings', () => {
    const result = parseAnyDate('2026-01-15T00:00:00.000Z', NOW)
    expect(result).not.toBeNull()
    expect(result!.toISOString()).toBe('2026-01-15T00:00:00.000Z')
  })

  it('prefers natural-language parsing when both could apply', () => {
    const result = parseAnyDate('tomorrow', NOW)
    expect(result).not.toBeNull()
    const expected = new Date(NOW)
    expected.setDate(expected.getDate() + 1)
    expected.setHours(0, 0, 0, 0)
    expect(result!.getTime()).toBe(expected.getTime())
  })
})
