// ---------------------------------------------------------------------------
// FrostDeck  -  Trigger Condition Enforcement
// ---------------------------------------------------------------------------

export interface TriggerConditions {
  allowedDays?: string[]       // ['mon','tue','wed','thu','fri']
  timeRangeStart?: string      // 'HH:MM'
  timeRangeEnd?: string        // 'HH:MM'
  debounceMinutes?: number
}

// In-memory debounce tracker: workflowId → last fire timestamp
const lastFireTimes = new Map<string, number>()

export function shouldFire(workflowId: string, conditions: TriggerConditions): boolean {
  const now = new Date()

  // Weekday check
  if (conditions.allowedDays && conditions.allowedDays.length > 0) {
    const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
    const today = days[now.getDay()]
    if (!conditions.allowedDays.includes(today)) return false
  }

  // Time range check
  if (conditions.timeRangeStart || conditions.timeRangeEnd) {
    const currentMinutes = now.getHours() * 60 + now.getMinutes()
    if (conditions.timeRangeStart) {
      const [h, m] = conditions.timeRangeStart.split(':').map(Number)
      if (currentMinutes < h * 60 + m) return false
    }
    if (conditions.timeRangeEnd) {
      const [h, m] = conditions.timeRangeEnd.split(':').map(Number)
      if (currentMinutes > h * 60 + m) return false
    }
  }

  // Debounce check
  if (conditions.debounceMinutes && conditions.debounceMinutes > 0) {
    const last = lastFireTimes.get(workflowId) ?? 0
    const minsSinceLast = (Date.now() - last) / 1000 / 60
    if (minsSinceLast < conditions.debounceMinutes) return false
  }

  // All checks passed — record fire time
  lastFireTimes.set(workflowId, Date.now())
  return true
}
