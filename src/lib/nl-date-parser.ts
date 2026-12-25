// ---------------------------------------------------------------------------
// FrostDeck — Natural-language relative date parser
// ---------------------------------------------------------------------------
// Small, zero-dependency parser for casual relative date phrases used in
// the date-time node config's live preview.
//
// Supported forms (case-insensitive, order-tolerant):
//   now | today | tomorrow | yesterday
//   N <unit> ago                       → e.g. "3 days ago", "45 minutes ago"
//   in N <unit>                        → e.g. "in 2 hours", "in 1 week"
//   N <unit> from now                  → same as above
//   next <weekday>                     → e.g. "next Friday"
//   last <weekday>                     → e.g. "last Monday"
//   tomorrow at 9am | today at 14:30   → combines a day with a clock time
//   next Friday at 9:30 pm
//
// Units: second(s), minute(s), hour(s), day(s), week(s), month(s), year(s)
//
// Returns a `Date` for a successful parse, or `null` if the string is not a
// recognised relative phrase (callers should fall back to `new Date(input)`).
// ---------------------------------------------------------------------------

const UNIT_MS: Record<string, number> = {
  second: 1000,
  minute: 60 * 1000,
  hour: 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2, tues: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6,
}

function normaliseUnit(raw: string): string | null {
  const u = raw.toLowerCase().replace(/s$/, '')
  if (u in UNIT_MS) return u
  if (u === 'month' || u === 'year') return u
  return null
}

function applyUnit(base: Date, amount: number, unit: string): Date {
  if (unit === 'month') {
    const d = new Date(base)
    d.setMonth(d.getMonth() + amount)
    return d
  }
  if (unit === 'year') {
    const d = new Date(base)
    d.setFullYear(d.getFullYear() + amount)
    return d
  }
  const ms = UNIT_MS[unit]
  if (ms == null) return base
  return new Date(base.getTime() + amount * ms)
}

// Parse a trailing "at <time>" clause, returning a new Date applied to `base`
// or null if no clause is present. Leaves the underlying date untouched.
function applyTimeClause(base: Date, clause: string | null): Date {
  if (!clause) return base
  const m = clause.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i)
  if (!m) return base
  let hour = parseInt(m[1], 10)
  const minute = m[2] ? parseInt(m[2], 10) : 0
  const mer = m[3]?.toLowerCase()
  if (mer === 'pm' && hour < 12) hour += 12
  if (mer === 'am' && hour === 12) hour = 0
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return base
  const d = new Date(base)
  d.setHours(hour, minute, 0, 0)
  return d
}

export function parseNaturalDate(input: string, now: Date = new Date()): Date | null {
  if (!input || typeof input !== 'string') return null
  const raw = input.trim().toLowerCase()
  if (!raw) return null

  // Split off a trailing "at HH[:MM][am|pm]" clause once so every branch
  // below can apply it uniformly.
  let core = raw
  let timeClause: string | null = null
  const atMatch = raw.match(/^(.*?)\s+at\s+(.+)$/)
  if (atMatch) {
    core = atMatch[1].trim()
    timeClause = atMatch[2].trim()
  }

  // Simple literals
  if (core === 'now') return applyTimeClause(now, timeClause)
  if (core === 'today') {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    return applyTimeClause(d, timeClause)
  }
  if (core === 'tomorrow') {
    const d = new Date(now)
    d.setDate(d.getDate() + 1)
    d.setHours(0, 0, 0, 0)
    return applyTimeClause(d, timeClause)
  }
  if (core === 'yesterday') {
    const d = new Date(now)
    d.setDate(d.getDate() - 1)
    d.setHours(0, 0, 0, 0)
    return applyTimeClause(d, timeClause)
  }

  // "next <weekday>" / "last <weekday>"
  const wkMatch = core.match(/^(next|last)\s+(\w+)$/)
  if (wkMatch) {
    const direction = wkMatch[1] === 'next' ? 1 : -1
    const target = WEEKDAYS[wkMatch[2]]
    if (target != null) {
      const d = new Date(now)
      const current = d.getDay()
      let diff = (target - current) * direction
      // `next Friday` should always be in the future; `last` always past.
      if (direction === 1 && diff <= 0) diff += 7
      if (direction === -1 && diff <= 0) diff += 7
      d.setDate(d.getDate() + direction * diff)
      d.setHours(0, 0, 0, 0)
      return applyTimeClause(d, timeClause)
    }
  }

  // "N <unit> ago"
  const agoMatch = core.match(/^(\d+)\s+(\w+)\s+ago$/)
  if (agoMatch) {
    const amount = parseInt(agoMatch[1], 10)
    const unit = normaliseUnit(agoMatch[2])
    if (unit) return applyTimeClause(applyUnit(now, -amount, unit), timeClause)
  }

  // "in N <unit>" / "N <unit> from now"
  const inMatch = core.match(/^in\s+(\d+)\s+(\w+)$/) ||
    core.match(/^(\d+)\s+(\w+)\s+from\s+now$/)
  if (inMatch) {
    const amount = parseInt(inMatch[1], 10)
    const unit = normaliseUnit(inMatch[2])
    if (unit) return applyTimeClause(applyUnit(now, amount, unit), timeClause)
  }

  return null
}

/**
 * Convenience: try to parse as natural language, then fall back to the native
 * `Date` constructor. Returns null if both fail.
 */
export function parseAnyDate(input: string, now: Date = new Date()): Date | null {
  const natural = parseNaturalDate(input, now)
  if (natural) return natural
  const native = new Date(input)
  if (!Number.isNaN(native.getTime())) return native
  return null
}
