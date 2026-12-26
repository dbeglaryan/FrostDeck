import { describe, expect, it } from 'vitest'
import { cronToHuman } from './scheduleStore'

describe('cronToHuman', () => {
  it.each([
    ['* * * * *', 'Every minute'],
    ['*/15 * * * *', 'Every 15 minutes'],
    ['5 * * * *', 'Every hour at :05'],
    ['0 */2 * * *', 'Every 2 hours'],
    ['30 0 * * *', 'Every day at 12:30 AM'],
    ['0 13 * * *', 'Every day at 1:00 PM'],
    ['0 9 * * 1', 'Every Monday at 9:00 AM'],
    ['0 9 * * 7', 'Every Sunday at 9:00 AM'],
    ['0 9 15 * *', 'Monthly on day 15 at 9:00 AM'],
  ])('%s is "%s"', (cron, words) => {
    expect(cronToHuman(cron)).toBe(words)
  })

  it.each(['*/7 * * * *', '0 */5 * * *', '30 */2 * * *', '0 9,17 * * *', '0 9 * * 1-5', '0 9 */2 * *', '* * * * 1', '0 9 1 6 *'])(
    '%s has no simple words, so it stays as it is', (cron) => {
      expect(cronToHuman(cron)).toBe(cron)
    })
})
