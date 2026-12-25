// ---------------------------------------------------------------------------
// FrostDeck  -  Variable Store
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { nanoid } from 'nanoid'
import type { Variable } from '@/types'
import { persistOrNotify } from '@/lib/persist-error'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type { Variable, VariableType } from '@/types'

export interface BuiltInVariable {
  name: string
  description: string
  getValue: () => string
}

// ---------------------------------------------------------------------------
// Built-in variables (read-only, computed at access time)
// ---------------------------------------------------------------------------

export const builtInVariables: BuiltInVariable[] = [
  // ── Time ─────────────────────────────────────────────────────────────
  {
    name: '{{_timestamp}}',
    description: 'Unix timestamp in milliseconds',
    getValue: () => String(Date.now()),
  },
  {
    name: '{{_date}}',
    description: 'Current date (YYYY-MM-DD)',
    getValue: () => new Date().toISOString().slice(0, 10),
  },
  {
    name: '{{_date:YYYY-MM-DD}}',
    description: 'Formatted date, YYYY, MM, DD, HH, mm, ss, SSS, a',
    getValue: () => new Date().toISOString().slice(0, 10),
  },
  {
    name: '{{_time}}',
    description: 'Current time (HH:mm:ss)',
    getValue: () => new Date().toLocaleTimeString('en-US', { hour12: false }),
  },
  {
    name: '{{_time:HH:mm}}',
    description: 'Formatted time',
    getValue: () => new Date().toLocaleTimeString('en-US', { hour12: false }).slice(0, 5),
  },

  // ── Random ───────────────────────────────────────────────────────────
  {
    name: '{{_uuid}}',
    description: 'RFC-4122 v4 UUID',
    getValue: () => crypto.randomUUID?.() ?? nanoid(),
  },
  {
    name: '{{_nanoid}}',
    description: 'URL-safe 12-char random ID',
    getValue: () => nanoid(12),
  },
  {
    name: '{{_nanoid:10}}',
    description: 'URL-safe N-char random ID',
    getValue: () => nanoid(10),
  },
  {
    name: '{{_random}}',
    description: 'Alphanumeric 6-char random',
    getValue: () => nanoid(6).replace(/[-_]/g, 'a'),
  },
  {
    name: '{{_random:6}}',
    description: 'Alphanumeric N-char random',
    getValue: () => nanoid(6).replace(/[-_]/g, 'a'),
  },

  // ── System paths ─────────────────────────────────────────────────────
  { name: '{{_home}}',      description: 'User home directory',  getValue: () => '(home)' },
  { name: '{{_desktop}}',   description: 'Desktop folder',       getValue: () => '(desktop)' },
  { name: '{{_documents}}', description: 'Documents folder',     getValue: () => '(documents)' },
  { name: '{{_downloads}}', description: 'Downloads folder',     getValue: () => '(downloads)' },
  { name: '{{_pictures}}',  description: 'Pictures folder',      getValue: () => '(pictures)' },
  { name: '{{_videos}}',    description: 'Videos folder',        getValue: () => '(videos)' },
  { name: '{{_music}}',     description: 'Music folder',         getValue: () => '(music)' },
  { name: '{{_appdata}}',   description: 'OS AppData folder',    getValue: () => '(appdata)' },
  { name: '{{_userdata}}',  description: 'FrostDeck user data', getValue: () => '(userdata)' },
  { name: '{{_temp}}',      description: 'OS temp folder',       getValue: () => '(temp)' },
  { name: '{{_cache}}',     description: 'OS cache folder',      getValue: () => '(cache)' },

  // ── Env & clipboard ──────────────────────────────────────────────────
  {
    name: '{{env.VAR}}',
    description: 'Process environment variable',
    getValue: () => '(env)',
  },
  {
    name: '{{clipboard}}',
    description: 'Current clipboard contents',
    getValue: () => '(clipboard)',
  },

  // ── Screen / active window ───────────────────────────────────────────
  { name: '{{_cursor.x}}',            description: 'Mouse cursor X coordinate',     getValue: () => '(cursor.x)' },
  { name: '{{_cursor.y}}',            description: 'Mouse cursor Y coordinate',     getValue: () => '(cursor.y)' },
  { name: '{{_activeWindow.title}}',  description: 'Title of the focused window',   getValue: () => '(active.title)' },
  { name: '{{_activeWindow.process}}',description: 'Process of the focused window', getValue: () => '(active.process)' },

  // ── Expressions ─────────────────────────────────────────────────────
  { name: '{{=expr}}',                description: 'Math: {{=row.price * 1.1}}',    getValue: () => '(math)' },
  { name: '{{?cond:yes:no}}',         description: 'Ternary conditional',           getValue: () => '(ternary)' },
  { name: '{{value | upper}}',        description: 'Pipe filters: upper/lower/trim/slug/money/json/length/capitalize/urlencode/base64', getValue: () => '(filter)' },

  // ── CSV iteration ───────────────────────────────────────────────────
  { name: '{{row.index}}',            description: 'Current 1-based CSV row index', getValue: () => '(row.index)' },
  { name: '{{row.columnName}}',       description: 'CSV column value',              getValue: () => '(row.col)' },
]

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

interface VariableState {
  variables: Variable[]
  _initialized: boolean
}

interface VariableActions {
  init: () => Promise<void>
  addVariable: (data: Omit<Variable, 'id' | 'createdAt' | 'updatedAt'>) => Variable
  updateVariable: (id: string, updates: Partial<Omit<Variable, 'id' | 'createdAt'>>) => void
  deleteVariable: (id: string) => void
  getAll: () => Variable[]
}

export const useVariableStore = create<VariableState & VariableActions>()(
  immer((set, get) => ({
    variables: [],
    _initialized: false,

    init: async () => {
      if (get()._initialized) return
      try {
        const rows = await window.api.variables.getAll().catch(() => [])
        set((state) => {
          state.variables = rows
          state._initialized = true
        })
      } catch (err) {
        console.error('Failed to load variables from database:', err)
        set((state) => { state._initialized = true })
      }
    },

    addVariable: (data) => {
      const now = new Date().toISOString()
      const variable: Variable = {
        id: nanoid(),
        ...data,
        createdAt: now,
        updatedAt: now,
      }
      set((state) => {
        state.variables.push(variable)
      })
      persistOrNotify(window.api.variables.create(variable), 'Failed to save variable')
      return variable
    },

    updateVariable: (id, updates) => {
      const updatedAt = new Date().toISOString()
      set((state) => {
        const index = state.variables.findIndex((v) => v.id === id)
        if (index !== -1) {
          Object.assign(state.variables[index], updates, { updatedAt })
        }
      })
      persistOrNotify(window.api.variables.update(id, { ...updates, updatedAt }), 'Failed to save variable update')
    },

    deleteVariable: (id) => {
      set((state) => {
        state.variables = state.variables.filter((v) => v.id !== id)
      })
      persistOrNotify(window.api.variables.delete(id), 'Failed to delete variable')
    },

    getAll: () => get().variables,
  }))
)
