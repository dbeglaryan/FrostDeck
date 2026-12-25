// ---------------------------------------------------------------------------
// FrostDeck  -  Scheduler Cron Helpers
// ---------------------------------------------------------------------------

/**
 * Check whether a single cron field matches a given value.
 * Supports wildcard, exact, range, list, and step syntax.
 */
export function fieldMatches(field: string, value: number): boolean {
  if (field === '*') return true

  if (field.startsWith('*/')) {
    const step = parseInt(field.slice(2), 10)
    if (Number.isNaN(step) || step <= 0) return false
    return value % step === 0
  }

  for (const part of field.split(',')) {
    const trimmed = part.trim()

    if (trimmed.includes('-')) {
      const [startStr, endStr] = trimmed.split('-')
      const start = parseInt(startStr, 10)
      const end = parseInt(endStr, 10)

      if (!Number.isNaN(start) && !Number.isNaN(end) && value >= start && value <= end) {
        return true
      }
      continue
    }

    const exact = parseInt(trimmed, 10)
    if (!Number.isNaN(exact) && exact === value) {
      return true
    }
  }

  return false
}

/**
 * Parse a 5-field cron expression ("minute hour dayOfMonth month dayOfWeek")
 * and check whether it matches a specific moment.
 */
export function shouldRunAt(cronExpr: string, date: Date): boolean {
  const parts = cronExpr.trim().split(/\s+/)
  if (parts.length !== 5) return false

  const [minuteField, hourField, domField, monthField, dowField] = parts

  return (
    fieldMatches(minuteField, date.getMinutes()) &&
    fieldMatches(hourField, date.getHours()) &&
    fieldMatches(domField, date.getDate()) &&
    fieldMatches(monthField, date.getMonth() + 1) &&
    fieldMatches(dowField, date.getDay())
  )
}

export function shouldRunNow(cronExpr: string, date: Date = new Date()): boolean {
  return shouldRunAt(cronExpr, date)
}

/**
 * Compute the next run time for a cron expression. Returns an ISO string or
 * undefined if no match is found within the configured lookahead window.
 */
export function computeNextRun(
  cronExpr: string,
  from: Date = new Date(),
  lookaheadMinutes: number = 60 * 48
): string | undefined {
  const parts = cronExpr.trim().split(/\s+/)
  if (parts.length !== 5) return undefined

  for (let i = 1; i <= lookaheadMinutes; i++) {
    const candidate = new Date(from.getTime() + i * 60_000)
    candidate.setSeconds(0, 0)

    if (shouldRunAt(cronExpr, candidate)) {
      return candidate.toISOString()
    }
  }

  return undefined
}

// ---------------------------------------------------------------------------
// Next-fire scheduling helpers
// ---------------------------------------------------------------------------
//
// Pure helpers used by the SchedulerDaemon to build a single-timer
// "wake at the next fire" loop instead of a per-minute setInterval scan.
//
// Kept here (not in scheduler-daemon.ts) because they are pure functions
// over cron expressions — easy to unit-test without spinning up timers,
// IPC, or BrowserWindows.
//

/** Minimum shape required to be scheduleable: id + cron + enabled flag. */
export interface SchedulableTask {
  id: string
  cronExpression: string
  enabled: boolean
}

export interface NextFire<T extends SchedulableTask> {
  task: T
  fireAt: number
}

/**
 * Find the soonest-firing enabled task across the supplied list.
 *
 * Returns null if there are no enabled tasks, or if no task has a parseable
 * next-fire moment within the lookahead window of `computeNextRun()`.
 *
 * Disabled tasks and tasks with malformed cron expressions are skipped
 * silently — they should not stall the scheduler. When two tasks share the
 * exact same fireAt, the first one encountered wins (the caller drains all
 * tasks within the fire-window slack on tick anyway).
 */
export function computeNextFire<T extends SchedulableTask>(
  tasks: Iterable<T>,
  from: Date | number = new Date()
): NextFire<T> | null {
  const fromDate = from instanceof Date ? from : new Date(from)
  let best: NextFire<T> | null = null

  for (const task of tasks) {
    if (!task.enabled) continue

    const nextIso = computeNextRun(task.cronExpression, fromDate)
    if (!nextIso) continue

    const fireAt = new Date(nextIso).getTime()
    if (Number.isNaN(fireAt)) continue

    if (best === null || fireAt < best.fireAt) {
      best = { task, fireAt }
    }
  }

  return best
}
