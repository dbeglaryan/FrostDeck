// ---------------------------------------------------------------------------
// FrostDeck  -  Schedule Store
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { nanoid } from 'nanoid'
import type { ScheduledTask } from '@/types'
import { persistOrNotify } from '@/lib/persist-error'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type { ScheduledTask }

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Parse a simple cron expression into a human-readable string. */
export function cronToHuman(cron: string): string {
  const parts = cron.trim().split(/\s+/)
  if (parts.length !== 5) return cron

  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts

  // Common patterns
  if (minute === '*' && hour === '*') return 'Every minute'
  if (hour === '*' && minute !== '*') return `Every hour at :${minute.padStart(2, '0')}`

  // Daily at specific time
  if (dayOfMonth === '*' && month === '*' && dayOfWeek === '*' && minute !== '*' && hour !== '*') {
    const h = parseInt(hour, 10)
    const m = minute.padStart(2, '0')
    const period = h >= 12 ? 'PM' : 'AM'
    const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h
    return `Every day at ${displayHour}:${m} ${period}`
  }

  // Weekly
  if (dayOfMonth === '*' && month === '*' && dayOfWeek !== '*' && minute !== '*' && hour !== '*') {
    const days: Record<string, string> = {
      '0': 'Sunday', '1': 'Monday', '2': 'Tuesday', '3': 'Wednesday',
      '4': 'Thursday', '5': 'Friday', '6': 'Saturday',
    }
    const h = parseInt(hour, 10)
    const m = minute.padStart(2, '0')
    const period = h >= 12 ? 'PM' : 'AM'
    const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h
    const dayName = days[dayOfWeek] ?? `day ${dayOfWeek}`
    return `Every ${dayName} at ${displayHour}:${m} ${period}`
  }

  // Monthly
  if (dayOfMonth !== '*' && month === '*' && dayOfWeek === '*') {
    const h = parseInt(hour, 10)
    const m = minute.padStart(2, '0')
    const period = h >= 12 ? 'PM' : 'AM'
    const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h
    return `Monthly on day ${dayOfMonth} at ${displayHour}:${m} ${period}`
  }

  return cron
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

interface ScheduleState {
  tasks: ScheduledTask[]
  _initialized: boolean
}

interface ScheduleActions {
  init: () => Promise<void>
  reload: () => Promise<void>
  addTask: (data: Omit<ScheduledTask, 'id' | 'createdAt' | 'updatedAt'>) => ScheduledTask
  updateTask: (id: string, updates: Partial<Omit<ScheduledTask, 'id' | 'createdAt'>>) => void
  deleteTask: (id: string) => void
  toggleEnabled: (id: string) => void
}

export const useScheduleStore = create<ScheduleState & ScheduleActions>()(
  immer((set, get) => ({
    tasks: [],
    _initialized: false,

    init: async () => {
      if (get()._initialized) return
      try {
        const rows = await window.api.schedules.getAll().catch(() => [])
        set((state) => {
          state.tasks = rows
          state._initialized = true
        })
      } catch (err) {
        console.error('Failed to load scheduled tasks from database:', err)
        set((state) => { state._initialized = true })
      }
    },

    // Force a re-fetch from the database regardless of the _initialized guard.
    // Used after "Run now" so the freshly-written lastRunAt shows immediately.
    reload: async () => {
      try {
        const rows = await window.api.schedules.getAll().catch(() => [])
        set((state) => {
          state.tasks = rows
          state._initialized = true
        })
      } catch (err) {
        console.error('Failed to reload scheduled tasks from database:', err)
      }
    },

    addTask: (data) => {
      const now = new Date().toISOString()
      const task: ScheduledTask = {
        id: nanoid(),
        ...data,
        createdAt: now,
        updatedAt: now,
      }
      set((state) => {
        state.tasks.push(task)
      })
      persistOrNotify(window.api.schedules.create(task), 'Failed to save scheduled task')
      return task
    },

    updateTask: (id, updates) => {
      const updatedAt = new Date().toISOString()
      set((state) => {
        const index = state.tasks.findIndex((t) => t.id === id)
        if (index !== -1) {
          Object.assign(state.tasks[index], updates, { updatedAt })
        }
      })
      persistOrNotify(window.api.schedules.update(id, { ...updates, updatedAt }), 'Failed to save schedule update')
    },

    deleteTask: (id) => {
      set((state) => {
        state.tasks = state.tasks.filter((t) => t.id !== id)
      })
      persistOrNotify(window.api.schedules.delete(id), 'Failed to delete scheduled task')
    },

    toggleEnabled: (id) => {
      const task = get().tasks.find((t) => t.id === id)
      if (!task) return

      const updatedAt = new Date().toISOString()
      const enabled = !task.enabled

      set((state) => {
        const t = state.tasks.find((t) => t.id === id)
        if (t) {
          t.enabled = enabled
          t.updatedAt = updatedAt
        }
      })
      persistOrNotify(window.api.schedules.update(id, { enabled, updatedAt }), 'Failed to save schedule toggle')
    },
  }))
)
