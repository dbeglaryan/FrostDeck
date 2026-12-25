import { describe, expect, it } from 'vitest'
import { computeNextRun, fieldMatches, shouldRunAt } from './scheduler-cron'

describe('fieldMatches', () => {
  it('supports wildcard, list, range, and step syntax', () => {
    expect(fieldMatches('*', 12)).toBe(true)
    expect(fieldMatches('1,5,9', 5)).toBe(true)
    expect(fieldMatches('9-17', 12)).toBe(true)
    expect(fieldMatches('*/15', 30)).toBe(true)
    expect(fieldMatches('*/15', 31)).toBe(false)
  })

  it('rejects invalid step syntax', () => {
    expect(fieldMatches('*/0', 0)).toBe(false)
    expect(fieldMatches('*/x', 0)).toBe(false)
  })
})

describe('shouldRunAt', () => {
  it('matches a weekday cron expression at the expected local time', () => {
    const mondayAt915 = new Date(2026, 3, 6, 9, 15, 0, 0)
    const mondayAt930 = new Date(2026, 3, 6, 9, 30, 0, 0)

    expect(shouldRunAt('15 9 * * 1-5', mondayAt915)).toBe(true)
    expect(shouldRunAt('15 9 * * 1-5', mondayAt930)).toBe(false)
  })

  it('returns false for malformed cron expressions', () => {
    expect(shouldRunAt('* * * *', new Date(2026, 3, 6, 9, 15, 0, 0))).toBe(false)
  })
})

describe('computeNextRun', () => {
  it('returns the next matching minute in the lookahead window', () => {
    const nextRun = computeNextRun('*/15 * * * *', new Date(2026, 3, 6, 10, 7, 30, 0))

    expect(nextRun).toBeDefined()

    const nextDate = new Date(nextRun!)
    expect(nextDate.getHours()).toBe(10)
    expect(nextDate.getMinutes()).toBe(15)
    expect(nextDate.getSeconds()).toBe(0)
  })

  it('returns undefined when nothing matches within the lookahead window', () => {
    const nextRun = computeNextRun('0 0 1 1 *', new Date(2026, 3, 6, 10, 7, 30, 0), 60)
    expect(nextRun).toBeUndefined()
  })
})
