// ---------------------------------------------------------------------------
// FrostDeck  -  Macro Editor Store (timeline editor state + undo/redo)
// ---------------------------------------------------------------------------

import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import type { RecorderEvent } from '@/types/recorder-event'

const MAX_UNDO = 50

interface Snapshot {
  events: RecorderEvent[]
}

interface MacroEditorState {
  macroId: string | null
  events: RecorderEvent[]
  selection: Set<number>
  zoom: number
  undoStack: Snapshot[]
  redoStack: Snapshot[]
  dirty: boolean
}

interface MergeResult {
  ok: boolean
  reason?: string
}

interface MacroEditorActions {
  load: (macroId: string, events: RecorderEvent[]) => void
  reset: () => void

  // Selection
  select: (index: number, additive?: boolean) => void
  selectRange: (from: number, to: number) => void
  clearSelection: () => void
  deleteSelected: () => void

  // Editing
  updateEvent: (index: number, patch: Partial<RecorderEvent>) => void
  updateEventData: (index: number, patch: Record<string, unknown>) => void
  moveEvent: (fromIndex: number, toIndex: number) => void
  insertEvent: (atIndex: number, evt: RecorderEvent) => void
  addEventAfter: (afterIndex: number | null, type: RecorderEvent['type']) => number
  mergeSelected: () => MergeResult
  duplicateEvent: (index: number) => void
  splitWait: (index: number, atMs: number) => void
  trimBefore: (index: number) => void
  trimAfter: (index: number) => void

  // Zoom
  setZoom: (z: number) => void

  // History
  pushSnapshot: () => void
  undo: () => void
  redo: () => void

  markClean: () => void
}

function cloneEvents(events: RecorderEvent[]): RecorderEvent[] {
  return events.map(e => ({ ...e, data: { ...e.data }, windowAnchor: e.windowAnchor ? { ...e.windowAnchor } : undefined, imageAnchor: e.imageAnchor ? { ...e.imageAnchor } : undefined }))
}

export const useMacroEditorStore = create<MacroEditorState & MacroEditorActions>()(
  immer((set, get) => ({
    macroId: null,
    events: [],
    selection: new Set(),
    zoom: 1,
    undoStack: [],
    redoStack: [],
    dirty: false,

    load: (macroId, events) =>
      set((s) => {
        s.macroId = macroId
        s.events = cloneEvents(events)
        s.selection = new Set()
        s.zoom = 1
        s.undoStack = []
        s.redoStack = []
        s.dirty = false
      }),

    reset: () =>
      set((s) => {
        s.macroId = null
        s.events = []
        s.selection = new Set()
        s.zoom = 1
        s.undoStack = []
        s.redoStack = []
        s.dirty = false
      }),

    select: (index, additive) =>
      set((s) => {
        if (!additive) s.selection.clear()
        if (s.selection.has(index)) s.selection.delete(index)
        else s.selection.add(index)
      }),

    selectRange: (from, to) =>
      set((s) => {
        const lo = Math.min(from, to)
        const hi = Math.max(from, to)
        for (let i = lo; i <= hi && i < s.events.length; i++) s.selection.add(i)
      }),

    clearSelection: () =>
      set((s) => { s.selection.clear() }),

    deleteSelected: () => {
      get().pushSnapshot()
      set((s) => {
        const sorted = [...s.selection].sort((a, b) => b - a)
        for (const idx of sorted) s.events.splice(idx, 1)
        s.selection.clear()
        s.dirty = true
      })
    },

    updateEvent: (index, patch) => {
      get().pushSnapshot()
      set((s) => {
        if (index < 0 || index >= s.events.length) return
        Object.assign(s.events[index], patch)
        s.dirty = true
      })
    },

    updateEventData: (index, patch) => {
      get().pushSnapshot()
      set((s) => {
        if (index < 0 || index >= s.events.length) return
        Object.assign(s.events[index].data, patch)
        s.dirty = true
      })
    },

    moveEvent: (fromIndex, toIndex) => {
      if (fromIndex === toIndex) return
      get().pushSnapshot()
      set((s) => {
        const [moved] = s.events.splice(fromIndex, 1)
        s.events.splice(toIndex, 0, moved)
        s.dirty = true
      })
    },

    insertEvent: (atIndex, evt) => {
      get().pushSnapshot()
      set((s) => {
        s.events.splice(atIndex, 0, evt)
        s.dirty = true
      })
    },

    addEventAfter: (afterIndex, type) => {
      get().pushSnapshot()
      let insertedAt = 0
      set((s) => {
        const at = afterIndex === null
          ? s.events.length
          : Math.min(s.events.length, afterIndex + 1)

        // Compute a reasonable timestamp: prev + 200ms (or now if empty)
        const prev = s.events[at - 1]
        const next = s.events[at]
        let ts: number
        if (prev && next) {
          ts = Math.round((prev.timestamp + next.timestamp) / 2)
        } else if (prev) {
          ts = prev.timestamp + 200
        } else {
          ts = Date.now()
        }

        // Default data per type
        let data: Record<string, unknown> = {}
        switch (type) {
          case 'click':
          case 'double-click':
          case 'right-click':
            data = { x: 0, y: 0, button: type === 'right-click' ? 'right' : 'left' }
            break
          case 'mouse-move':
            data = { x: 0, y: 0 }
            break
          case 'scroll':
            data = { direction: 'down', amount: 3 }
            break
          case 'type-text':
            data = { text: '' }
            break
          case 'key-press':
            data = { key: '' }
            break
          case 'run-macro':
            data = { macroId: '' }
            break
        }

        s.events.splice(at, 0, { type, timestamp: ts, data })
        s.selection.clear()
        s.selection.add(at)
        insertedAt = at
        s.dirty = true
      })
      return insertedAt
    },

    mergeSelected: () => {
      const state = get()
      const indices = [...state.selection].sort((a, b) => a - b)
      if (indices.length < 2) return { ok: false, reason: 'Select at least two events to merge.' }

      // Only contiguous ranges for sanity
      for (let i = 1; i < indices.length; i++) {
        if (indices[i] !== indices[i - 1] + 1) {
          return { ok: false, reason: 'Selected events must be adjacent.' }
        }
      }

      const picked = indices.map((i) => state.events[i])
      // Only allow merging text-producing events: type-text and single-char key-press
      const isPrintableKey = (k: string): boolean => {
        if (!k) return false
        // A bare 1-char key like "]" or "a"
        if (k.length === 1) return true
        // Named whitespace we can safely convert to literal chars
        return ['Enter', 'Tab', 'Space'].includes(k)
      }
      const keyToChar = (k: string): string => {
        if (k === 'Enter') return '\n'
        if (k === 'Tab') return '\t'
        if (k === 'Space') return ' '
        return k
      }

      let combined = ''
      for (const e of picked) {
        if (e.type === 'type-text') {
          combined += String(e.data.text ?? '')
        } else if (e.type === 'key-press' && isPrintableKey(String(e.data.key ?? ''))) {
          combined += keyToChar(String(e.data.key ?? ''))
        } else {
          return { ok: false, reason: 'Merge supports type-text and single-character key presses (Enter/Tab/Space/letters).' }
        }
      }

      get().pushSnapshot()
      set((s) => {
        const firstIdx = indices[0]
        const firstTs = s.events[firstIdx].timestamp
        // Remove from last to first
        for (let i = indices.length - 1; i >= 0; i--) s.events.splice(indices[i], 1)
        // Insert merged type-text at firstIdx
        s.events.splice(firstIdx, 0, {
          type: 'type-text',
          timestamp: firstTs,
          data: { text: combined },
        })
        s.selection.clear()
        s.selection.add(firstIdx)
        s.dirty = true
      })
      return { ok: true }
    },

    duplicateEvent: (index) => {
      get().pushSnapshot()
      set((s) => {
        if (index < 0 || index >= s.events.length) return
        const src = s.events[index]
        const clone: RecorderEvent = { ...src, data: { ...src.data } }
        s.events.splice(index + 1, 0, clone)
        s.dirty = true
      })
    },

    splitWait: (index, atMs) => {
      get().pushSnapshot()
      set((s) => {
        if (index <= 0 || index >= s.events.length) return
        const prev = s.events[index - 1]
        const cur = s.events[index]
        const gap = cur.timestamp - prev.timestamp
        if (atMs <= 0 || atMs >= gap) return
        // Insert a no-op sentinel as a mouse-move at the same position; keeps
        // timestamp semantics simple.
        const newTs = prev.timestamp + atMs
        s.events.splice(index, 0, {
          type: 'mouse-move',
          timestamp: newTs,
          data: { x: Number(prev.data.x ?? 0), y: Number(prev.data.y ?? 0) },
        })
        s.dirty = true
      })
    },

    trimBefore: (index) => {
      get().pushSnapshot()
      set((s) => {
        if (index <= 0 || index >= s.events.length) return
        s.events.splice(0, index)
        s.selection.clear()
        s.dirty = true
      })
    },

    trimAfter: (index) => {
      get().pushSnapshot()
      set((s) => {
        if (index < 0 || index >= s.events.length - 1) return
        s.events.splice(index + 1)
        s.selection.clear()
        s.dirty = true
      })
    },

    setZoom: (z) =>
      set((s) => { s.zoom = Math.min(10, Math.max(0.2, z)) }),

    pushSnapshot: () =>
      set((s) => {
        s.undoStack.push({ events: cloneEvents(s.events) })
        if (s.undoStack.length > MAX_UNDO) s.undoStack.shift()
        s.redoStack = []
      }),

    undo: () =>
      set((s) => {
        const prev = s.undoStack.pop()
        if (!prev) return
        s.redoStack.push({ events: cloneEvents(s.events) })
        s.events = prev.events
        s.selection.clear()
        s.dirty = true
      }),

    redo: () =>
      set((s) => {
        const next = s.redoStack.pop()
        if (!next) return
        s.undoStack.push({ events: cloneEvents(s.events) })
        s.events = next.events
        s.selection.clear()
        s.dirty = true
      }),

    markClean: () =>
      set((s) => { s.dirty = false }),
  }))
)
